import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, count } from 'drizzle-orm';
import { agentTasks, projects } from '../db/schema.js';
import { NotFoundError, ValidationError } from '../types/errors.js';
import { requireRole } from '../middleware/rbac.js';
import type { AgentTaskResponse, PaginatedResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  projectId: z.string().uuid().optional(),
  type: z.enum(['requirements', 'build', 'monitoring']).optional(),
  status: z.enum(['pending', 'running', 'completed', 'failed', 'cancelled']).optional(),
});

const updateTaskSchema = z.object({
  status: z.enum(['cancelled']),
});

type ListQuery = z.infer<typeof listQuerySchema>;
type UpdateTaskBody = z.infer<typeof updateTaskSchema>;

function toTaskResponse(t: typeof agentTasks.$inferSelect): AgentTaskResponse {
  return {
    id: t.id,
    projectId: t.projectId,
    type: t.type,
    status: t.status,
    modelUsed: t.modelUsed,
    tokensUsed: t.tokensUsed,
    costUsd: t.costUsd !== null ? parseFloat(String(t.costUsd)) : null,
    startedAt: t.startedAt?.toISOString() ?? null,
    completedAt: t.completedAt?.toISOString() ?? null,
    errorType: t.errorType,
    createdAt: t.createdAt.toISOString(),
  };
}

export async function taskRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /tasks
   * List agent tasks with optional filters.
   */
  fastify.get<{ Querystring: ListQuery; Reply: PaginatedResponse<AgentTaskResponse> }>(
    '/tasks',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'List agent tasks',
        tags: ['Tasks'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            projectId: { type: 'string', format: 'uuid' },
            type: { type: 'string', enum: ['requirements', 'build', 'monitoring'] },
            status: { type: 'string', enum: ['pending', 'running', 'completed', 'failed', 'cancelled'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: ListQuery }>, reply) => {
      const queryResult = listQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { page, limit, projectId, type, status } = queryResult.data;
      const offset = (page - 1) * limit;
      const { orgId } = request.user;

      // Join through projects to enforce org-level access
      let query = fastify.db
        .select({ task: agentTasks })
        .from(agentTasks)
        .innerJoin(projects, and(eq(projects.id, agentTasks.projectId), eq(projects.orgId, orgId)));

      if (projectId !== undefined) {
        query = query.where(eq(agentTasks.projectId, projectId)) as typeof query;
      }
      if (type !== undefined) {
        query = query.where(eq(agentTasks.type, type)) as typeof query;
      }
      if (status !== undefined) {
        query = query.where(eq(agentTasks.status, status)) as typeof query;
      }

      const rows = await query.limit(limit).offset(offset);

      const totalRows = await fastify.db
        .select({ count: count() })
        .from(agentTasks)
        .innerJoin(projects, and(eq(projects.id, agentTasks.projectId), eq(projects.orgId, orgId)));

      const total = totalRows[0]?.count ?? 0;

      return reply.status(200).send({
        data: rows.map((r) => toTaskResponse(r.task)),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    },
  );

  /**
   * GET /tasks/:id
   */
  fastify.get<{ Params: { id: string }; Reply: AgentTaskResponse }>(
    '/tasks/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get an agent task by ID',
        tags: ['Tasks'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const { id } = request.params;
      const { orgId } = request.user;

      const [row] = await fastify.db
        .select({ task: agentTasks })
        .from(agentTasks)
        .innerJoin(projects, and(eq(projects.id, agentTasks.projectId), eq(projects.orgId, orgId)))
        .where(eq(agentTasks.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Task', id, request.url);
      }

      return reply.status(200).send(toTaskResponse(row.task));
    },
  );

  /**
   * PATCH /tasks/:id
   * Currently supports cancellation only.
   */
  fastify.patch<{ Params: { id: string }; Body: UpdateTaskBody; Reply: AgentTaskResponse }>(
    '/tasks/:id',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Update a task (cancel it)',
        tags: ['Tasks'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        body: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['cancelled'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string }; Body: UpdateTaskBody }>, reply) => {
      const parseResult = updateTaskSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Only status: cancelled is supported', {}, request.url);
      }

      const { id } = request.params;
      const { orgId } = request.user;

      const [row] = await fastify.db
        .select({ task: agentTasks })
        .from(agentTasks)
        .innerJoin(projects, and(eq(projects.id, agentTasks.projectId), eq(projects.orgId, orgId)))
        .where(eq(agentTasks.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Task', id, request.url);
      }

      const { task } = row;
      if (task.status !== 'pending' && task.status !== 'running') {
        throw new ValidationError(
          `Cannot cancel a task with status '${task.status}'.`,
          {},
          request.url,
        );
      }

      const [updated] = await fastify.db
        .update(agentTasks)
        .set({ status: 'cancelled', completedAt: new Date() })
        .where(eq(agentTasks.id, id))
        .returning();

      if (updated === undefined) {
        throw new NotFoundError('Task', id, request.url);
      }

      return reply.status(200).send(toTaskResponse(updated));
    },
  );

  /**
   * DELETE /tasks/:id
   * Hard delete — admin only.
   */
  fastify.delete<{ Params: { id: string } }>(
    '/tasks/:id',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Hard delete a task record',
        tags: ['Tasks'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        response: { 204: { type: 'null' } },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply) => {
      const { id } = request.params;
      const { orgId } = request.user;

      const [row] = await fastify.db
        .select({ task: agentTasks })
        .from(agentTasks)
        .innerJoin(projects, and(eq(projects.id, agentTasks.projectId), eq(projects.orgId, orgId)))
        .where(eq(agentTasks.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Task', id, request.url);
      }

      await fastify.db.delete(agentTasks).where(eq(agentTasks.id, id));
      return reply.status(204).send();
    },
  );
}
