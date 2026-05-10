import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, count } from 'drizzle-orm';
import { specs, projects } from '../db/schema.js';
import { NotFoundError, ValidationError, ForbiddenError } from '../types/errors.js';
import { requireRole } from '../middleware/rbac.js';
import type { SpecResponse, PaginatedResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const createSpecSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(1).max(512),
  content: z.string().min(1),
  provenance: z.string().optional(),
});

const updateSpecSchema = z.object({
  title: z.string().min(1).max(512).optional(),
  content: z.string().min(1).optional(),
  status: z.enum(['draft', 'approved', 'rejected']).optional(),
  provenance: z.string().optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  projectId: z.string().uuid().optional(),
  status: z.enum(['draft', 'approved', 'rejected']).optional(),
});

type CreateSpecBody = z.infer<typeof createSpecSchema>;
type UpdateSpecBody = z.infer<typeof updateSpecSchema>;
type ListQuery = z.infer<typeof listQuerySchema>;

function toSpecResponse(s: typeof specs.$inferSelect): SpecResponse {
  return {
    id: s.id,
    projectId: s.projectId,
    title: s.title,
    content: s.content,
    status: s.status,
    provenance: s.provenance,
    createdAt: s.createdAt.toISOString(),
  };
}

async function assertProjectAccess(
  fastify: FastifyInstance,
  projectId: string,
  orgId: string,
  url: string,
): Promise<void> {
  const [project] = await fastify.db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .limit(1);

  if (project === undefined) {
    throw new ForbiddenError('Project not found or access denied.', url);
  }
}

export async function specRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /specs
   * List specs, optionally filtered by projectId and status.
   */
  fastify.get<{ Querystring: ListQuery; Reply: PaginatedResponse<SpecResponse> }>(
    '/specs',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'List requirement specifications',
        tags: ['Specs'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            projectId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['draft', 'approved', 'rejected'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: ListQuery }>, reply) => {
      const queryResult = listQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { page, limit, projectId, status } = queryResult.data;
      const offset = (page - 1) * limit;
      const { orgId } = request.user;

      // Build join-based query to ensure org-level access control
      let query = fastify.db
        .select({ spec: specs })
        .from(specs)
        .innerJoin(projects, and(eq(projects.id, specs.projectId), eq(projects.orgId, orgId)));

      if (projectId !== undefined) {
        query = query.where(eq(specs.projectId, projectId)) as typeof query;
      }
      if (status !== undefined) {
        query = query.where(eq(specs.status, status)) as typeof query;
      }

      const rows = await query.limit(limit).offset(offset);

      const totalRows = await fastify.db
        .select({ count: count() })
        .from(specs)
        .innerJoin(projects, and(eq(projects.id, specs.projectId), eq(projects.orgId, orgId)));

      const total = totalRows[0]?.count ?? 0;

      return reply.status(200).send({
        data: rows.map((r) => toSpecResponse(r.spec)),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    },
  );

  /**
   * POST /specs
   * Create a new spec for a project.
   */
  fastify.post<{ Body: CreateSpecBody; Reply: SpecResponse }>(
    '/specs',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Create a new requirement specification',
        tags: ['Specs'],
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['projectId', 'title', 'content'],
          properties: {
            projectId: { type: 'string', format: 'uuid' },
            title: { type: 'string' },
            content: { type: 'string' },
            provenance: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: CreateSpecBody }>, reply) => {
      const parseResult = createSpecSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid spec data', { issues: parseResult.error.issues }, request.url);
      }

      const { orgId } = request.user;
      await assertProjectAccess(fastify, parseResult.data.projectId, orgId, request.url);

      const [spec] = await fastify.db
        .insert(specs)
        .values({
          projectId: parseResult.data.projectId,
          title: parseResult.data.title,
          content: parseResult.data.content,
          provenance: parseResult.data.provenance ?? null,
          status: 'draft',
        })
        .returning();

      if (spec === undefined) {
        throw new ValidationError('Failed to create spec', {}, request.url);
      }

      return reply.status(201).send(toSpecResponse(spec));
    },
  );

  /**
   * GET /specs/:id
   */
  fastify.get<{ Params: { id: string }; Reply: SpecResponse }>(
    '/specs/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get a spec by ID',
        tags: ['Specs'],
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
        .select({ spec: specs })
        .from(specs)
        .innerJoin(projects, and(eq(projects.id, specs.projectId), eq(projects.orgId, orgId)))
        .where(eq(specs.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Spec', id, request.url);
      }

      return reply.status(200).send(toSpecResponse(row.spec));
    },
  );

  /**
   * PATCH /specs/:id
   * Update title, content, or status (approve/reject).
   */
  fastify.patch<{ Params: { id: string }; Body: UpdateSpecBody; Reply: SpecResponse }>(
    '/specs/:id',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Update a spec (including approval)',
        tags: ['Specs'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string }; Body: UpdateSpecBody }>, reply) => {
      const parseResult = updateSpecSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid update data', { issues: parseResult.error.issues }, request.url);
      }

      const { id } = request.params;
      const { orgId, id: userId } = request.user;

      const [row] = await fastify.db
        .select({ spec: specs })
        .from(specs)
        .innerJoin(projects, and(eq(projects.id, specs.projectId), eq(projects.orgId, orgId)))
        .where(eq(specs.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Spec', id, request.url);
      }

      const updatePayload: Partial<typeof specs.$inferInsert> = {
        ...parseResult.data,
        updatedAt: new Date(),
      };

      if (parseResult.data.status === 'approved' || parseResult.data.status === 'rejected') {
        updatePayload.approvedBy = userId;
        updatePayload.approvedAt = new Date();
      }

      const [updated] = await fastify.db
        .update(specs)
        .set(updatePayload)
        .where(eq(specs.id, id))
        .returning();

      if (updated === undefined) {
        throw new NotFoundError('Spec', id, request.url);
      }

      return reply.status(200).send(toSpecResponse(updated));
    },
  );

  /**
   * DELETE /specs/:id
   */
  fastify.delete<{ Params: { id: string } }>(
    '/specs/:id',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Delete a spec',
        tags: ['Specs'],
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
        .select({ spec: specs })
        .from(specs)
        .innerJoin(projects, and(eq(projects.id, specs.projectId), eq(projects.orgId, orgId)))
        .where(eq(specs.id, id))
        .limit(1);

      if (row === undefined) {
        throw new NotFoundError('Spec', id, request.url);
      }

      await fastify.db.delete(specs).where(eq(specs.id, id));
      return reply.status(204).send();
    },
  );
}
