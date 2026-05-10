import { eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import type { Database } from '../plugins/database.js';
import { agentTasks } from '../db/schema.js';
import { config } from '../config.js';
import { AgentDispatchError } from '../types/errors.js';
import type { AgentDispatchRequest, AgentDispatchResponse, TaskStatus } from '../types/api.js';
import type { AgentErrorType } from '../types/errors.js';
import { ActivityLogger } from './activity-logger.js';
import { CreditTracker, calculateCostUsd } from './credit-tracker.js';

interface AgentServiceResponse {
  taskId: string;
  status: TaskStatus;
  estimatedDurationMs?: number;
}

interface AgentStatusResponse {
  taskId: string;
  status: TaskStatus;
  modelUsed?: string;
  tokensUsed?: number;
  errorType?: AgentErrorType;
  errorMessage?: string;
  completedAt?: string;
}

/**
 * Routes tasks to the external agent orchestration service (LangGraph / Temporal).
 * Records task state transitions in the database and logs all activity.
 */
export class AgentDispatcher {
  constructor(
    private readonly db: Database,
    private readonly activityLogger: ActivityLogger,
    private readonly creditTracker: CreditTracker,
    private readonly logger: FastifyBaseLogger,
  ) {}

  async dispatch(
    orgId: string,
    request: AgentDispatchRequest,
  ): Promise<AgentDispatchResponse> {
    // 1. Create a pending task record
    const [task] = await this.db
      .insert(agentTasks)
      .values({
        projectId: request.projectId,
        type: request.type,
        status: 'pending',
        inputPayload: request.payload,
        startedAt: new Date(),
      })
      .returning({ id: agentTasks.id });

    if (task === undefined) {
      throw new AgentDispatchError('Failed to create agent task record in database');
    }

    const taskId = task.id;

    // 2. Log the dispatch action
    await this.activityLogger.logAction({
      orgId,
      projectId: request.projectId,
      taskId,
      action: `AGENT_DISPATCH:${request.type.toUpperCase()}`,
      metadata: { payload: request.payload },
    });

    // 3. Call the agent service
    let serviceResponse: AgentServiceResponse;
    try {
      serviceResponse = await this.callAgentService(taskId, request);
    } catch (err) {
      // Mark task as failed
      await this.db
        .update(agentTasks)
        .set({ status: 'failed', errorType: 'DEPENDENCY_FAILURE', errorMessage: String(err) })
        .where(eq(agentTasks.id, taskId));

      await this.activityLogger.logFailure({
        taskId,
        agentId: 'dispatcher',
        modelUsed: 'unknown',
        tokensUsed: 0,
        errorType: 'DEPENDENCY_FAILURE',
        orgId,
        projectId: request.projectId,
        errorMessage: String(err),
      });

      throw new AgentDispatchError(
        `Agent service unavailable: ${err instanceof Error ? err.message : String(err)}`,
        { task_id: taskId, error_type: 'DEPENDENCY_FAILURE' as AgentErrorType },
      );
    }

    // 4. Update task to running
    await this.db
      .update(agentTasks)
      .set({ status: 'running' })
      .where(eq(agentTasks.id, taskId));

    this.logger.info({ task_id: taskId, type: request.type }, 'Agent task dispatched');

    return {
      taskId,
      status: serviceResponse.status,
      estimatedDurationMs: serviceResponse.estimatedDurationMs,
    };
  }

  async getStatus(taskId: string, orgId: string): Promise<AgentStatusResponse> {
    // Query the agent service for live status
    let serviceStatus: AgentStatusResponse;
    try {
      serviceStatus = await this.fetchAgentStatus(taskId);
    } catch {
      // Fall back to database record
      const [dbTask] = await this.db
        .select()
        .from(agentTasks)
        .where(eq(agentTasks.id, taskId))
        .limit(1);

      if (dbTask === undefined) {
        throw new AgentDispatchError(`Task '${taskId}' not found`, { task_id: taskId });
      }

      return {
        taskId: dbTask.id,
        status: dbTask.status,
        modelUsed: dbTask.modelUsed ?? undefined,
        tokensUsed: dbTask.tokensUsed ?? undefined,
        errorType: dbTask.errorType ?? undefined,
        completedAt: dbTask.completedAt?.toISOString(),
      };
    }

    // If the task completed, sync cost data back to our DB
    if (serviceStatus.status === 'completed' && serviceStatus.modelUsed !== undefined && serviceStatus.tokensUsed !== undefined) {
      const costUsd = calculateCostUsd(serviceStatus.modelUsed, serviceStatus.tokensUsed);
      await this.creditTracker.recordTaskCost(taskId, serviceStatus.modelUsed, serviceStatus.tokensUsed);
      await this.creditTracker.deductCredits(orgId, costUsd);

      await this.activityLogger.logAction({
        orgId,
        taskId,
        agentId: taskId,
        modelUsed: serviceStatus.modelUsed,
        tokensUsed: serviceStatus.tokensUsed,
        costUsd,
        action: 'AGENT_COMPLETED',
      });
    }

    // If the task failed, log the failure
    if (serviceStatus.status === 'failed' && serviceStatus.errorType !== undefined) {
      await this.activityLogger.logFailure({
        taskId,
        agentId: taskId,
        modelUsed: serviceStatus.modelUsed ?? 'unknown',
        tokensUsed: serviceStatus.tokensUsed ?? 0,
        errorType: serviceStatus.errorType,
        orgId,
        errorMessage: serviceStatus.errorMessage,
      });
    }

    return serviceStatus;
  }

  private async callAgentService(
    taskId: string,
    request: AgentDispatchRequest,
  ): Promise<AgentServiceResponse> {
    const url = `${config.AGENT_SERVICE_URL}/tasks`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': config.AGENT_SERVICE_API_KEY,
      },
      body: JSON.stringify({
        taskId,
        projectId: request.projectId,
        type: request.type,
        payload: request.payload,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Agent service returned ${response.status}: ${body}`);
    }

    return response.json() as Promise<AgentServiceResponse>;
  }

  private async fetchAgentStatus(taskId: string): Promise<AgentStatusResponse> {
    const url = `${config.AGENT_SERVICE_URL}/tasks/${taskId}`;
    const response = await fetch(url, {
      headers: { 'X-Api-Key': config.AGENT_SERVICE_API_KEY },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Agent service returned ${response.status}`);
    }

    return response.json() as Promise<AgentStatusResponse>;
  }
}
