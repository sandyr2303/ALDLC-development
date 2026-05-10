import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, gte, lte, count as countFn } from 'drizzle-orm';
import { activityLog } from '../db/schema.js';
import { ValidationError } from '../types/errors.js';
import type { ActivityLogEntry, PaginatedResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  projectId: z.string().uuid().optional(),
  taskId: z.string().uuid().optional(),
  agentId: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

type ListQuery = z.infer<typeof listQuerySchema>;

function toActivityEntry(r: typeof activityLog.$inferSelect): ActivityLogEntry {
  return {
    id: r.id,
    orgId: r.orgId,
    projectId: r.projectId,
    taskId: r.taskId,
    agentId: r.agentId,
    modelUsed: r.modelUsed,
    tokensUsed: r.tokensUsed,
    costUsd: r.costUsd !== null ? parseFloat(String(r.costUsd)) : null,
    action: r.action,
    metadata: r.metadata,
    timestamp: r.timestamp.toISOString(),
  };
}

export async function activityRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /activity
   * Retrieve the activity log for the authenticated organization.
   */
  fastify.get<{ Querystring: ListQuery; Reply: PaginatedResponse<ActivityLogEntry> }>(
    '/activity',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get the activity log with agent costs',
        tags: ['Activity'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            projectId: { type: 'string', format: 'uuid' },
            taskId: { type: 'string', format: 'uuid' },
            agentId: { type: 'string' },
            from: { type: 'string', format: 'date-time' },
            to: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: ListQuery }>, reply) => {
      const queryResult = listQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { page, limit, projectId, taskId, agentId, from, to } = queryResult.data;
      const offset = (page - 1) * limit;
      const { orgId } = request.user;

      const conditions: ReturnType<typeof and>[] = [eq(activityLog.orgId, orgId) as ReturnType<typeof and>];

      if (projectId !== undefined) conditions.push(eq(activityLog.projectId, projectId) as ReturnType<typeof and>);
      if (taskId !== undefined) conditions.push(eq(activityLog.taskId, taskId) as ReturnType<typeof and>);
      if (agentId !== undefined) conditions.push(eq(activityLog.agentId, agentId) as ReturnType<typeof and>);
      if (from !== undefined) conditions.push(gte(activityLog.timestamp, new Date(from)) as ReturnType<typeof and>);
      if (to !== undefined) conditions.push(lte(activityLog.timestamp, new Date(to)) as ReturnType<typeof and>);

      const whereClause = conditions.length === 1 ? conditions[0] : and(...conditions);

      const [rows, totalRows] = await Promise.all([
        fastify.db
          .select()
          .from(activityLog)
          .where(whereClause)
          .orderBy(activityLog.timestamp)
          .limit(limit)
          .offset(offset),
        fastify.db.select({ count: countFn() }).from(activityLog).where(whereClause),
      ]);

      const total = totalRows[0]?.count ?? 0;

      return reply.status(200).send({
        data: rows.map(toActivityEntry),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    },
  );
}
