import { useState, useEffect, useRef } from 'react'
import { formatTimestamp } from '@/lib/format'
import { StatusDot } from './status-badge'
import type { ActivityEntry, AgentRole } from '@/types/api'

interface ActivityFeedProps {
  entries: ActivityEntry[]
  loading?: boolean
  compact?: boolean
  maxHeight?: string
  className?: string
}

// 4-char mono badge config per role
const ROLE_CONFIG: Record<AgentRole, { abbrev: string; color: string; bg: string; border: string }> = {
  requirements: { abbrev: 'REQ', color: '#A78BFA', bg: '#2E1065', border: '#7C3AED' },
  architect:    { abbrev: 'ARC', color: '#818CF8', bg: '#1E1B4B', border: '#4338CA' },
  coder:        { abbrev: 'COD', color: '#60A5FA', bg: '#1E3A5F', border: '#2563EB' },
  tester:       { abbrev: 'TST', color: '#34D399', bg: '#064E3B', border: '#059669' },
  security:     { abbrev: 'SEC', color: '#F87171', bg: '#450A0A', border: '#B91C1C' },
  reviewer:     { abbrev: 'REV', color: '#22D3EE', bg: '#0C4A6E', border: '#0284C7' },
  monitor:      { abbrev: 'MON', color: '#FB923C', bg: '#431407', border: '#EA580C' },
}

const FALLBACK_ROLE = { abbrev: 'AGT', color: '#9CA3AF', bg: '#1F2937', border: '#374151' }

// Format token count as "24.5K" or "1.2M"
function formatTokenCompact(n: number): string {
  if (n < 1000) return `${n}`
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}K`
  return `${(n / 1_000_000).toFixed(2)}M`
}

// Always 4 decimal places for cost in the feed
function formatCostFeed(usd: number): string {
  return `$${usd.toFixed(4)}`
}

// ── Single Row ────────────────────────────────────────────────────────────────

function ActivityRow({ entry, compact }: { entry: ActivityEntry; compact: boolean }) {
  const [hovered, setHovered] = useState(false)
  const role = ROLE_CONFIG[entry.agentRole] ?? FALLBACK_ROLE
  const modelShort = entry.model.split('/').pop() ?? entry.model

  const mappedStatus: 'done' | 'failed' | 'running' =
    entry.status === 'success'
      ? 'done'
      : entry.status === 'error'
      ? 'failed'
      : 'running'

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: compact ? '5px 12px' : '7px 12px',
        borderBottom: '1px solid #1F2937',
        backgroundColor: hovered ? '#141D2E' : 'transparent',
        transition: 'background 0.1s',
        minWidth: 0,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Timestamp */}
      <span
        style={{
          flexShrink: 0,
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          color: '#4B5563',
          fontVariantNumeric: 'tabular-nums',
          width: '60px',
          letterSpacing: '0.01em',
        }}
      >
        {formatTimestamp(entry.timestamp)}
      </span>

      {/* Role badge */}
      <span
        style={{
          flexShrink: 0,
          fontFamily: 'var(--font-mono)',
          fontSize: '9px',
          fontWeight: 600,
          color: role.color,
          backgroundColor: role.bg,
          border: `1px solid ${role.border}`,
          borderRadius: '3px',
          padding: '2px 5px',
          letterSpacing: '0.06em',
          width: '36px',
          textAlign: 'center',
          lineHeight: 1.4,
        }}
      >
        {role.abbrev}
      </span>

      {/* Description */}
      <span
        style={{
          flex: 1,
          fontSize: '12px',
          fontFamily: 'var(--font-ui)',
          color: '#D1D5DB',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
        }}
      >
        {entry.action}
        {!compact && entry.description && (
          <span style={{ color: '#6B7280', marginLeft: '6px' }}>
            {entry.description}
          </span>
        )}
      </span>

      {/* Model */}
      <span
        style={{
          flexShrink: 0,
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          color: '#4B5563',
          maxWidth: '120px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {modelShort}
      </span>

      {/* Token count */}
      <span
        style={{
          flexShrink: 0,
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          color: '#4B5563',
          fontVariantNumeric: 'tabular-nums',
          width: '44px',
          textAlign: 'right',
        }}
      >
        {formatTokenCompact(entry.tokensUsed)}
      </span>

      {/* Cost */}
      <span
        style={{
          flexShrink: 0,
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          color: '#9CA3AF',
          fontVariantNumeric: 'tabular-nums',
          width: '58px',
          textAlign: 'right',
        }}
      >
        {formatCostFeed(entry.costUsd)}
      </span>

      {/* Status dot */}
      <span style={{ flexShrink: 0 }}>
        <StatusDot status={mappedStatus} size={7} />
      </span>
    </div>
  )
}

// ── Header row ────────────────────────────────────────────────────────────────

function ActivityHeader() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '5px 12px',
        backgroundColor: '#0A0F1A',
        borderBottom: '1px solid #1F2937',
        position: 'sticky',
        top: 0,
        zIndex: 1,
      }}
    >
      {(['TIME', 'ROLE', 'DESCRIPTION', 'MODEL', 'TOKENS', 'COST', ''] as const).map((h, i) => (
        <span
          key={i}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '9px',
            fontWeight: 500,
            color: '#4B5563',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            flexShrink: h === 'DESCRIPTION' ? undefined : 0,
            flex: h === 'DESCRIPTION' ? 1 : undefined,
            width:
              h === 'TIME' ? '60px'
              : h === 'ROLE' ? '36px'
              : h === 'MODEL' ? '120px'
              : h === 'TOKENS' ? '44px'
              : h === 'COST' ? '58px'
              : h === '' ? '7px'
              : undefined,
            textAlign:
              h === 'TOKENS' || h === 'COST' ? 'right' : 'left',
          }}
        >
          {h}
        </span>
      ))}
    </div>
  )
}

// ── Skeleton row ──────────────────────────────────────────────────────────────

function ActivitySkeleton({ compact }: { compact: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: compact ? '5px 12px' : '7px 12px',
        borderBottom: '1px solid #1F2937',
      }}
    >
      <div className="skeleton" style={{ width: '60px', height: '10px', borderRadius: '2px', flexShrink: 0 }} />
      <div className="skeleton" style={{ width: '36px', height: '16px', borderRadius: '3px', flexShrink: 0 }} />
      <div className="skeleton" style={{ flex: 1, height: '12px', borderRadius: '2px' }} />
      <div className="skeleton" style={{ width: '80px', height: '10px', borderRadius: '2px', flexShrink: 0 }} />
      <div className="skeleton" style={{ width: '44px', height: '10px', borderRadius: '2px', flexShrink: 0 }} />
      <div className="skeleton" style={{ width: '58px', height: '10px', borderRadius: '2px', flexShrink: 0 }} />
      <div className="skeleton" style={{ width: '7px', height: '7px', borderRadius: '50%', flexShrink: 0 }} />
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function ActivityFeed({
  entries,
  loading = false,
  compact = false,
  maxHeight,
  className,
}: ActivityFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [entries, autoScroll])

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50
    setAutoScroll(atBottom)
  }

  return (
    <div
      className={className}
      style={{
        overflowY: 'auto',
        overflowX: 'hidden',
        ...(maxHeight ? { maxHeight } : { flex: 1 }),
        backgroundColor: '#0F172A',
      }}
      onScroll={handleScroll}
    >
      <ActivityHeader />

      {loading ? (
        <>
          {Array.from({ length: 10 }).map((_, i) => (
            <ActivitySkeleton key={i} compact={compact} />
          ))}
        </>
      ) : entries.length === 0 ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '48px 0',
            fontFamily: 'var(--font-mono)',
            fontSize: '12px',
            color: '#4B5563',
          }}
        >
          No activity yet
        </div>
      ) : (
        <>
          {entries.map((entry) => (
            <ActivityRow key={entry.id} entry={entry} compact={compact} />
          ))}
          <div ref={bottomRef} />
        </>
      )}
    </div>
  )
}

// ── Live Feed ─────────────────────────────────────────────────────────────────

interface LiveActivityFeedProps {
  projectId?: string
  maxEntries?: number
  compact?: boolean
  maxHeight?: string
  className?: string
}

export function LiveActivityFeed({
  maxEntries = 50,
  compact = false,
  maxHeight,
  className,
}: LiveActivityFeedProps) {
  const [entries, setEntries] = useState<ActivityEntry[]>([])

  const addEntry = (entry: ActivityEntry) => {
    setEntries((prev) => [entry, ...prev].slice(0, maxEntries))
  }

  // Expose addEntry for external use
  void addEntry

  return (
    <ActivityFeed
      entries={entries}
      compact={compact}
      maxHeight={maxHeight}
      className={className}
    />
  )
}
