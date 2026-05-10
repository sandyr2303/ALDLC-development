import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { FastifyInstance } from 'fastify';
import { TEST_USER, TEST_PROJECT_ID } from '../setup.js';

vi.mock('fastify-plugin', () => ({
  default: (fn: unknown) => fn,
}));

// Helper to generate a signed JWT for test requests
function getTestToken(app: FastifyInstance): string {
  return app.jwt.sign({
    sub: TEST_USER.id,
    org: TEST_USER.orgId,
    email: TEST_USER.email,
    role: TEST_USER.role,
  });
}

const MOCK_PROJECT = {
  id: TEST_PROJECT_ID,
  orgId: TEST_USER.orgId,
  name: 'Test Project',
  repoUrl: 'https://github.com/example/repo',
  status: 'active' as const,
  platformMd: null,
  indexedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('Projects API', () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    token = getTestToken(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /projects', () => {
    it('requires authentication', async () => {
      const response = await app.inject({ method: 'GET', url: '/projects' });
      expect(response.statusCode).toBe(401);
      const body = response.json<{ type: string; status: number }>();
      expect(body.type).toContain('unauthorized');
      expect(body.status).toBe(401);
    });

    it('returns paginated projects for authenticated user', async () => {
      // Simulate the DB returning one project
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockReturnThis();
      db.limit.mockReturnThis();
      db.offset.mockResolvedValueOnce([MOCK_PROJECT]);
      // Count query
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockResolvedValueOnce([{ count: 1 }]);

      const response = await app.inject({
        method: 'GET',
        url: '/projects',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ data: unknown[]; pagination: { page: number; total: number } }>();
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.pagination.page).toBe(1);
    });

    it('validates query parameters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/projects?page=0',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
    });
  });

  describe('POST /projects', () => {
    it('requires authentication', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/projects',
        payload: { name: 'New Project', repoUrl: 'https://github.com/test/repo' },
      });
      expect(response.statusCode).toBe(401);
    });

    it('creates a project with valid body', async () => {
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;
      db.insert.mockReturnThis();
      db.values.mockReturnThis();
      db.returning.mockResolvedValueOnce([MOCK_PROJECT]);

      const response = await app.inject({
        method: 'POST',
        url: '/projects',
        payload: { name: 'New Project', repoUrl: 'https://github.com/test/repo' },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json<{ id: string; name: string }>();
      expect(body.id).toBe(TEST_PROJECT_ID);
      expect(body.name).toBe('Test Project');
    });

    it('rejects invalid repoUrl', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/projects',
        payload: { name: 'New Project', repoUrl: 'not-a-url' },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
      const body = response.json<{ type: string }>();
      expect(body.type).toContain('validation');
    });

    it('rejects empty name', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/projects',
        payload: { name: '', repoUrl: 'https://github.com/test/repo' },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
    });
  });

  describe('GET /projects/:id', () => {
    it('returns 404 for non-existent project', async () => {
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockReturnThis();
      db.limit.mockResolvedValueOnce([]);

      const response = await app.inject({
        method: 'GET',
        url: `/projects/${TEST_PROJECT_ID}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(404);
      const body = response.json<{ type: string; status: number }>();
      expect(body.status).toBe(404);
      expect(body.type).toContain('not-found');
    });

    it('returns a project when found', async () => {
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockReturnThis();
      db.limit.mockResolvedValueOnce([MOCK_PROJECT]);

      const response = await app.inject({
        method: 'GET',
        url: `/projects/${TEST_PROJECT_ID}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ id: string }>();
      expect(body.id).toBe(TEST_PROJECT_ID);
    });
  });

  describe('DELETE /projects/:id', () => {
    it('requires admin role', async () => {
      const engineerToken = app.jwt.sign({
        sub: TEST_USER.id,
        org: TEST_USER.orgId,
        email: TEST_USER.email,
        role: 'viewer',
      });

      const response = await app.inject({
        method: 'DELETE',
        url: `/projects/${TEST_PROJECT_ID}`,
        headers: { authorization: `Bearer ${engineerToken}` },
      });

      expect(response.statusCode).toBe(403);
    });

    it('returns 404 when project not found', async () => {
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockReturnThis();
      db.limit.mockResolvedValueOnce([]);

      const response = await app.inject({
        method: 'DELETE',
        url: `/projects/${TEST_PROJECT_ID}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe('GET /projects/:id/knowledge', () => {
    it('returns project knowledge metadata', async () => {
      const db = app.db as ReturnType<typeof import('../setup.js').createMockDb>;

      // Project lookup
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockReturnThis();
      db.limit.mockResolvedValueOnce([MOCK_PROJECT]);
      // Spec count
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockResolvedValueOnce([{ count: 3 }]);
      // Task count
      db.select.mockReturnThis();
      db.from.mockReturnThis();
      db.where.mockResolvedValueOnce([{ count: 7 }]);

      const response = await app.inject({
        method: 'GET',
        url: `/projects/${TEST_PROJECT_ID}/knowledge`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ projectId: string; specCount: number; taskCount: number }>();
      expect(body.projectId).toBe(TEST_PROJECT_ID);
    });
  });
});
