/**
 * Shared component barrel — re-export all shared UI primitives from a single import path.
 *
 * Usage:
 *   import { StatusBadge, ApprovalCard, DataTable, AgentActivityFeed, AgentCard } from '@/components/shared'
 */

// ── StatusBadge ───────────────────────────────────────────────────────────────
export { StatusBadge } from './StatusBadge'
export type { StatusBadgeProps, StatusKey, StatusVariant, StatusSize } from './StatusBadge'

// ── ApprovalCard ──────────────────────────────────────────────────────────────
export { ApprovalCard } from './ApprovalCard'
export type { ApprovalCardProps, ApprovalType, RiskLevel } from './ApprovalCard'

// ── DataTable ─────────────────────────────────────────────────────────────────
export { DataTable, MonoCell, CostCell } from './DataTable'
export type { DataTableProps } from './DataTable'

// ── AgentActivityFeed ─────────────────────────────────────────────────────────
export { AgentActivityFeed } from './AgentActivityFeed'
export type { ActivityEntry, AgentActivityFeedProps, LoopType } from './AgentActivityFeed'

// ── AgentCard ─────────────────────────────────────────────────────────────────
export { AgentCard, AgentCardSkeleton } from './AgentCard'
export type { AgentCardProps, AgentLoop, AgentCardStatus } from './AgentCard'
