import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, gte, lte, count, sum } from 'drizzle-orm';
import { agentTasks, activityLog, specs, incidents, pullRequests, organizations, projects } from '../db/schema.js';
import { CreditTracker } from '../services/credit-tracker.js';
import { requireRole } from '../middleware/rbac.js';
import { NotFoundError, ValidationError } from '../types/errors.js';
import type { CostSummary, UsageSummary } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const periodQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  orgId: z.string().uuid().optional(),
});

type PeriodQuery = z.infer<typeof periodQuerySchema>;

export async function adminRoutes(fastify: FastifyInstance): Promise<void> {
  const creditTracker = new CreditTracker(fastify.db);

  /**
   * GET /admin/costs
   * Cost breakdown by model for the requesting org (or any org for owners).
   */
  fastify.get<{ Querystring: PeriodQuery; Reply: CostSummary }>(
    '/admin/costs',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Get cost summary broken down by model',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            from: { type: 'string', format: 'date-time' },
            to: { type: 'string', format: 'date-time' },
            orgId: { type: 'string', format: 'uuid', description: 'Owner role only' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: PeriodQuery }>, reply) => {
      const queryResult = periodQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { from, to, orgId: queryOrgId } = queryResult.data;
      const { orgId: userOrgId, role } = request.user;

      // Owners can query any org; others are restricted to their own
      const targetOrgId = role === 'owner' && queryOrgId !== undefined ? queryOrgId : userOrgId;

      const periodStart = from !== undefined ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const periodEnd = to !== undefined ? new Date(to) : new Date();

      const summary = await creditTracker.getCostSummary(targetOrgId, periodStart, periodEnd);
      return reply.status(200).send(summary);
    },
  );

  /**
   * GET /admin/usage
   * Usage metrics (tasks, incidents, PRs, specs, credits) for the org.
   */
  fastify.get<{ Querystring: PeriodQuery; Reply: UsageSummary }>(
    '/admin/usage',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Get usage summary metrics',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            from: { type: 'string', format: 'date-time' },
            to: { type: 'string', format: 'date-time' },
            orgId: { type: 'string', format: 'uuid', description: 'Owner role only' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: PeriodQuery }>, reply) => {
      const queryResult = periodQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { from, to, orgId: queryOrgId } = queryResult.data;
      const { orgId: userOrgId, role } = request.user;

      const targetOrgId = role === 'owner' && queryOrgId !== undefined ? queryOrgId : userOrgId;

      const periodStart = from !== undefined ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const periodEnd = to !== undefined ? new Date(to) : new Date();

      // Fetch org to get credits
      const [org] = await fastify.db
        .select({ creditsRemaining: organizations.creditsRemaining })
        .from(organizations)
        .where(eq(organizations.id, targetOrgId))
        .limit(1);

      if (org === undefined) {
        throw new NotFoundError('Organization', targetOrgId, request.url);
      }

      // Build time range filter for tasks (joined through projects)
      const projectIds = await fastify.db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.orgId, targetOrgId));

      const projectIdList = projectIds.map((p) => p.id);

      if (projectIdList.length === 0) {
        return reply.status(200).send({
          orgId: targetOrgId,
          period: `${periodStart.toISOString()}/${periodEnd.toISOString()}`,
          tasksCompleted: 0,
          tasksFailed: 0,
          incidentsResolved: 0,
          specsGenerated: 0,
          prsCreated: 0,
          creditsUsed: 0,
          creditsRemaining: org.creditsRemaining,
        });
      }

      const [
        completedTasks,
        failedTasks,
        resolvedIncidents,
        specsGenerated,
        prsCreated,
        creditsUsedRows,
      ] = await Promise.all([
        fastify.db
          .select({ count: count() })
          .from(agentTasks)
          .where(
            and(
              eq(agentTasks.status, 'completed'),
              gte(agentTasks.completedAt, periodStart),
              lte(agentTasks.completedAt, periodEnd),
            ),
          ),
        fastify.db
          .select({ count: count() })
          .from(agentTasks)
          .where(
            and(
              eq(agentTasks.status, 'failed'),
              gte(agentTasks.completedAt, periodStart),
              lte(agentTasks.completedAt, periodEnd),
            ),
          ),
        fastify.db
          .select({ count: count() })
          .from(incidents)
          .where(
            and(
              eq(incidents.status, 'resolved'),
              gte(incidents.resolvedAt, periodStart),
              lte(incidents.resolvedAt, periodEnd),
            ),
          ),
        fastify.db
          .select({ count: count() })
          .from(specs)
          .where(
            and(
              gte(specs.createdAt, periodStart),
              lte(specs.createdAt, periodEnd),
            ),
          ),
        fastify.db
          .select({ count: count() })
          .from(pullRequests)
          .where(
            and(
              gte(pullRequests.createdAt, periodStart),
              lte(pullRequests.createdAt, periodEnd),
            ),
          ),
        fastify.db
          .select({ totalCost: sum(activityLog.costUsd) })
          .from(activityLog)
          .where(
            and(
              eq(activityLog.orgId, targetOrgId),
              gte(activityLog.timestamp, periodStart),
              lte(activityLog.timestamp, periodEnd),
            ),
          ),
      ]);

      const totalCostUsd = parseFloat(String(creditsUsedRows[0]?.totalCost ?? '0'));
      const creditsUsed = Math.ceil(totalCostUsd * 1000);

      const summary: UsageSummary = {
        orgId: targetOrgId,
        period: `${periodStart.toISOString()}/${periodEnd.toISOString()}`,
        tasksCompleted: completedTasks[0]?.count ?? 0,
        tasksFailed: failedTasks[0]?.count ?? 0,
        incidentsResolved: resolvedIncidents[0]?.count ?? 0,
        specsGenerated: specsGenerated[0]?.count ?? 0,
        prsCreated: prsCreated[0]?.count ?? 0,
        creditsUsed,
        creditsRemaining: org.creditsRemaining,
      };

      return reply.status(200).send(summary);
    },
  );
}
