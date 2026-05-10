import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AgentDispatcher } from '../services/agent-dispatcher.js';
import { ActivityLogger } from '../services/activity-logger.js';
import { CreditTracker } from '../services/credit-tracker.js';
import { requireRole } from '../middleware/rbac.js';
import { ValidationError } from '../types/errors.js';
import type { AgentDispatchRequest, AgentDispatchResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const dispatchSchema = z.object({
  projectId: z.string().uuid(),
  type: z.enum(['requirements', 'build', 'monitoring']),
  payload: z.record(z.unknown()),
});

type DispatchBody = z.infer<typeof dispatchSchema>;

export async function agentRoutes(fastify: FastifyInstance): Promise<void> {
  // Instantiate services (could also be injected via DI container)
  const activityLogger = new ActivityLogger(fastify.db, fastify.log);
  const creditTracker = new CreditTracker(fastify.db);
  const dispatcher = new AgentDispatcher(fastify.db, activityLogger, creditTracker, fastify.log);

  /**
   * POST /agents/dispatch
   * Dispatches an agent task to the orchestration service.
   */
  fastify.post<{ Body: DispatchBody; Reply: AgentDispatchResponse }>(
    '/agents/dispatch',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Dispatch an agent task',
        tags: ['Agents'],
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['projectId', 'type', 'payload'],
          properties: {
            projectId: { type: 'string', format: 'uuid' },
            type: { type: 'string', enum: ['requirements', 'build', 'monitoring'] },
            payload: { type: 'object' },
          },
        },
        response: {
          202: {
            type: 'object',
            properties: {
              taskId: { type: 'string', format: 'uuid' },
              status: { type: 'string' },
              estimatedDurationMs: { type: 'number' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: DispatchBody }>, reply) => {
      const parseResult = dispatchSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError(
          'Invalid dispatch request',
          { issues: parseResult.error.issues },
          request.url,
        );
      }

      const dispatchRequest: AgentDispatchRequest = {
        projectId: parseResult.data.projectId,
        type: parseResult.data.type,
        payload: parseResult.data.payload,
      };

      const result = await dispatcher.dispatch(request.user.orgId, dispatchRequest);
      return reply.status(202).send(result);
    },
  );

  /**
   * GET /agents/:id/status
   * Polls the agent service for live task status and syncs cost data.
   */
  fastify.get<{ Params: { id: string } }>(
    '/agents/:id/status',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get live status of an agent task',
        tags: ['Agents'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              taskId: { type: 'string' },
              status: { type: 'string' },
              modelUsed: { type: 'string' },
              tokensUsed: { type: 'number' },
              errorType: { type: 'string' },
              completedAt: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const { id } = request.params;
      const status = await dispatcher.getStatus(id, request.user.orgId);
      return reply.status(200).send(status);
    },
  );
}
