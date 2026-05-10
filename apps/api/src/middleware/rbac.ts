import { FastifyRequest, FastifyReply } from 'fastify';
import { ForbiddenError } from '../types/errors.js';
import type { UserRole } from '../types/api.js';

/**
 * Role hierarchy: owner > admin > engineer > viewer
 * A role satisfies a required role if it is >= that role in the hierarchy.
 */
const ROLE_WEIGHT: Record<UserRole, number> = {
  owner: 40,
  admin: 30,
  engineer: 20,
  viewer: 10,
};

/**
 * Returns true if the given role meets or exceeds the required role.
 */
export function hasRole(userRole: UserRole, required: UserRole): boolean {
  return (ROLE_WEIGHT[userRole] ?? 0) >= (ROLE_WEIGHT[required] ?? Infinity);
}

/**
 * Fastify preHandler factory — requires the authenticated user to have at least `minRole`.
 *
 * Usage:
 *   fastify.get('/admin', { preHandler: [fastify.authenticate, requireRole('admin')] }, handler)
 */
export function requireRole(minRole: UserRole) {
  return async function roleGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { role } = request.user;
    if (!hasRole(role, minRole)) {
      const err = new ForbiddenError(
        `This action requires the '${minRole}' role or higher. Your role is '${role}'.`,
        request.url,
      );
      return reply.status(403).send(err.toProblemDetail());
    }
  };
}

/**
 * Verifies that the requesting user belongs to the org referenced in the route params.
 * Prevents cross-tenant data access.
 *
 * Usage:
 *   fastify.get('/:orgId/something', { preHandler: [fastify.authenticate, requireSameOrg()] }, handler)
 */
export function requireSameOrg() {
  return async function orgGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const params = request.params as Record<string, string | undefined>;
    const routeOrgId = params['orgId'];

    if (routeOrgId !== undefined && routeOrgId !== request.user.orgId) {
      const err = new ForbiddenError('You do not have access to this organization.', request.url);
      return reply.status(403).send(err.toProblemDetail());
    }
  };
}
