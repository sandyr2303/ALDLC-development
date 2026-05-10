import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import { WorkOS } from 'workos-node';
import { config } from '../config.js';
import { UnauthorizedError } from '../types/errors.js';
import type { JwtPayload, RequestUser } from '../types/api.js';

declare module 'fastify' {
  interface FastifyInstance {
    workos: WorkOS;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user: RequestUser;
  }
}

async function authPlugin(fastify: FastifyInstance): Promise<void> {
  // Register JWT plugin
  await fastify.register(fastifyJwt, {
    secret: config.JWT_SECRET,
    sign: {
      expiresIn: config.JWT_EXPIRY,
    },
    verify: {
      maxAge: config.JWT_EXPIRY,
    },
  });

  // Initialize WorkOS client
  const workos = new WorkOS(config.WORKOS_API_KEY, {
    clientId: config.WORKOS_CLIENT_ID,
  });

  fastify.decorate('workos', workos);

  // Authentication decorator — verifies JWT and populates request.user
  async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      await request.jwtVerify();
      const payload = request.user as unknown as JwtPayload;
      // Re-map to our typed RequestUser
      (request as FastifyRequest & { user: RequestUser }).user = {
        id: payload.sub,
        orgId: payload.org,
        email: payload.email,
        role: payload.role,
      };
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('expired')
          ? 'Access token has expired.'
          : 'Invalid or missing authentication token.';
      const problem = new UnauthorizedError(message, request.url);
      return reply.status(401).send(problem.toProblemDetail());
    }
  }

  fastify.decorate('authenticate', authenticate);

  fastify.log.info('Auth plugin registered (WorkOS + JWT)');
}

export default fp(authPlugin, {
  name: 'auth',
  dependencies: ['vault'],
});
