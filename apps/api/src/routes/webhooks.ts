import { FastifyInstance, FastifyRequest } from 'fastify';
import { createHmac, timingSafeEqual } from 'crypto';
import { z } from 'zod';
import { eq, and } from 'drizzle-orm';
import { incidents, projects } from '../db/schema.js';
import { AgentDispatcher } from '../services/agent-dispatcher.js';
import { ActivityLogger } from '../services/activity-logger.js';
import { CreditTracker } from '../services/credit-tracker.js';
import { config } from '../config.js';
import { ValidationError, UnauthorizedError } from '../types/errors.js';
import type { WebhookIngestResponse, WebhookSource } from '../types/api.js';

// ── HMAC signature verification ───────────────────────────────────────────────

function verifyHmacSignature(
  secret: string,
  payload: Buffer,
  receivedSignature: string,
  algorithm: 'sha256' | 'sha1' = 'sha256',
): boolean {
  const expected = createHmac(algorithm, secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  try {
    const receivedBuf = Buffer.from(receivedSignature.replace(/^sha\d+=/, ''), 'hex');
    if (expectedBuf.length !== receivedBuf.length) return false;
    return timingSafeEqual(expectedBuf, receivedBuf);
  } catch {
    return false;
  }
}

// ── Alert normalisation ───────────────────────────────────────────────────────

interface NormalisedAlert {
  source: WebhookSource;
  projectId: string | null;
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  raw: Record<string, unknown>;
}

function normaliseCloudWatch(body: Record<string, unknown>): Omit<NormalisedAlert, 'source' | 'projectId'> {
  return {
    severity: 'high',
    title: String(body['AlarmName'] ?? 'CloudWatch Alarm'),
    raw: body,
  };
}

function normaliseDatadog(body: Record<string, unknown>): Omit<NormalisedAlert, 'source' | 'projectId'> {
  const priority = String(body['priority'] ?? 'normal');
  return {
    severity: priority === 'urgent' ? 'critical' : 'medium',
    title: String(body['title'] ?? 'Datadog Alert'),
    raw: body,
  };
}

function normaliseSentry(body: Record<string, unknown>): Omit<NormalisedAlert, 'source' | 'projectId'> {
  const level = String((body['data'] as Record<string, unknown> | undefined)?.['event']?.['level'] ?? 'error');
  return {
    severity: level === 'fatal' ? 'critical' : 'high',
    title: String(body['message'] ?? 'Sentry Event'),
    raw: body,
  };
}

function normalisePagerDuty(body: Record<string, unknown>): Omit<NormalisedAlert, 'source' | 'projectId'> {
  const messages = body['messages'] as Array<Record<string, unknown>> | undefined;
  const first = messages?.[0];
  const urgency = String(first?.['urgency'] ?? 'high');
  return {
    severity: urgency === 'high' ? 'critical' : 'medium',
    title: String(first?.['incident']?.['title'] ?? 'PagerDuty Incident'),
    raw: body,
  };
}

// ── Payload schemas ───────────────────────────────────────────────────────────

const webhookQuerySchema = z.object({
  projectId: z.string().uuid().optional(),
});

type WebhookQuery = z.infer<typeof webhookQuerySchema>;

export async function webhookRoutes(fastify: FastifyInstance): Promise<void> {
  const activityLogger = new ActivityLogger(fastify.db, fastify.log);
  const creditTracker = new CreditTracker(fastify.db);
  const dispatcher = new AgentDispatcher(fastify.db, activityLogger, creditTracker, fastify.log);

  async function handleIncoming(
    source: WebhookSource,
    body: Record<string, unknown>,
    projectId: string | null,
    orgIdHint: string | null,
  ): Promise<WebhookIngestResponse> {
    // Find a matching project — if projectId provided, use it; otherwise try first active project
    let resolvedProjectId = projectId;

    if (resolvedProjectId === null && orgIdHint !== null) {
      const [proj] = await fastify.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.orgId, orgIdHint), eq(projects.status, 'active')))
        .limit(1);
      resolvedProjectId = proj?.id ?? null;
    }

    if (resolvedProjectId === null) {
      fastify.log.warn({ source }, 'Webhook received but no project could be resolved — storing without project');
    }

    // Persist the incident
    const [incident] = await fastify.db
      .insert(incidents)
      .values({
        projectId: resolvedProjectId ?? '00000000-0000-0000-0000-000000000000',
        source,
        alertData: body,
        status: 'open',
      })
      .returning({ id: incidents.id });

    const incidentId = incident?.id ?? 'unknown';

    // Dispatch a monitoring agent task if we have a project
    let taskId: string | null = null;
    if (resolvedProjectId !== null && orgIdHint !== null) {
      try {
        const result = await dispatcher.dispatch(orgIdHint, {
          projectId: resolvedProjectId,
          type: 'monitoring',
          payload: { incidentId, source, alertData: body },
        });
        taskId = result.taskId;
      } catch (err) {
        fastify.log.error({ err, incidentId }, 'Failed to dispatch monitoring agent for webhook');
      }
    }

    fastify.log.info({ source, incidentId, taskId }, 'Webhook processed');
    return { received: true, incidentId, taskId };
  }

  // ── CloudWatch ──────────────────────────────────────────────────────────────

  fastify.post<{ Querystring: WebhookQuery; Reply: WebhookIngestResponse }>(
    '/webhooks/monitoring/cloudwatch',
    {
      schema: {
        description: 'Receive CloudWatch alerts',
        tags: ['Webhooks'],
        querystring: {
          type: 'object',
          properties: {
            projectId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: WebhookQuery }>, reply) => {
      const secret = config.CLOUDWATCH_WEBHOOK_SECRET;
      if (secret !== undefined) {
        const sig = request.headers['x-amz-sns-message-signature'] as string | undefined;
        if (sig === undefined || !verifyHmacSignature(secret, request.rawBody as Buffer, sig)) {
          throw new UnauthorizedError('Invalid CloudWatch webhook signature', request.url);
        }
      }

      const body = request.body as Record<string, unknown>;
      const normalised = normaliseCloudWatch(body);
      fastify.log.info({ title: normalised.title, severity: normalised.severity }, 'CloudWatch alert received');

      const queryResult = webhookQuerySchema.safeParse(request.query);
      const projectId = queryResult.success ? queryResult.data.projectId ?? null : null;

      const result = await handleIncoming('cloudwatch', body, projectId, null);
      return reply.status(200).send(result);
    },
  );

  // ── Datadog ─────────────────────────────────────────────────────────────────

  fastify.post<{ Querystring: WebhookQuery; Reply: WebhookIngestResponse }>(
    '/webhooks/monitoring/datadog',
    {
      schema: {
        description: 'Receive Datadog alerts',
        tags: ['Webhooks'],
      },
    },
    async (request: FastifyRequest<{ Querystring: WebhookQuery }>, reply) => {
      const secret = config.DATADOG_WEBHOOK_SECRET;
      if (secret !== undefined) {
        const sig = request.headers['x-dd-signature'] as string | undefined;
        if (sig === undefined || !verifyHmacSignature(secret, request.rawBody as Buffer, sig)) {
          throw new UnauthorizedError('Invalid Datadog webhook signature', request.url);
        }
      }

      const body = request.body as Record<string, unknown>;
      const normalised = normaliseDatadog(body);
      fastify.log.info({ title: normalised.title, severity: normalised.severity }, 'Datadog alert received');

      const queryResult = webhookQuerySchema.safeParse(request.query);
      const projectId = queryResult.success ? queryResult.data.projectId ?? null : null;

      const result = await handleIncoming('datadog', body, projectId, null);
      return reply.status(200).send(result);
    },
  );

  // ── Sentry ──────────────────────────────────────────────────────────────────

  fastify.post<{ Querystring: WebhookQuery; Reply: WebhookIngestResponse }>(
    '/webhooks/monitoring/sentry',
    {
      schema: {
        description: 'Receive Sentry alerts',
        tags: ['Webhooks'],
      },
    },
    async (request: FastifyRequest<{ Querystring: WebhookQuery }>, reply) => {
      const secret = config.SENTRY_WEBHOOK_SECRET;
      if (secret !== undefined) {
        const sig = request.headers['sentry-hook-signature'] as string | undefined;
        if (sig === undefined || !verifyHmacSignature(secret, request.rawBody as Buffer, sig, 'sha256')) {
          throw new UnauthorizedError('Invalid Sentry webhook signature', request.url);
        }
      }

      const body = request.body as Record<string, unknown>;
      const normalised = normaliseSentry(body);
      fastify.log.info({ title: normalised.title, severity: normalised.severity }, 'Sentry event received');

      const queryResult = webhookQuerySchema.safeParse(request.query);
      const projectId = queryResult.success ? queryResult.data.projectId ?? null : null;

      const result = await handleIncoming('sentry', body, projectId, null);
      return reply.status(200).send(result);
    },
  );

  // ── PagerDuty ───────────────────────────────────────────────────────────────

  fastify.post<{ Querystring: WebhookQuery; Reply: WebhookIngestResponse }>(
    '/webhooks/monitoring/pagerduty',
    {
      schema: {
        description: 'Receive PagerDuty incidents',
        tags: ['Webhooks'],
      },
    },
    async (request: FastifyRequest<{ Querystring: WebhookQuery }>, reply) => {
      const secret = config.PAGERDUTY_WEBHOOK_SECRET;
      if (secret !== undefined) {
        const sig = request.headers['x-pagerduty-signature'] as string | undefined;
        if (sig === undefined || !verifyHmacSignature(secret, request.rawBody as Buffer, sig)) {
          throw new UnauthorizedError('Invalid PagerDuty webhook signature', request.url);
        }
      }

      const body = request.body as Record<string, unknown>;
      const normalised = normalisePagerDuty(body);
      fastify.log.info({ title: normalised.title, severity: normalised.severity }, 'PagerDuty incident received');

      const queryResult = webhookQuerySchema.safeParse(request.query);
      const projectId = queryResult.success ? queryResult.data.projectId ?? null : null;

      const result = await handleIncoming('pagerduty', body, projectId, null);
      return reply.status(200).send(result);
    },
  );

  // ── Legacy unified endpoint ──────────────────────────────────────────────────

  const sourceSchema = z.enum(['cloudwatch', 'datadog', 'sentry', 'pagerduty']);

  fastify.post<{ Querystring: WebhookQuery & { source?: string }; Reply: WebhookIngestResponse }>(
    '/webhooks/monitoring',
    {
      schema: {
        description: 'Unified monitoring webhook endpoint',
        tags: ['Webhooks'],
        querystring: {
          type: 'object',
          properties: {
            projectId: { type: 'string', format: 'uuid' },
            source: { type: 'string', enum: ['cloudwatch', 'datadog', 'sentry', 'pagerduty'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: WebhookQuery & { source?: string } }>, reply) => {
      const sourceResult = sourceSchema.safeParse(request.query.source);
      if (!sourceResult.success) {
        throw new ValidationError(
          'source query parameter must be one of: cloudwatch, datadog, sentry, pagerduty',
          {},
          request.url,
        );
      }

      const body = request.body as Record<string, unknown>;
      const queryResult = webhookQuerySchema.safeParse(request.query);
      const projectId = queryResult.success ? queryResult.data.projectId ?? null : null;

      const result = await handleIncoming(sourceResult.data, body, projectId, null);
      return reply.status(200).send(result);
    },
  );
}
