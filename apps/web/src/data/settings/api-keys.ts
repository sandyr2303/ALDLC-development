// API key mock data — swap for real /api/keys endpoint responses

export interface ApiKey {
  id: string; name: string; prefix: string
  scopes: string[]
  createdAt: string; lastUsed: string | null; createdBy: string
  revoked?: boolean
}

export interface Scope {
  id: string; label: string; description: string; category: string
}

export const INITIAL_KEYS: ApiKey[] = [
  {
    id: 'k1', name: 'Production CI/CD', prefix: 'aldlc_prod_',
    scopes: ['read:specs', 'write:specs', 'read:tasks', 'write:tasks'],
    createdAt: '2024-01-20', lastUsed: '2m ago', createdBy: 'Sarah Chen',
  },
  {
    id: 'k2', name: 'Staging Monitor', prefix: 'aldlc_stg_',
    scopes: ['read:specs', 'read:incidents'],
    createdAt: '2024-02-14', lastUsed: '1h ago', createdBy: 'Alex Park',
  },
  {
    id: 'k3', name: 'Local Dev — Jordan', prefix: 'aldlc_dev_',
    scopes: ['read:specs', 'write:specs', 'read:tasks'],
    createdAt: '2024-03-01', lastUsed: '3d ago', createdBy: 'Jordan Lee',
  },
  {
    id: 'k4', name: 'Datadog Integration', prefix: 'aldlc_dd_',
    scopes: ['read:incidents'],
    createdAt: '2024-04-15', lastUsed: '12m ago', createdBy: 'Alex Park',
  },
  {
    id: 'k5', name: 'PagerDuty Webhook', prefix: 'aldlc_pd_',
    scopes: ['read:incidents', 'write:incidents'],
    createdAt: '2024-05-02', lastUsed: null, createdBy: 'Sarah Chen',
  },
]

export const AVAILABLE_SCOPES: Scope[] = [
  { id: 'read:specs',     label: 'Read Specs',      description: 'Read specifications and requirements',      category: 'Requirements' },
  { id: 'write:specs',    label: 'Write Specs',     description: 'Create and update specifications',          category: 'Requirements' },
  { id: 'read:tasks',     label: 'Read Tasks',      description: 'Read build tasks and agent run status',     category: 'Build' },
  { id: 'write:tasks',    label: 'Write Tasks',     description: 'Dispatch and manage agent tasks',           category: 'Build' },
  { id: 'read:incidents', label: 'Read Incidents',  description: 'Read monitoring incidents and alerts',      category: 'Monitoring' },
  { id: 'write:incidents',label: 'Write Incidents', description: 'Create, update, and resolve incidents',     category: 'Monitoring' },
  { id: 'read:activity',  label: 'Read Activity',   description: 'Read audit log and org activity feed',      category: 'Admin' },
  { id: 'admin',          label: 'Admin (full)',     description: 'Unrestricted access — use with caution',   category: 'Admin' },
]
