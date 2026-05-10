import Fastify, { FastifyInstance, FastifyError } from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';

import { config, allowedOrigins, isDevelopment } from './config.js';
import { ApiError, InternalError } from './types/errors.js';
import type { ProblemDetail } from './types/errors.js';

// Plugins
import databasePlugin from './plugins/database.js';
import redisPlugin from './plugins/redis.js';
import vaultPlugin from './plugins/vault.js';
import authPlugin from './plugins/auth.js';

// Routes
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { projectRoutes } from './routes/projects.js';
import { specRoutes } from './routes/specs.js';
import { taskRoutes } from './routes/tasks.js';
import { incidentRoutes } from './routes/incidents.js';
import { agentRoutes } from './routes/agents.js';
import { activityRoutes } from './routes/activity.js';
import { webhookRoutes } from './routes/webhooks.js';
import { adminRoutes } from './routes/admin.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      ...(isDevelopment
        ? {
            transport: {
              target: 'pino-pretty',
              options: { colorize: true, translateTime: 'HH:MM:ss Z', ignore: 'pid,hostname' },
            },
          }
        : {}),
    },
    genReqId: () => crypto.randomUUID(),
    trustProxy: true,
    // Expose rawBody for webhook HMAC verification
    bodyLimit: 1_048_576, // 1 MB
  });

  // ── Security headers ────────────────────────────────────────────────────────
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: isDevelopment ? false : undefined,
  });

  // ── CORS ────────────────────────────────────────────────────────────────────
  await app.register(fastifyCors, {
    origin: (origin, cb) => {
      if (origin === undefined || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error('Not allowed by CORS'), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // ── OpenAPI 3.1 ─────────────────────────────────────────────────────────────
  await app.register(fastifySwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'ALDLC Enterprise API',
        description: 'AI-powered SDLC automation platform REST API',
        version: '0.1.0',
        contact: { email: 'eng@aldlc.io' },
      },
      servers: [
        { url: `http://localhost:${config.PORT}`, description: 'Local development' },
        { url: 'https://api.aldlc.io', description: 'Production' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
        schemas: {
          ProblemDetail: {
            type: 'object',
            required: ['type', 'title', 'status', 'detail'],
            properties: {
              type: { type: 'string', format: 'uri' },
              title: { type: 'string' },
              status: { type: 'integer' },
              detail: { type: 'string' },
              instance: { type: 'string' },
              extensions: { type: 'object' },
            },
          },
        },
      },
      tags: [
        { name: 'Health', description: 'Liveness and readiness probes' },
        { name: 'Auth', description: 'SSO and token management' },
        { name: 'Projects', description: 'Project management' },
        { name: 'Specs', description: 'Requirement specifications' },
        { name: 'Tasks', description: 'Agent task management' },
        { name: 'Incidents', description: 'Production incident management' },
        { name: 'Agents', description: 'Agent dispatch and status' },
        { name: 'Activity', description: 'Activity log and cost tracking' },
        { name: 'Webhooks', description: 'Monitoring webhook receivers' },
        { name: 'Admin', description: 'Cost and usage administration' },
      ],
    },
  });

  // ── Swagger UI (non-production only) ────────────────────────────────────────
  if (isDevelopment) {
    await app.register(fastifySwaggerUi, {
      routePrefix: '/docs',
      uiConfig: { docExpansion: 'list', deepLinking: false },
    });
  }

  // ── Infrastructure plugins ──────────────────────────────────────────────────
  await app.register(vaultPlugin);
  await app.register(databasePlugin);
  await app.register(redisPlugin);
  await app.register(authPlugin);

  // ── Raw body for webhook signature verification ───────────────────────────
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    try {
      const str = (body as Buffer).toString('utf8');
      const parsed: unknown = JSON.parse(str);
      // Attach raw buffer for HMAC verification
      (req as typeof req & { rawBody: Buffer }).rawBody = body as Buffer;
      done(null, parsed);
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  // ── Global error handler — RFC 7807 ────────────────────────────────────────
  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    // Typed ApiError (RFC 7807)
    if (error instanceof ApiError) {
      return reply.status(error.status).header('Content-Type', 'application/problem+json').send(error.toProblemDetail());
    }

    // Fastify validation errors (schema mismatch)
    if ('validation' in error && error.validation !== undefined) {
      const problem: ProblemDetail = {
        type: 'https://problems.aldlc.io/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: error.message,
        instance: request.url,
        extensions: { validation: error.validation },
      };
      return reply.status(400).header('Content-Type', 'application/problem+json').send(problem);
    }

    // Fastify 404 (route not found)
    if ('statusCode' in error && error.statusCode === 404) {
      const problem: ProblemDetail = {
        type: 'https://problems.aldlc.io/not-found',
        title: 'Not Found',
        status: 404,
        detail: `Route ${request.method} ${request.url} does not exist.`,
        instance: request.url,
      };
      return reply.status(404).header('Content-Type', 'application/problem+json').send(problem);
    }

    // Unexpected error
    const internalError = new InternalError(
      isDevelopment ? error.message : 'An unexpected error occurred.',
      request.url,
    );
    app.log.error(
      { err: error, request_id: request.id, method: request.method, url: request.url },
      'Unhandled error',
    );
    return reply
      .status(500)
      .header('Content-Type', 'application/problem+json')
      .send(internalError.toProblemDetail());
  });

  // ── Routes ─────────────────────────────────────────────────────────────────
  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(projectRoutes);
  await app.register(specRoutes);
  await app.register(taskRoutes);
  await app.register(incidentRoutes);
  await app.register(agentRoutes);
  await app.register(activityRoutes);
  await app.register(webhookRoutes);
  await app.register(adminRoutes);

  return app;
}
