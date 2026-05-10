import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { FastifyInstance } from 'fastify';
import { TEST_USER, TEST_PROJECT_ID, TEST_TASK_ID } from '../setup.js';

vi.mock('fastify-plugin', () => ({
  default: (fn: unknown) => fn,
}));

// Mock the agent dispatcher so we don't make real HTTP calls
vi.mock('../../src/services/agent-dispatcher.js', () => ({
  AgentDispatcher: vi.fn().mockImplementation(() => ({
    dispatch: vi.fn().mockResolvedValue({
      taskId: TEST_TASK_ID,
      status: 'pending',
      estimatedDurationMs: 5000,
    }),
    getStatus: vi.fn().mockResolvedValue({
      taskId: TEST_TASK_ID,
      status: 'running',
      modelUsed: 'claude-sonnet-4-6',
      tokensUsed: 1234,
    }),
  })),
}));

vi.mock('../../src/services/activity-logger.js', () => ({
  ActivityLogger: vi.fn().mockImplementation(() => ({
    logAction: vi.fn().mockResolvedValue('activity-id'),
    logFailure: vi.fn().mockResolvedValue('activity-id'),
  })),
}));

vi.mock('../../src/services/credit-tracker.js', () => ({
  CreditTracker: vi.fn().mockImplementation(() => ({
    deductCredits: vi.fn().mockResolvedValue(990),
    recordTaskCost: vi.fn().mockResolvedValue(0.003),
    getCreditsRemaining: vi.fn().mockResolvedValue(990),
    getCostSummary: vi.fn().mockResolvedValue({ orgId: TEST_USER.orgId, period: '', totalCostUsd: 0, totalTokensUsed: 0, taskCount: 0, breakdown: [] }),
  })),
  calculateCostUsd: vi.fn().mockReturnValue(0.003),
}));

function getTestToken(app: FastifyInstance, role: 'owner' | 'admin' | 'engineer' | 'viewer' = 'engineer'): string {
  return app.jwt.sign({
    sub: TEST_USER.id,
    org: TEST_USER.orgId,
    email: TEST_USER.email,
    role,
  });
}

describe('Agents API', () => {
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

  describe('POST /agents/dispatch', () => {
    it('requires authentication', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          projectId: TEST_PROJECT_ID,
          type: 'requirements',
          payload: {},
        },
      });
      expect(response.statusCode).toBe(401);
    });

    it('rejects viewer role', async () => {
      const viewerToken = getTestToken(app, 'viewer');
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          projectId: TEST_PROJECT_ID,
          type: 'requirements',
          payload: {},
        },
        headers: { authorization: `Bearer ${viewerToken}` },
      });
      expect(response.statusCode).toBe(403);
      const body = response.json<{ type: string }>();
      expect(body.type).toContain('forbidden');
    });

    it('dispatches a task successfully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          projectId: TEST_PROJECT_ID,
          type: 'requirements',
          payload: { analysisDepth: 'full' },
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(202);
      const body = response.json<{ taskId: string; status: string }>();
      expect(body.taskId).toBe(TEST_TASK_ID);
      expect(body.status).toBe('pending');
    });

    it('validates required fields', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          // Missing projectId
          type: 'requirements',
          payload: {},
        },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
      const body = response.json<{ type: string }>();
      expect(body.type).toContain('validation');
    });

    it('rejects invalid task type', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          projectId: TEST_PROJECT_ID,
          type: 'invalid-type',
          payload: {},
        },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
    });

    it('rejects invalid projectId (not UUID)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/agents/dispatch',
        payload: {
          projectId: 'not-a-uuid',
          type: 'build',
          payload: {},
        },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(422);
    });
  });

  describe('GET /agents/:id/status', () => {
    it('requires authentication', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/agents/${TEST_TASK_ID}/status`,
      });
      expect(response.statusCode).toBe(401);
    });

    it('returns task status', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/agents/${TEST_TASK_ID}/status`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<{ taskId: string; status: string; modelUsed: string }>();
      expect(body.taskId).toBe(TEST_TASK_ID);
      expect(body.status).toBe('running');
      expect(body.modelUsed).toBe('claude-sonnet-4-6');
    });
  });
});

describe('Error shape conformance (RFC 7807)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('all 401 errors include type, title, status, detail', async () => {
    const response = await app.inject({ method: 'GET', url: '/projects' });
    const body = response.json<{ type: string; title: string; status: number; detail: string }>();
    expect(body.type).toMatch(/^https?:\/\//);
    expect(typeof body.title).toBe('string');
    expect(body.status).toBe(401);
    expect(typeof body.detail).toBe('string');
  });

  it('404 on unknown route returns RFC 7807 shape', async () => {
    const response = await app.inject({ method: 'GET', url: '/does-not-exist' });
    expect(response.statusCode).toBe(404);
    const body = response.json<{ type: string; status: number }>();
    expect(body.type).toMatch(/^https?:\/\//);
    expect(body.status).toBe(404);
  });
});
