import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, count } from 'drizzle-orm';
import { incidents, projects } from '../db/schema.js';
import { NotFoundError, ValidationError } from '../types/errors.js';
import { requireRole } from '../middleware/rbac.js';
import type { IncidentResponse, PaginatedResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const createIncidentSchema = z.object({
  projectId: z.string().uuid(),
  source: z.enum(['cloudwatch', 'datadog', 'sentry', 'pagerduty', 'manual']),
  alertData: z.record(z.unknown()),
});

const updateIncidentSchema = z.object({
  status: z.enum(['open', 'investigating', 'resolved', 'ignored']).optional(),
  rootCause: z.string().optional(),
  fixPrUrl: z.string().url().optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  projectId: z.string().uuid().optional(),
  status: z.enum(['open', 'investigating', 'resolved', 'ignored']).optional(),
  source: z.enum(['cloudwatch', 'datadog', 'sentry', 'pagerduty', 'manual']).optional(),
});

type CreateIncidentBody = z.infer<typeof createIncidentSchema>;
type UpdateIncidentBody = z.infer<typeof updateIncidentSchema>;
type ListQuery = z.infer<typeof listQuerySchema>;

function toIncidentResponse(i: typeof incidents.$inferSelect): IncidentResponse {
  return {
    id: i.id,
    projectId: i.projectId,
    source: i.source,
    alertData: i.alertData,
    rootCause: i.rootCause,
    fixPrUrl: i.fixPrUrl,
    status: i.status,
    createdAt: i.createdAt.toISOString(),
  };
}

export async function incidentRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /incidents
   */
  fastify.get<{ Querystring: ListQuery; Reply: PaginatedResponse<IncidentResponse> }>(
    '/incidents',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'List incidents',
        tags: ['Incidents'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            projectId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['open', 'investigating', 'resolved', 'ignored'] },
            source: { type: 'string', enum: ['cloudwatch', 'datadog', 'sentry', 'pagerduty', 'manual'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: ListQuery }>, reply) => {
      const queryResult = listQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { page, limit, projectId, status, source } = queryResult.data;
      const offset = (page - 1) * limit;
      const { orgId } = request.user;

      let query = fastify.db
        .select({ incident: incidents })
        .from(incidents)
        .innerJoin(projects, and(eq(projects.id, incidents.projectId), eq(projects.orgId, orgId)));

      if (projectId !== undefined) query = query.where(eq(incidents.projectId, projectId)) as typeof query;
      if (status !== undefined) query = query.where(eq(incidents.status, status)) as typeof query;
      if (source !== undefined) query = query.where(eq(incidents.source, source)) as typeof query;

      const rows = await query.limit(limit).offset(offset);

      const totalRows = await fastify.db
        .select({ count: count() })
        .from(incidents)
        .innerJoin(projects, and(eq(projects.id, incidents.projectId), eq(projects.orgId, orgId)));

      const total = totalRows[0]?.count ?? 0;

      return reply.status(200).send({
        data: rows.map((r) => toIncidentResponse(r.incident)),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    },
  );

  /**
   * POST /incidents
   * Manually create an incident.
   */
  fastify.post<{ Body: CreateIncidentBody; Reply: IncidentResponse }>(
    '/incidents',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Manually create an incident',
        tags: ['Incidents'],
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['projectId', 'source', 'alertData'],
          properties: {
            projectId: { type: 'string', format: 'uuid' },
            source: { type: 'string', enum: ['cloudwatch', 'datadog', 'sentry', 'pagerduty', 'manual'] },
            alertData: { type: 'object' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: CreateIncidentBody }>, reply) => {
      const parseResult = createIncidentSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid incident data', { issues: parseResult.error.issues }, request.url);
      }

      const { orgId } = request.user;

      const [project] = await fastify.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, parseResult.data.projectId), eq(projects.orgId, orgId)))
        .limit(1);

      if (project === undefined) {
        throw new ValidationError('Project not found or access denied', {}, request.url);
      }

      const [incident] = await fastify.db
        .insert(incidents)
        .values({
          projectId: parseResult.data.projectId,
          source: parseResult.data.source,
          alertData: parseResult.data.alertData,
          status: 'open',
        })
        .returning();

      if (incident === undefined) {
        throw new ValidationError('Failed to create incident', {}, request.url);
      }

      return reply.status(201).send(toIncidentResponse(incident));
    },
  );

  /**
   * GET /incidents/:id
   */
  fastify.get<{ Params: { id: string }; Reply: IncidentResponse }>(
    '/incidents/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get an incident by ID',
        tags: ['Incidents'],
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
        .select({ incident: incidents })
        .from(incidents)
        .innerJoin(projects, and(eq(projects.id, incidents.projectId), eq(projects.orgId, orgId)))
        .where(eq(incidents.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Incident', id, request.url);
      }

      return reply.status(200).send(toIncidentResponse(row.incident));
    },
  );

  /**
   * PATCH /incidents/:id
   */
  fastify.patch<{ Params: { id: string }; Body: UpdateIncidentBody; Reply: IncidentResponse }>(
    '/incidents/:id',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Update an incident',
        tags: ['Incidents'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string }; Body: UpdateIncidentBody }>, reply) => {
      const parseResult = updateIncidentSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid update data', { issues: parseResult.error.issues }, request.url);
      }

      const { id } = request.params;
      const { orgId } = request.user;

      const [row] = await fastify.db
        .select({ incident: incidents })
        .from(incidents)
        .innerJoin(projects, and(eq(projects.id, incidents.projectId), eq(projects.orgId, orgId)))
        .where(eq(incidents.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Incident', id, request.url);
      }

      const updateData: Partial<typeof incidents.$inferInsert> = { ...parseResult.data, updatedAt: new Date() };
      if (parseResult.data.status === 'resolved') {
        updateData.resolvedAt = new Date();
      }

      const [updated] = await fastify.db
        .update(incidents)
        .set(updateData)
        .where(eq(incidents.id, id))
        .returning();

      if (updated === undefined) {
        throw new NotFoundError('Incident', id, request.url);
      }

      return reply.status(200).send(toIncidentResponse(updated));
    },
  );

  /**
   * DELETE /incidents/:id
   */
  fastify.delete<{ Params: { id: string } }>(
    '/incidents/:id',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Delete an incident',
        tags: ['Incidents'],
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
        .select({ incident: incidents })
        .from(incidents)
        .innerJoin(projects, and(eq(projects.id, incidents.projectId), eq(projects.orgId, orgId)))
        .where(eq(incidents.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Incident', id, request.url);
      }

      await fastify.db.delete(incidents).where(eq(incidents.id, id));
      return reply.status(204).send();
    },
  );
}
