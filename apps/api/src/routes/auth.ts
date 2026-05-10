import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { users, organizations } from '../db/schema.js';
import { config } from '../config.js';
import { UnauthorizedError, ValidationError, InternalError } from '../types/errors.js';
import type { AuthTokens, JwtPayload, UserRole } from '../types/api.js';

// ── Schemas ───────────────────────────────────────────────────────────────────

const ssoInitiateSchema = z.object({
  organizationId: z.string().min(1, 'organizationId is required'),
  redirectUri: z.string().url('redirectUri must be a valid URL').optional(),
});

const callbackSchema = z.object({
  code: z.string().min(1, 'Authorization code is required'),
  state: z.string().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken is required'),
});

type SsoInitiateBody = z.infer<typeof ssoInitiateSchema>;
type CallbackQuery = z.infer<typeof callbackSchema>;
type RefreshBody = z.infer<typeof refreshSchema>;

// ── Token helpers ─────────────────────────────────────────────────────────────

function buildJwtPayload(userId: string, orgId: string, email: string, role: UserRole): Omit<JwtPayload, 'iat' | 'exp'> {
  return { sub: userId, org: orgId, email, role };
}

export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /auth/sso
   * Initiates WorkOS SSO — returns the authorization URL for the IdP redirect.
   */
  fastify.post<{ Body: SsoInitiateBody }>(
    '/auth/sso',
    {
      schema: {
        description: 'Initiate SSO authentication via WorkOS',
        tags: ['Auth'],
        body: {
          type: 'object',
          required: ['organizationId'],
          properties: {
            organizationId: { type: 'string' },
            redirectUri: { type: 'string', format: 'uri' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              authorizationUrl: { type: 'string', format: 'uri' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: SsoInitiateBody }>, reply: FastifyReply) => {
      const parseResult = ssoInitiateSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError(
          'Invalid SSO initiation request',
          { issues: parseResult.error.issues },
          request.url,
        );
      }

      const { organizationId, redirectUri } = parseResult.data;

      const authorizationUrl = fastify.workos.sso.getAuthorizationUrl({
        clientId: config.WORKOS_CLIENT_ID,
        redirectUri: redirectUri ?? config.WORKOS_REDIRECT_URI,
        organizationId,
      });

      return reply.status(200).send({ authorizationUrl });
    },
  );

  /**
   * GET /auth/callback
   * WorkOS OAuth callback. Exchanges code for profile, upserts user, returns JWT tokens.
   */
  fastify.get<{ Querystring: CallbackQuery }>(
    '/auth/callback',
    {
      schema: {
        description: 'WorkOS OAuth callback — exchanges authorization code for tokens',
        tags: ['Auth'],
        querystring: {
          type: 'object',
          required: ['code'],
          properties: {
            code: { type: 'string' },
            state: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              refreshToken: { type: 'string' },
              expiresIn: { type: 'number' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Querystring: CallbackQuery }>, reply: FastifyReply) => {
      const parseResult = callbackSchema.safeParse(request.query);
      if (!parseResult.success) {
        throw new ValidationError('Missing or invalid callback parameters', {}, request.url);
      }

      const { code } = parseResult.data;

      // Exchange code with WorkOS
      let profile: Awaited<ReturnType<typeof fastify.workos.sso.getProfileAndToken>>;
      try {
        profile = await fastify.workos.sso.getProfileAndToken({
          clientId: config.WORKOS_CLIENT_ID,
          code,
        });
      } catch (err) {
        throw new UnauthorizedError(
          `WorkOS code exchange failed: ${err instanceof Error ? err.message : String(err)}`,
          request.url,
        );
      }

      const { profile: userProfile } = profile;

      // Resolve organization by WorkOS org ID
      const [org] = await fastify.db
        .select()
        .from(organizations)
        .where(eq(organizations.workosOrgId, userProfile.organizationId ?? ''))
        .limit(1);

      if (org === undefined) {
        throw new UnauthorizedError(
          'Organization not provisioned. Please contact your administrator.',
          request.url,
        );
      }

      // Upsert user
      const [user] = await fastify.db
        .insert(users)
        .values({
          orgId: org.id,
          email: userProfile.email,
          role: 'engineer',
          workosUserId: userProfile.id,
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [users.email, users.orgId],
          set: {
            workosUserId: userProfile.id,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          },
        })
        .returning();

      if (user === undefined) {
        throw new InternalError('Failed to upsert user record', request.url);
      }

      const payload = buildJwtPayload(user.id, org.id, user.email, user.role);
      const accessToken: string = fastify.jwt.sign(payload);
      const refreshToken: string = fastify.jwt.sign(
        { ...payload, type: 'refresh' },
        { expiresIn: config.JWT_REFRESH_EXPIRY },
      );

      const tokens: AuthTokens = {
        accessToken,
        refreshToken,
        expiresIn: 15 * 60, // 15 minutes in seconds
      };

      return reply.status(200).send(tokens);
    },
  );

  /**
   * POST /auth/refresh
   * Exchanges a valid refresh token for a new access token.
   */
  fastify.post<{ Body: RefreshBody }>(
    '/auth/refresh',
    {
      schema: {
        description: 'Refresh an expired access token',
        tags: ['Auth'],
        body: {
          type: 'object',
          required: ['refreshToken'],
          properties: {
            refreshToken: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              expiresIn: { type: 'number' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: RefreshBody }>, reply: FastifyReply) => {
      const parseResult = refreshSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new ValidationError('refreshToken is required', {}, request.url);
      }

      let decoded: JwtPayload & { type?: string };
      try {
        decoded = fastify.jwt.verify<JwtPayload & { type?: string }>(
          parseResult.data.refreshToken,
        );
      } catch {
        throw new UnauthorizedError('Invalid or expired refresh token.', request.url);
      }

      if (decoded.type !== 'refresh') {
        throw new UnauthorizedError('Provided token is not a refresh token.', request.url);
      }

      const payload = buildJwtPayload(decoded.sub, decoded.org, decoded.email, decoded.role);
      const accessToken: string = fastify.jwt.sign(payload);

      return reply.status(200).send({ accessToken, expiresIn: 15 * 60 });
    },
  );
}
