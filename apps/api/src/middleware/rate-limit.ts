import { FastifyRequest, FastifyReply } from 'fastify';
import { RateLimitError } from '../types/errors.js';
import { config } from '../config.js';
import type { Redis } from 'ioredis';

/**
 * Per-organization sliding window rate limiter backed by Redis.
 *
 * Uses a sorted set where each member is a unique request ID (UUID) and the
 * score is the Unix timestamp in milliseconds. Expired entries are removed
 * on each check.
 */
export class OrgRateLimiter {
  private readonly redis: Redis;
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(redis: Redis, windowMs: number = config.RATE_LIMIT_WINDOW_MS, maxRequests: number = config.RATE_LIMIT_MAX) {
    this.redis = redis;
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  async check(orgId: string, requestId: string): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
    const key = `rate_limit:org:${orgId}`;
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const resetAt = now + this.windowMs;

    const pipeline = this.redis.pipeline();
    // Remove expired entries
    pipeline.zremrangebyscore(key, '-inf', windowStart);
    // Add this request
    pipeline.zadd(key, now, `${requestId}:${now}`);
    // Count total in window
    pipeline.zcard(key);
    // Set TTL so Redis auto-cleans idle keys
    pipeline.pexpire(key, this.windowMs * 2);

    const results = await pipeline.exec();
    if (results === null) {
      // Redis pipeline failed; fail open to avoid blocking all traffic
      return { allowed: true, remaining: this.maxRequests, resetAt };
    }

    const countResult = results[2];
    const count = (countResult !== null && countResult[1] !== null) ? Number(countResult[1]) : 0;

    const allowed = count <= this.maxRequests;
    const remaining = Math.max(0, this.maxRequests - count);

    return { allowed, remaining, resetAt };
  }
}

/**
 * Fastify preHandler that enforces per-org rate limiting.
 * Must run after `fastify.authenticate` so request.user is populated.
 *
 * Usage:
 *   preHandler: [fastify.authenticate, orgRateLimitHandler(limiter)]
 */
export function orgRateLimitHandler(limiter: OrgRateLimiter) {
  return async function rateLimitGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { orgId } = request.user;
    const requestId = request.id;

    const result = await limiter.check(orgId, requestId);

    reply.header('X-RateLimit-Limit', config.RATE_LIMIT_MAX);
    reply.header('X-RateLimit-Remaining', result.remaining);
    reply.header('X-RateLimit-Reset', Math.ceil(result.resetAt / 1000));

    if (!result.allowed) {
      const err = new RateLimitError(
        `Rate limit of ${config.RATE_LIMIT_MAX} requests per ${config.RATE_LIMIT_WINDOW_MS / 1000}s exceeded for your organization.`,
        request.url,
      );
      return reply.status(429).send(err.toProblemDetail());
    }
  };
}
