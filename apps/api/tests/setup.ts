import { vi, beforeAll, afterAll } from 'vitest';

// ── Environment stubs ─────────────────────────────────────────────────────────
// Set all required env vars before any module imports config.ts

process.env['NODE_ENV'] = 'test';
process.env['PORT'] = '3001';
process.env['LOG_LEVEL'] = 'silent';
process.env['DATABASE_URL'] = 'postgresql://test:test@localhost:5432/aldlc_test';
process.env['REDIS_URL'] = 'redis://localhost:6379/1';
process.env['VAULT_ADDR'] = 'http://localhost:8200';
process.env['VAULT_TOKEN'] = 'test-vault-token';
process.env['VAULT_NAMESPACE'] = 'test';
process.env['WORKOS_API_KEY'] = 'sk_test_workos_key';
process.env['WORKOS_CLIENT_ID'] = 'client_test_id';
process.env['WORKOS_WEBHOOK_SECRET'] = 'test-webhook-secret';
process.env['WORKOS_REDIRECT_URI'] = 'http://localhost:3001/auth/callback';
process.env['JWT_SECRET'] = 'test-jwt-secret-that-is-at-least-32-chars-long';
process.env['JWT_EXPIRY'] = '15m';
process.env['JWT_REFRESH_EXPIRY'] = '7d';
process.env['AGENT_SERVICE_URL'] = 'http://localhost:4000';
process.env['AGENT_SERVICE_API_KEY'] = 'test-agent-key';
process.env['ALLOWED_ORIGINS'] = 'http://localhost:3001';
process.env['AWS_REGION'] = 'us-east-1';

// ── Module mocks ──────────────────────────────────────────────────────────────

// Mock the database plugin to avoid needing a real PostgreSQL instance in unit tests
vi.mock('../src/plugins/database.js', () => ({
  default: {
    name: 'database',
    [Symbol.for('skip-override')]: true,
    fastify: async (app: { decorate: (name: string, val: unknown) => void }) => {
      app.decorate('db', createMockDb());
      app.decorate('pgPool', {
        query: vi.fn().mockResolvedValue({ rows: [] }),
        connect: vi.fn().mockResolvedValue({
          query: vi.fn().mockResolvedValue({ rows: [] }),
          release: vi.fn(),
        }),
        end: vi.fn().mockResolvedValue(undefined),
      });
    },
  },
}));

// Mock the Redis plugin
vi.mock('../src/plugins/redis.js', () => ({
  default: {
    name: 'redis',
    [Symbol.for('skip-override')]: true,
    fastify: async (app: { decorate: (name: string, val: unknown) => void }) => {
      app.decorate('redis', createMockRedis());
    },
  },
}));

// Mock the Vault plugin
vi.mock('../src/plugins/vault.js', () => ({
  default: {
    name: 'vault',
    [Symbol.for('skip-override')]: true,
    fastify: async (app: { decorate: (name: string, val: unknown) => void }) => {
      app.decorate('secrets', {
        getSecret: vi.fn().mockResolvedValue('test-secret'),
        getSecretJson: vi.fn().mockResolvedValue({}),
      });
    },
  },
}));

// Mock OTel init
vi.mock('../src/otel.js', () => ({}));

// ── Mock factories ────────────────────────────────────────────────────────────

export function createMockDb() {
  const chainable = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue([]),
    onConflictDoUpdate: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue([]),
  };
  return chainable;
}

export function createMockRedis() {
  return {
    ping: vi.fn().mockResolvedValue('PONG'),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    pipeline: vi.fn().mockReturnValue({
      zremrangebyscore: vi.fn().mockReturnThis(),
      zadd: vi.fn().mockReturnThis(),
      zcard: vi.fn().mockReturnThis(),
      pexpire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([[null, 0], [null, 1], [null, 1], [null, 1]]),
    }),
    quit: vi.fn().mockResolvedValue('OK'),
    on: vi.fn(),
  };
}

// ── JWT helper for test tokens ────────────────────────────────────────────────

export const TEST_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  orgId: '00000000-0000-0000-0000-000000000002',
  email: 'test@example.com',
  role: 'admin' as const,
};

export const TEST_PROJECT_ID = '00000000-0000-0000-0000-000000000003';
export const TEST_SPEC_ID = '00000000-0000-0000-0000-000000000004';
export const TEST_TASK_ID = '00000000-0000-0000-0000-000000000005';

beforeAll(() => {
  // Global setup
});

afterAll(() => {
  vi.clearAllMocks();
});
