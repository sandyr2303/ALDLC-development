import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { FastifyInstance } from 'fastify';

// Provide a mock fastify-plugin shim so plugins register correctly in test mode
vi.mock('fastify-plugin', () => ({
  default: (fn: unknown) => fn,
}));

describe('GET /health', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 with status ok', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ status: string; uptime: number; timestamp: string; version: string }>();
    expect(body.status).toBe('ok');
    expect(typeof body.uptime).toBe('number');
    expect(typeof body.timestamp).toBe('string');
    expect(typeof body.version).toBe('string');
  });

  it('includes a valid ISO timestamp', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    const body = response.json<{ timestamp: string }>();
    expect(() => new Date(body.timestamp).toISOString()).not.toThrow();
  });
});

describe('GET /ready', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 when all dependencies are healthy', async () => {
    const response = await app.inject({ method: 'GET', url: '/ready' });
    expect(response.statusCode).toBe(200);
    const body = response.json<{ ready: boolean; checks: { database: string; redis: string } }>();
    expect(body.ready).toBe(true);
    expect(body.checks.database).toBe('ok');
    expect(body.checks.redis).toBe('ok');
  });

  it('returns 503 if database check fails', async () => {
    // Override pool.query to simulate failure
    (app as FastifyInstance & { pgPool: { query: ReturnType<typeof vi.fn> } }).pgPool.query.mockRejectedValueOnce(
      new Error('connection refused'),
    );

    const response = await app.inject({ method: 'GET', url: '/ready' });
    expect(response.statusCode).toBe(503);
    const body = response.json<{ ready: boolean; checks: { database: string } }>();
    expect(body.ready).toBe(false);
    expect(body.checks.database).toBe('error');
  });

  it('returns 503 if Redis check fails', async () => {
    (app as FastifyInstance & { redis: { ping: ReturnType<typeof vi.fn> } }).redis.ping.mockRejectedValueOnce(
      new Error('redis down'),
    );

    const response = await app.inject({ method: 'GET', url: '/ready' });
    expect(response.statusCode).toBe(503);
    const body = response.json<{ ready: boolean; checks: { redis: string } }>();
    expect(body.ready).toBe(false);
    expect(body.checks.redis).toBe('error');
  });
});
