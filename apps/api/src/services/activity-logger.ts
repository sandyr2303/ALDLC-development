import { FastifyBaseLogger } from 'fastify';
import { eq } from 'drizzle-orm';
import type { Database } from '../plugins/database.js';
import { activityLog } from '../db/schema.js';
import type { AgentErrorType } from '../types/errors.js';

export interface AgentActionParams {
  orgId: string;
  projectId?: string;
  taskId?: string;
  agentId?: string;
  modelUsed?: string;
  tokensUsed?: number;
  costUsd?: number;
  action: string;
  metadata?: Record<string, unknown>;
}

export interface AgentFailureParams {
  taskId: string;
  agentId: string;
  modelUsed: string;
  tokensUsed: number;
  errorType: AgentErrorType;
  orgId: string;
  projectId?: string;
  errorMessage?: string;
}

/**
 * Immutable structured activity logger.
 * Every agent action and failure is persisted to the activity_log table
 * and emitted as a structured log entry.
 */
export class ActivityLogger {
  constructor(
    private readonly db: Database,
    private readonly logger: FastifyBaseLogger,
  ) {}

  async logAction(params: AgentActionParams): Promise<string> {
    const [row] = await this.db
      .insert(activityLog)
      .values({
        orgId: params.orgId,
        projectId: params.projectId ?? null,
        taskId: params.taskId ?? null,
        agentId: params.agentId ?? null,
        modelUsed: params.modelUsed ?? null,
        tokensUsed: params.tokensUsed ?? null,
        costUsd: params.costUsd !== undefined ? String(params.costUsd) : null,
        action: params.action,
        metadata: params.metadata ?? null,
        timestamp: new Date(),
      })
      .returning({ id: activityLog.id });

    const id = row?.id ?? 'unknown';

    this.logger.info(
      {
        activity_id: id,
        org_id: params.orgId,
        project_id: params.projectId,
        task_id: params.taskId,
        agent_id: params.agentId,
        model_used: params.modelUsed,
        tokens_used: params.tokensUsed,
        cost_usd: params.costUsd,
        action: params.action,
      },
      'Agent action logged',
    );

    return id;
  }

  /**
   * Logs an agent failure with all required fields per platform spec.
   * task_id, agent_id, model_used, tokens_used, error_type, timestamp are mandatory.
   */
  async logFailure(params: AgentFailureParams): Promise<string> {
    const timestamp = new Date();

    const [row] = await this.db
      .insert(activityLog)
      .values({
        orgId: params.orgId,
        projectId: params.projectId ?? null,
        taskId: params.taskId,
        agentId: params.agentId,
        modelUsed: params.modelUsed,
        tokensUsed: params.tokensUsed,
        costUsd: null,
        action: `AGENT_FAILURE:${params.errorType}`,
        metadata: {
          error_type: params.errorType,
          error_message: params.errorMessage ?? null,
        },
        timestamp,
      })
      .returning({ id: activityLog.id });

    const id = row?.id ?? 'unknown';

    // Structured log with all required failure fields
    this.logger.error(
      {
        activity_id: id,
        task_id: params.taskId,
        agent_id: params.agentId,
        model_used: params.modelUsed,
        tokens_used: params.tokensUsed,
        error_type: params.errorType,
        error_message: params.errorMessage,
        timestamp: timestamp.toISOString(),
      },
      'Agent task failure',
    );

    return id;
  }

  async getActivityForOrg(
    orgId: string,
    page: number,
    limit: number,
  ): Promise<{ rows: (typeof activityLog.$inferSelect)[]; total: number }> {
    const offset = (page - 1) * limit;

    const [rows, countResult] = await Promise.all([
      this.db
        .select()
        .from(activityLog)
        .where(eq(activityLog.orgId, orgId))
        .orderBy(activityLog.timestamp)
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: activityLog.id })
        .from(activityLog)
        .where(eq(activityLog.orgId, orgId)),
    ]);

    return { rows, total: countResult.length };
  }
}
