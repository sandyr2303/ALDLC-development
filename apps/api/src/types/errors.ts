/**
 * RFC 7807 Problem Detail types and error classes.
 * https://www.rfc-editor.org/rfc/rfc7807
 */

export interface ProblemDetail {
  /** A URI reference that identifies the problem type. */
  type: string;
  /** A short, human-readable summary of the problem type. */
  title: string;
  /** The HTTP status code. */
  status: number;
  /** A human-readable explanation specific to this occurrence. */
  detail: string;
  /** A URI reference that identifies the specific occurrence. */
  instance?: string;
  /** Additional problem-specific members. */
  extensions?: Record<string, unknown>;
}

const BASE_URI = 'https://problems.aldlc.io';

export class ApiError extends Error {
  public readonly type: string;
  public readonly title: string;
  public readonly status: number;
  public readonly detail: string;
  public readonly instance?: string;
  public readonly extensions?: Record<string, unknown>;

  constructor(problem: ProblemDetail) {
    super(problem.detail);
    this.name = 'ApiError';
    this.type = problem.type;
    this.title = problem.title;
    this.status = problem.status;
    this.detail = problem.detail;
    this.instance = problem.instance;
    this.extensions = problem.extensions;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toProblemDetail(): ProblemDetail {
    const detail: ProblemDetail = {
      type: this.type,
      title: this.title,
      status: this.status,
      detail: this.detail,
    };
    if (this.instance !== undefined) detail.instance = this.instance;
    if (this.extensions !== undefined) detail.extensions = this.extensions;
    return detail;
  }
}

export class NotFoundError extends ApiError {
  constructor(resource: string, id: string, instance?: string) {
    super({
      type: `${BASE_URI}/not-found`,
      title: 'Resource Not Found',
      status: 404,
      detail: `${resource} with id '${id}' was not found.`,
      instance,
    });
    this.name = 'NotFoundError';
  }
}

export class UnauthorizedError extends ApiError {
  constructor(detail = 'Authentication is required to access this resource.', instance?: string) {
    super({
      type: `${BASE_URI}/unauthorized`,
      title: 'Unauthorized',
      status: 401,
      detail,
      instance,
    });
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends ApiError {
  constructor(detail = 'You do not have permission to perform this action.', instance?: string) {
    super({
      type: `${BASE_URI}/forbidden`,
      title: 'Forbidden',
      status: 403,
      detail,
      instance,
    });
    this.name = 'ForbiddenError';
  }
}

export class ValidationError extends ApiError {
  constructor(detail: string, extensions?: Record<string, unknown>, instance?: string) {
    super({
      type: `${BASE_URI}/validation-error`,
      title: 'Validation Error',
      status: 422,
      detail,
      instance,
      extensions,
    });
    this.name = 'ValidationError';
  }
}

export class ConflictError extends ApiError {
  constructor(detail: string, instance?: string) {
    super({
      type: `${BASE_URI}/conflict`,
      title: 'Conflict',
      status: 409,
      detail,
      instance,
    });
    this.name = 'ConflictError';
  }
}

export class RateLimitError extends ApiError {
  constructor(detail = 'Rate limit exceeded. Please retry after the window resets.', instance?: string) {
    super({
      type: `${BASE_URI}/rate-limit-exceeded`,
      title: 'Too Many Requests',
      status: 429,
      detail,
      instance,
    });
    this.name = 'RateLimitError';
  }
}

export class InternalError extends ApiError {
  constructor(detail = 'An unexpected error occurred. Please try again later.', instance?: string) {
    super({
      type: `${BASE_URI}/internal-error`,
      title: 'Internal Server Error',
      status: 500,
      detail,
      instance,
    });
    this.name = 'InternalError';
  }
}

export class AgentDispatchError extends ApiError {
  constructor(
    detail: string,
    extensions?: {
      task_id?: string;
      agent_id?: string;
      model_used?: string;
      tokens_used?: number;
      error_type?: AgentErrorType;
    },
    instance?: string,
  ) {
    super({
      type: `${BASE_URI}/agent-dispatch-error`,
      title: 'Agent Dispatch Error',
      status: 502,
      detail,
      instance,
      extensions: extensions as Record<string, unknown>,
    });
    this.name = 'AgentDispatchError';
  }
}

export class VaultError extends ApiError {
  constructor(detail: string, instance?: string) {
    super({
      type: `${BASE_URI}/vault-error`,
      title: 'Secrets Retrieval Error',
      status: 503,
      detail,
      instance,
    });
    this.name = 'VaultError';
  }
}

export type AgentErrorType =
  | 'TIMEOUT'
  | 'RATE_LIMIT'
  | 'INVALID_OUTPUT'
  | 'DEPENDENCY_FAILURE'
  | 'CONTEXT_EXCEEDED'
  | 'AUTHENTICATION_FAILURE'
  | 'UNKNOWN';
