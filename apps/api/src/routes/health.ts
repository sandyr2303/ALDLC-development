import { FastifyInstance } from 'fastify';
import { z } from 'zod';

const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  uptime: z.number(),
  timestamp: z.string(),
  version: z.string(),
});

const readyResponseSchema = z.object({
  ready: z.boolean(),
  checks: z.object({
    database: z.enum(['ok', 'error']),
    redis: z.enum(['ok', 'error']),
  }),
});

type HealthResponse = z.infer<typeof healthResponseSchema>;
type ReadyResponse = z.infer<typeof readyResponseSchema>;

const API_VERSION = '0.1.0';

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /health
   * Liveness probe — returns 200 if the process is alive.
   */
  fastify.get<{ Reply: HealthResponse }>(
    '/health',
    {
      schema: {
        description: 'Liveness probe',
        tags: ['Health'],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ok', 'degraded', 'error'] },
              uptime: { type: 'number' },
              timestamp: { type: 'string', format: 'date-time' },
              version: { type: 'string' },
            },
            required: ['status', 'uptime', 'timestamp', 'version'],
          },
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        version: API_VERSION,
      });
    },
  );

  /**
   * GET /ready
   * Readiness probe — checks database and Redis connectivity.
   */
  fastify.get<{ Reply: ReadyResponse }>(
    '/ready',
    {
      schema: {
        description: 'Readiness probe',
        tags: ['Health'],
        response: {
          200: {
            type: 'object',
            properties: {
              ready: { type: 'boolean' },
              checks: {
                type: 'object',
                properties: {
                  database: { type: 'string', enum: ['ok', 'error'] },
                  redis: { type: 'string', enum: ['ok', 'error'] },
                },
              },
            },
          },
          503: { type: 'object' },
        },
      },
    },
    async (_request, reply) => {
      const checks = {
        database: 'ok' as const,
        redis: 'ok' as const,
      };
      let hasError = false;

      // Check database
      try {
        await fastify.pgPool.query('SELECT 1');
      } catch {
        (checks as { database: 'ok' | 'error' }).database = 'error';
        hasError = true;
      }

      // Check Redis
      try {
        await fastify.redis.ping();
      } catch {
        (checks as { redis: 'ok' | 'error' }).redis = 'error';
        hasError = true;
      }

      const status = hasError ? 503 : 200;
      return reply.status(status).send({ ready: !hasError, checks });
    },
  );
}
