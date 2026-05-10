// Team & permissions mock data — swap these for real API responses when integrating

export interface Role {
  id: 'owner' | 'admin' | 'engineer' | 'viewer'
  label: string
  level: number
  color: string
  description: string
}

export interface Member {
  id: string; name: string; email: string
  role: 'owner' | 'admin' | 'engineer' | 'viewer'
  avatarBg: string; joinedAt: string; lastActive: string
}

export interface PendingInvite {
  id: string; email: string
  role: 'admin' | 'engineer' | 'viewer'
  sentAt: string; expiresAt: string
}

export const ROLES: Role[] = [
  { id: 'owner',    label: 'Owner',    level: 40, color: '#b84a3a', description: 'Full access, billing, can delete org' },
  { id: 'admin',    label: 'Admin',    level: 30, color: '#7c5cbf', description: 'Full access except billing and org deletion' },
  { id: 'engineer', label: 'Engineer', level: 20, color: '#2563eb', description: 'Read/write projects, specs, and builds' },
  { id: 'viewer',   label: 'Viewer',   level: 10, color: '#64748b', description: 'Read-only access across all areas' },
]

export const INITIAL_MEMBERS: Member[] = [
  { id: 'u1', name: 'Sarah Chen',    email: 'sarah@acmecorp.com',  role: 'owner',    avatarBg: '#7c5cbf', joinedAt: '2024-01-15', lastActive: 'Just now' },
  { id: 'u2', name: 'Alex Park',     email: 'alex@acmecorp.com',   role: 'admin',    avatarBg: '#2563eb', joinedAt: '2024-01-20', lastActive: '5m ago' },
  { id: 'u3', name: 'Jordan Lee',    email: 'jordan@acmecorp.com', role: 'engineer', avatarBg: '#059669', joinedAt: '2024-02-14', lastActive: '1h ago' },
  { id: 'u4', name: 'Morgan Wu',     email: 'morgan@acmecorp.com', role: 'engineer', avatarBg: '#d97706', joinedAt: '2024-03-01', lastActive: '3h ago' },
  { id: 'u5', name: 'Casey Rivera',  email: 'casey@acmecorp.com',  role: 'viewer',   avatarBg: '#dc2626', joinedAt: '2024-04-10', lastActive: '2d ago' },
  { id: 'u6', name: 'Devon Kim',     email: 'devon@acmecorp.com',  role: 'engineer', avatarBg: '#0891b2', joinedAt: '2024-04-22', lastActive: '5d ago' },
  { id: 'u7', name: 'Quinn Okafor',  email: 'quinn@acmecorp.com',  role: 'engineer', avatarBg: '#be185d', joinedAt: '2024-05-01', lastActive: '1w ago' },
]

export const INITIAL_INVITES: PendingInvite[] = [
  { id: 'i1', email: 'taylor@acmecorp.com', role: 'engineer', sentAt: '2026-05-08', expiresAt: '2026-05-15' },
  { id: 'i2', email: 'riley@acmecorp.com',  role: 'viewer',   sentAt: '2026-05-06', expiresAt: '2026-05-13' },
]
