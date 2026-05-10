import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { eq, and, count } from 'drizzle-orm';
import { projects, specs, agentTasks } from '../db/schema.js';
import { NotFoundError, ValidationError, ForbiddenError } from '../types/errors.js';
import { requireRole } from '../middleware/rbac.js';
import type { ProjectResponse, ProjectKnowledgeResponse, PaginatedResponse } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  repoUrl: z.string().url(),
  platformMd: z.string().optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  repoUrl: z.string().url().optional(),
  platformMd: z.string().optional(),
  status: z.enum(['active', 'archived']).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['active', 'archived', 'indexing', 'error']).optional(),
});

type CreateProjectBody = z.infer<typeof createProjectSchema>;
type UpdateProjectBody = z.infer<typeof updateProjectSchema>;
type ListQuery = z.infer<typeof listQuerySchema>;

function toProjectResponse(p: typeof projects.$inferSelect): ProjectResponse {
  return {
    id: p.id,
    orgId: p.orgId,
    name: p.name,
    repoUrl: p.repoUrl,
    status: p.status,
    indexedAt: p.indexedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  };
}

export async function projectRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /projects
   * List all projects for the authenticated organization.
   */
  fastify.get<{ Querystring: ListQuery; Reply: PaginatedResponse<ProjectResponse> }>(
    '/projects',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'List projects for the authenticated organization',
        tags: ['Projects'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            status: { type: 'string', enum: ['active', 'archived', 'indexing', 'error'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: ListQuery }>, reply) => {
      const queryResult = listQuerySchema.safeParse(request.query);
      if (!queryResult.success) {
        throw new ValidationError('Invalid query parameters', { issues: queryResult.error.issues });
      }

      const { page, limit, status } = queryResult.data;
      const offset = (page - 1) * limit;
      const { orgId } = request.user;

      const conditions = status !== undefined
        ? and(eq(projects.orgId, orgId), eq(projects.status, status))
        : eq(projects.orgId, orgId);

      const [rows, [totalRow]] = await Promise.all([
        fastify.db.select().from(projects).where(conditions).limit(limit).offset(offset),
        fastify.db.select({ count: count() }).from(projects).where(conditions),
      ]);

      const total = totalRow?.count ?? 0;

      return reply.status(200).send({
        data: rows.map(toProjectResponse),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    },
  );

  /**
   * POST /projects
   * Create a new project.
   */
  fastify.post<{ Body: CreateProjectBody; Reply: ProjectResponse }>(
    '/projects',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Create a new project',
        tags: ['Projects'],
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['name', 'repoUrl'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 255 },
            repoUrl: { type: 'string', format: 'uri' },
            platformMd: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: CreateProjectBody }>, reply) => {
      const parseResult = createProjectSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError(
          'Invalid project data',
          { issues: parseResult.error.issues },
          request.url,
        );
      }

      const { orgId } = request.user;
      const { name, repoUrl, platformMd } = parseResult.data;

      const [project] = await fastify.db
        .insert(projects)
        .values({ orgId, name, repoUrl, platformMd: platformMd ?? null, status: 'active' })
        .returning();

      if (project === undefined) {
        throw new ValidationError('Failed to create project', {}, request.url);
      }

      return reply.status(201).send(toProjectResponse(project));
    },
  );

  /**
   * GET /projects/:id
   * Fetch a single project by ID.
   */
  fastify.get<{ Params: { id: string }; Reply: ProjectResponse }>(
    '/projects/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get a project by ID',
        tags: ['Projects'],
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

      const [project] = await fastify.db
        .select()
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.orgId, orgId)))
        .limit(1);

      if (project === undefined) {
        throw new NotFoundError('Project', id, request.url);
      }

      return reply.status(200).send(toProjectResponse(project));
    },
  );

  /**
   * PATCH /projects/:id
   * Update a project.
   */
  fastify.patch<{ Params: { id: string }; Body: UpdateProjectBody; Reply: ProjectResponse }>(
    '/projects/:id',
    {
      preHandler: [fastify.authenticate, requireRole('engineer')],
      schema: {
        description: 'Update a project',
        tags: ['Projects'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
      },
    },
    async (request: FastifyRequest<{ Params: { id: string }; Body: UpdateProjectBody }>, reply) => {
      const parseResult = updateProjectSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('Invalid update data', { issues: parseResult.error.issues }, request.url);
      }

      const { id } = request.params;
      const { orgId } = request.user;

      const [existing] = await fastify.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.orgId, orgId)))
        .limit(1);

      if (existing === undefined) {
        throw new NotFoundError('Project', id, request.url);
      }

      const updateData = parseResult.data;
      const [updated] = await fastify.db
        .update(projects)
        .set({ ...updateData, updatedAt: new Date() })
        .where(eq(projects.id, id))
        .returning();

      if (updated === undefined) {
        throw new NotFoundError('Project', id, request.url);
      }

      return reply.status(200).send(toProjectResponse(updated));
    },
  );

  /**
   * DELETE /projects/:id
   * Archive (soft delete) a project.
   */
  fastify.delete<{ Params: { id: string } }>(
    '/projects/:id',
    {
      preHandler: [fastify.authenticate, requireRole('admin')],
      schema: {
        description: 'Archive a project',
        tags: ['Projects'],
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

      const [existing] = await fastify.db
        .select({ id: projects.id, orgId: projects.orgId })
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.orgId, orgId)))
        .limit(1);

      if (existing === undefined) {
        throw new NotFoundError('Project', id, request.url);
      }

      if (existing.orgId !== orgId) {
        throw new ForbiddenError('You do not have access to this project.', request.url);
      }

      await fastify.db
        .update(projects)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(projects.id, id));

      return reply.status(204).send();
    },
  );

  /**
   * GET /projects/:id/knowledge
   * Returns the project's PLATFORM.md, indexing metadata, and counts.
   */
  fastify.get<{ Params: { id: string }; Reply: ProjectKnowledgeResponse }>(
    '/projects/:id/knowledge',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Get project knowledge store metadata',
        tags: ['Projects'],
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

      const [project] = await fastify.db
        .select()
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.orgId, orgId)))
        .limit(1);

      if (project === undefined) {
        throw new NotFoundError('Project', id, request.url);
      }

      const [[specCount], [taskCount]] = await Promise.all([
        fastify.db.select({ count: count() }).from(specs).where(eq(specs.projectId, id)),
        fastify.db.select({ count: count() }).from(agentTasks).where(eq(agentTasks.projectId, id)),
      ]);

      return reply.status(200).send({
        projectId: project.id,
        platformMd: project.platformMd,
        indexedAt: project.indexedAt?.toISOString() ?? null,
        specCount: specCount?.count ?? 0,
        taskCount: taskCount?.count ?? 0,
      });
    },
  );
}
