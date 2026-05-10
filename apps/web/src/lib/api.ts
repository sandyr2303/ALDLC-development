import type {
  Project,
  RequirementSpec,
  BuildTask,
  Incident,
  ActivityEntry,
  ApprovalRequest,
  DashboardStats,
  PaginatedResponse,
  KnowledgeFile,
  ProjectRule,
  DataSource,
  IncidentEvent,
  CostBreakdown,
  Organization,
} from '@/types/api'

const BASE_URL = '/api/v1'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${BASE_URL}${path}`
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!res.ok) {
    let errorBody: { code?: string; message?: string; details?: Record<string, unknown> } = {}
    try {
      errorBody = await res.json()
    } catch {
      // ignore parse error
    }
    throw new ApiError(
      res.status,
      errorBody.code ?? 'UNKNOWN_ERROR',
      errorBody.message ?? `HTTP ${res.status}`,
      errorBody.details,
    )
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

function get<T>(path: string, params?: Record<string, string | number | boolean | undefined>) {
  const searchParams = new URLSearchParams()
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) searchParams.set(k, String(v))
    }
  }
  const query = searchParams.toString()
  return request<T>(`${path}${query ? `?${query}` : ''}`)
}

function post<T>(path: string, body?: unknown) {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) })
}

function put<T>(path: string, body?: unknown) {
  return request<T>(path, { method: 'PUT', body: JSON.stringify(body) })
}

function patch<T>(path: string, body?: unknown) {
  return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
}

function del<T>(path: string) {
  return request<T>(path, { method: 'DELETE' })
}

// Dashboard
export const dashboardApi = {
  getStats: () => get<DashboardStats>('/dashboard/stats'),
}

// Organization
export const orgApi = {
  getCurrent: () => get<Organization>('/org'),
}

// Projects
export const projectsApi = {
  list: (params?: { page?: number; pageSize?: number; status?: string }) =>
    get<PaginatedResponse<Project>>('/projects', params),
  get: (id: string) => get<Project>(`/projects/${id}`),
  create: (data: Partial<Project>) => post<Project>('/projects', data),
  update: (id: string, data: Partial<Project>) => patch<Project>(`/projects/${id}`, data),
  delete: (id: string) => del<void>(`/projects/${id}`),
  getKnowledge: (id: string, params?: { page?: number; pageSize?: number }) =>
    get<PaginatedResponse<KnowledgeFile>>(`/projects/${id}/knowledge`, params),
  getRules: (id: string) => get<ProjectRule[]>(`/projects/${id}/rules`),
  updateRule: (projectId: string, ruleId: string, data: Partial<ProjectRule>) =>
    patch<ProjectRule>(`/projects/${projectId}/rules/${ruleId}`, data),
  triggerIndex: (id: string) => post<void>(`/projects/${id}/index`),
}

// Requirements
export const requirementsApi = {
  list: (params?: { projectId?: string; status?: string; page?: number; pageSize?: number }) =>
    get<PaginatedResponse<RequirementSpec>>('/specs', params),
  get: (id: string) => get<RequirementSpec>(`/specs/${id}`),
  create: (data: Partial<RequirementSpec>) => post<RequirementSpec>('/specs', data),
  update: (id: string, data: Partial<RequirementSpec>) => patch<RequirementSpec>(`/specs/${id}`, data),
  approve: (id: string) => post<RequirementSpec>(`/specs/${id}/approve`),
  reject: (id: string, reason: string) => post<RequirementSpec>(`/specs/${id}/reject`, { reason }),
  getSources: (projectId: string) => get<DataSource[]>(`/projects/${projectId}/sources`),
  connectSource: (projectId: string, data: Partial<DataSource>) =>
    post<DataSource>(`/projects/${projectId}/sources`, data),
  disconnectSource: (projectId: string, sourceId: string) =>
    del<void>(`/projects/${projectId}/sources/${sourceId}`),
  syncSource: (projectId: string, sourceId: string) =>
    post<void>(`/projects/${projectId}/sources/${sourceId}/sync`),
}

// Build
export const buildApi = {
  listTasks: (params?: { projectId?: string; status?: string; page?: number; pageSize?: number }) =>
    get<PaginatedResponse<BuildTask>>('/tasks', params),
  getTask: (id: string) => get<BuildTask>(`/tasks/${id}`),
  createTask: (data: Partial<BuildTask>) => post<BuildTask>('/tasks', data),
  retryTask: (id: string) => post<BuildTask>(`/tasks/${id}/retry`),
  cancelTask: (id: string) => post<void>(`/tasks/${id}/cancel`),
}

// Monitoring
export const monitoringApi = {
  listIncidents: (params?: { projectId?: string; status?: string; severity?: string; page?: number; pageSize?: number }) =>
    get<PaginatedResponse<Incident>>('/incidents', params),
  getIncident: (id: string) => get<Incident>(`/incidents/${id}`),
  getIncidentEvents: (id: string) => get<IncidentEvent[]>(`/incidents/${id}/events`),
  acknowledgeIncident: (id: string) => post<Incident>(`/incidents/${id}/acknowledge`),
  resolveIncident: (id: string) => post<Incident>(`/incidents/${id}/resolve`),
}

// Activity
export const activityApi = {
  list: (params?: {
    projectId?: string
    agentRole?: string
    model?: string
    status?: string
    dateFrom?: string
    dateTo?: string
    page?: number
    pageSize?: number
  }) => get<PaginatedResponse<ActivityEntry>>('/activity', params),
}

// Approvals
export const approvalsApi = {
  list: (params?: { projectId?: string; status?: string; page?: number; pageSize?: number }) =>
    get<PaginatedResponse<ApprovalRequest>>('/approvals', params),
  get: (id: string) => get<ApprovalRequest>(`/approvals/${id}`),
  approve: (id: string) => post<ApprovalRequest>(`/approvals/${id}/approve`),
  redirect: (id: string, instructions: string) =>
    post<ApprovalRequest>(`/approvals/${id}/redirect`, { instructions }),
}

// Admin
export const adminApi = {
  getCostBreakdown: (params?: { dateFrom?: string; dateTo?: string; groupBy?: string }) =>
    get<CostBreakdown[]>('/admin/costs', params),
  getUsage: () => get<{ seats: number; creditsUsed: number; creditsTotal: number }>('/admin/usage'),
}

export { get, post, put, patch, del }
