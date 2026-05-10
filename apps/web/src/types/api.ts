export type ProjectStatus = 'active' | 'paused' | 'archived' | 'initializing'
export type TaskStatus = 'pending' | 'running' | 'done' | 'failed' | 'waiting_approval'
export type IncidentSeverity = 'P0' | 'P1' | 'P2' | 'P3'
export type IncidentStatus = 'open' | 'investigating' | 'fixing' | 'resolved'
export type SpecStatus = 'draft' | 'pending_review' | 'approved' | 'rejected'
export type AgentRole = 'requirements' | 'architect' | 'coder' | 'tester' | 'security' | 'reviewer' | 'monitor'

export interface Organization {
  id: string
  name: string
  slug: string
  plan: 'starter' | 'pro' | 'enterprise'
  creditBalance: number
  seatCount: number
}

export interface User {
  id: string
  email: string
  name: string
  avatarUrl?: string
  role: 'admin' | 'engineer' | 'viewer'
  orgId: string
}

export interface Project {
  id: string
  name: string
  slug: string
  description: string
  repoUrl: string
  repoProvider: 'github' | 'gitlab' | 'bitbucket'
  status: ProjectStatus
  language: string
  framework?: string
  filesIndexed: number
  totalFiles: number
  lastIndexedAt: string
  activeAgents: number
  pendingApprovals: number
  openPRs: number
  createdAt: string
  updatedAt: string
}

export interface KnowledgeFile {
  id: string
  projectId: string
  path: string
  language: string
  sizeBytes: number
  tokens: number
  indexed: boolean
  indexedAt?: string
}

export interface ProjectRule {
  id: string
  projectId: string
  title: string
  description: string
  category: 'coding_style' | 'security' | 'testing' | 'architecture' | 'custom'
  enabled: boolean
  source: 'auto_detected' | 'manual'
  createdAt: string
}

export interface RequirementSpec {
  id: string
  projectId: string
  title: string
  content: string
  status: SpecStatus
  source: 'jira' | 'slack' | 'notion' | 'github_issue' | 'manual'
  sourceRef?: string
  priority: 'critical' | 'high' | 'medium' | 'low'
  assignedAgent?: string
  approvedBy?: string
  approvedAt?: string
  rejectedReason?: string
  createdAt: string
  updatedAt: string
}

export interface DataSource {
  id: string
  projectId: string
  type: 'jira' | 'slack' | 'notion' | 'github'
  status: 'connected' | 'disconnected' | 'error' | 'syncing'
  lastSyncAt?: string
  itemsImported: number
  errorMessage?: string
}

export interface BuildTask {
  id: string
  projectId: string
  specId: string
  title: string
  status: TaskStatus
  currentStep: 'spec' | 'architecture' | 'coding' | 'testing' | 'security' | 'pr_creation' | 'review'
  steps: BuildTaskStep[]
  prUrl?: string
  prNumber?: number
  agentId: string
  costUsd: number
  tokensUsed: number
  estimatedCompletionAt?: string
  startedAt?: string
  completedAt?: string
  createdAt: string
}

export interface BuildTaskStep {
  name: string
  status: TaskStatus
  startedAt?: string
  completedAt?: string
  costUsd: number
  tokensUsed: number
  output?: string
  errorMessage?: string
}

export interface Incident {
  id: string
  projectId: string
  title: string
  description: string
  severity: IncidentSeverity
  status: IncidentStatus
  detectedAt: string
  service: string
  errorMessage: string
  stackTrace?: string
  rootCause?: string
  fixDescription?: string
  fixPrUrl?: string
  fixPrNumber?: number
  resolvedAt?: string
  agentId?: string
  costUsd: number
}

export interface IncidentEvent {
  id: string
  incidentId: string
  type: 'detected' | 'investigating' | 'root_cause_found' | 'fix_generated' | 'fix_approved' | 'pr_created' | 'deployed' | 'resolved'
  description: string
  timestamp: string
  agentId?: string
  metadata?: Record<string, unknown>
}

export interface ActivityEntry {
  id: string
  projectId?: string
  agentId: string
  agentRole: AgentRole
  action: string
  description: string
  model: string
  tokensUsed: number
  costUsd: number
  status: 'success' | 'error' | 'running'
  relatedEntityType?: 'task' | 'spec' | 'incident' | 'pr'
  relatedEntityId?: string
  timestamp: string
}

export interface ApprovalRequest {
  id: string
  projectId: string
  agentId: string
  agentRole: AgentRole
  title: string
  findings: string
  recommendation: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  confidenceScore: number
  risks: string[]
  relatedEntityType: 'task' | 'incident' | 'spec'
  relatedEntityId: string
  status: 'pending' | 'approved' | 'redirected'
  approvedBy?: string
  redirectInstructions?: string
  createdAt: string
}

export interface CostBreakdown {
  projectId: string
  projectName: string
  totalCostUsd: number
  byModel: Record<string, number>
  byTaskType: Record<string, number>
  byDay: Array<{ date: string; costUsd: number }>
}

export interface DashboardStats {
  activeAgents: number
  pendingApprovals: number
  prsThisWeek: number
  prsMerged: number
  prsOpen: number
  costToday: number
  costThisMonth: number
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface ApiError {
  code: string
  message: string
  details?: Record<string, unknown>
}
