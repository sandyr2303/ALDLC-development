import type { TaskStatus, IncidentSeverity, IncidentStatus, SpecStatus } from '@/types/api'

// ── Type Definitions ──────────────────────────────────────────────────────────

export type StatusKey =
  | 'running'
  | 'done'
  | 'failed'
  | 'pending'
  | 'warning'
  | 'waiting_approval'
  | 'cancelled'
  | 'indexing'
  | 'info'

// Union of all status values from the API types plus extended ones
type StatusValue =
  | TaskStatus
  | IncidentSeverity
  | IncidentStatus
  | SpecStatus
  | StatusKey
  | 'success'
  | 'error'
  | 'active'
  | 'paused'
  | 'archived'
  | 'initializing'
  | 'connected'
  | 'disconnected'
  | 'syncing'

interface StatusConfig {
  color: string    // dot / text color
  bg: string       // pill background
  border: string   // pill border
  label: string    // default display label
  pulse: boolean   // animate the dot
}

// ── Config Map ────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, StatusConfig> = {
  // Core task statuses
  running:          { color: '#3f6db0', bg: '#1E3A5F', border: '#2d5a9e',  label: 'Running',           pulse: true  },
  done:             { color: '#10B981', bg: '#064E3B', border: '#059669',  label: 'Done',              pulse: false },
  failed:           { color: '#b84a3a', bg: '#450A0A', border: '#B91C1C',  label: 'Failed',            pulse: false },
  pending:          { color: '#c08a2c', bg: '#451A03', border: '#D97706',  label: 'Pending',           pulse: false },
  warning:          { color: '#F97316', bg: '#431407', border: '#EA580C',  label: 'Warning',           pulse: false },
  waiting_approval: { color: '#c08a2c', bg: '#451A03', border: '#D97706',  label: 'Awaiting Approval', pulse: true  },
  cancelled:        { color: '#6B7280', bg: '#1F2937', border: '#374151',  label: 'Cancelled',         pulse: false },
  indexing:         { color: '#8B5CF6', bg: '#2E1065', border: '#7C3AED',  label: 'Indexing',          pulse: true  },
  info:             { color: '#38BDF8', bg: '#0C4A6E', border: '#0284C7',  label: 'Info',              pulse: false },

  // Generic aliases
  success:          { color: '#10B981', bg: '#064E3B', border: '#059669',  label: 'Success',           pulse: false },
  error:            { color: '#b84a3a', bg: '#450A0A', border: '#B91C1C',  label: 'Error',             pulse: false },
  active:           { color: '#10B981', bg: '#064E3B', border: '#059669',  label: 'Active',            pulse: false },
  paused:           { color: '#6B7280', bg: '#1F2937', border: '#374151',  label: 'Paused',            pulse: false },
  archived:         { color: '#4B5563', bg: '#111827', border: '#1F2937',  label: 'Archived',          pulse: false },
  initializing:     { color: '#3f6db0', bg: '#1E3A5F', border: '#2d5a9e',  label: 'Initializing',      pulse: true  },
  connected:        { color: '#10B981', bg: '#064E3B', border: '#059669',  label: 'Connected',         pulse: false },
  disconnected:     { color: '#6B7280', bg: '#1F2937', border: '#374151',  label: 'Disconnected',      pulse: false },
  syncing:          { color: '#3f6db0', bg: '#1E3A5F', border: '#2d5a9e',  label: 'Syncing',           pulse: true  },

  // Incident severities
  P0: { color: '#b84a3a', bg: '#450A0A', border: '#B91C1C', label: 'P0', pulse: true  },
  P1: { color: '#F97316', bg: '#431407', border: '#EA580C', label: 'P1', pulse: false },
  P2: { color: '#c08a2c', bg: '#451A03', border: '#D97706', label: 'P2', pulse: false },
  P3: { color: '#6B7280', bg: '#1F2937', border: '#374151', label: 'P3', pulse: false },

  // Incident statuses
  open:          { color: '#b84a3a', bg: '#450A0A', border: '#B91C1C', label: 'Open',          pulse: true  },
  investigating: { color: '#F97316', bg: '#431407', border: '#EA580C', label: 'Investigating', pulse: true  },
  fixing:        { color: '#3f6db0', bg: '#1E3A5F', border: '#2d5a9e', label: 'Fixing',        pulse: true  },
  resolved:      { color: '#10B981', bg: '#064E3B', border: '#059669', label: 'Resolved',      pulse: false },

  // Spec statuses
  draft:          { color: '#6B7280', bg: '#1F2937', border: '#374151', label: 'Draft',          pulse: false },
  pending_review: { color: '#c08a2c', bg: '#451A03', border: '#D97706', label: 'Pending Review', pulse: true  },
  approved:       { color: '#10B981', bg: '#064E3B', border: '#059669', label: 'Approved',       pulse: false },
  rejected:       { color: '#b84a3a', bg: '#450A0A', border: '#B91C1C', label: 'Rejected',       pulse: false },
}

const FALLBACK_CONFIG: StatusConfig = {
  color: '#6B7280',
  bg: '#1F2937',
  border: '#374151',
  label: 'Unknown',
  pulse: false,
}

function getConfig(status: string): StatusConfig {
  return STATUS_CONFIG[status] ?? { ...FALLBACK_CONFIG, label: status }
}

// ── Dot-only component ────────────────────────────────────────────────────────

interface StatusDotProps {
  status: StatusValue
  size?: number
}

export function StatusDot({ status, size = 8 }: StatusDotProps) {
  const cfg = getConfig(status as string)
  return (
    <span
      style={{
        display: 'inline-block',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        backgroundColor: cfg.color,
        flexShrink: 0,
        color: cfg.color,
        ...(cfg.pulse
          ? { animation: 'pulse-ring 1.8s cubic-bezier(0.4,0,0.6,1) infinite' }
          : {}),
      }}
    />
  )
}

// ── Pill badge with dot + label ───────────────────────────────────────────────

interface StatusBadgeProps {
  status: StatusValue
  label?: string
  size?: 'sm' | 'md'
  dot?: boolean
}

export function StatusBadge({ status, label, size = 'sm', dot = true }: StatusBadgeProps) {
  const cfg = getConfig(status as string)
  const displayLabel = label ?? cfg.label
  const fontSize = size === 'sm' ? '10px' : '11px'
  const padding = size === 'sm' ? '2px 6px' : '3px 8px'
  const dotSize = size === 'sm' ? 6 : 7

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        fontFamily: 'var(--font-mono)',
        fontSize,
        fontWeight: 500,
        color: cfg.color,
        backgroundColor: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: '3px',
        padding,
        letterSpacing: '0.01em',
        whiteSpace: 'nowrap',
        lineHeight: 1.4,
      }}
    >
      {dot && (
        <span
          style={{
            display: 'inline-block',
            width: `${dotSize}px`,
            height: `${dotSize}px`,
            borderRadius: '50%',
            backgroundColor: cfg.color,
            flexShrink: 0,
            color: cfg.color,
            ...(cfg.pulse
              ? { animation: 'pulse-ring 1.8s cubic-bezier(0.4,0,0.6,1) infinite' }
              : {}),
          }}
        />
      )}
      {displayLabel}
    </span>
  )
}

// ── Text-only label ───────────────────────────────────────────────────────────

interface StatusTagProps {
  status: StatusValue
  label?: string
}

export function StatusTag({ status, label }: StatusTagProps) {
  const cfg = getConfig(status as string)
  return (
    <span
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '11px',
        color: cfg.color,
        fontWeight: 500,
      }}
    >
      {label ?? cfg.label}
    </span>
  )
}

// ── Re-exports from the new shared/ location ──────────────────────────────────
// Allows new code to import from '@/components/shared' while existing imports
// from '@/components/ui/status-badge' continue to work unchanged.
export {
  StatusBadge as SharedStatusBadge,
} from '../shared/StatusBadge'
export type {
  StatusKey as SharedStatusKey,
  StatusVariant,
  StatusSize,
} from '../shared/StatusBadge'
