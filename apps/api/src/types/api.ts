/**
 * Shared API types used across routes and services.
 */

// ── Pagination ────────────────────────────────────────────────────────────────

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;        // user ID
  org: string;        // organization ID
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export type UserRole = 'owner' | 'admin' | 'engineer' | 'viewer';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ── Organizations ─────────────────────────────────────────────────────────────

export type OrgPlan = 'starter' | 'growth' | 'enterprise';

export interface OrganizationResponse {
  id: string;
  name: string;
  plan: OrgPlan;
  creditsRemaining: number;
  createdAt: string;
}

// ── Projects ──────────────────────────────────────────────────────────────────

export type ProjectStatus = 'active' | 'archived' | 'indexing' | 'error';

export interface ProjectResponse {
  id: string;
  orgId: string;
  name: string;
  repoUrl: string;
  status: ProjectStatus;
  indexedAt: string | null;
  createdAt: string;
}

export interface ProjectKnowledgeResponse {
  projectId: string;
  platformMd: string | null;
  indexedAt: string | null;
  specCount: number;
  taskCount: number;
}

// ── Specs ─────────────────────────────────────────────────────────────────────

export type SpecStatus = 'draft' | 'approved' | 'rejected';

export interface SpecResponse {
  id: string;
  projectId: string;
  title: string;
  content: string;
  status: SpecStatus;
  provenance: string | null;
  createdAt: string;
}

// ── Agent Tasks ───────────────────────────────────────────────────────────────

export type TaskType = 'requirements' | 'build' | 'monitoring';
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface AgentTaskResponse {
  id: string;
  projectId: string;
  type: TaskType;
  status: TaskStatus;
  modelUsed: string | null;
  tokensUsed: number | null;
  costUsd: number | null;
  startedAt: string | null;
  completedAt: string | null;
  errorType: string | null;
  createdAt: string;
}

// ── Incidents ─────────────────────────────────────────────────────────────────

export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'ignored';
export type IncidentSource = 'cloudwatch' | 'datadog' | 'sentry' | 'pagerduty' | 'manual';

export interface IncidentResponse {
  id: string;
  projectId: string;
  source: IncidentSource;
  alertData: Record<string, unknown>;
  rootCause: string | null;
  fixPrUrl: string | null;
  status: IncidentStatus;
  createdAt: string;
}

// ── Activity Log ──────────────────────────────────────────────────────────────

export interface ActivityLogEntry {
  id: string;
  orgId: string;
  projectId: string | null;
  taskId: string | null;
  agentId: string | null;
  modelUsed: string | null;
  tokensUsed: number | null;
  costUsd: number | null;
  action: string;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

// ── Pull Requests ─────────────────────────────────────────────────────────────

export type PrStatus = 'open' | 'approved' | 'merged' | 'closed';

export interface PullRequestResponse {
  id: string;
  projectId: string;
  taskId: string | null;
  prUrl: string;
  status: PrStatus;
  securityPassed: boolean | null;
  createdAt: string;
}

// ── Agent Dispatch ────────────────────────────────────────────────────────────

export interface AgentDispatchRequest {
  projectId: string;
  type: TaskType;
  payload: Record<string, unknown>;
}

export interface AgentDispatchResponse {
  taskId: string;
  status: TaskStatus;
  estimatedDurationMs?: number;
}

// ── Webhooks ──────────────────────────────────────────────────────────────────

export type WebhookSource = 'cloudwatch' | 'datadog' | 'sentry' | 'pagerduty';

export interface WebhookIngestResponse {
  received: true;
  incidentId: string;
  taskId: string | null;
}

// ── Admin / Cost ──────────────────────────────────────────────────────────────

export interface CostSummary {
  orgId: string;
  period: string;
  totalCostUsd: number;
  totalTokensUsed: number;
  taskCount: number;
  breakdown: CostBreakdownItem[];
}

export interface CostBreakdownItem {
  modelUsed: string;
  tokensUsed: number;
  costUsd: number;
  taskCount: number;
}

export interface UsageSummary {
  orgId: string;
  period: string;
  tasksCompleted: number;
  tasksFailed: number;
  incidentsResolved: number;
  specsGenerated: number;
  prsCreated: number;
  creditsUsed: number;
  creditsRemaining: number;
}

// ── Authenticated Request Decoration ─────────────────────────────────────────

export interface RequestUser {
  id: string;
  orgId: string;
  email: string;
  role: UserRole;
}
