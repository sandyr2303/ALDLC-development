/**
 * AgentActivityFeed — chronological log of agent actions across all loops.
 *
 * Row layout (left → right):
 *   [time]  [loop-dot]  [agent-name]  [action-description]  [result-badge]  [time-ago]  [cost]
 *
 * Clicking any row calls onRowClick(entry).
 */

import { useState } from 'react'
import { StatusBadge, type StatusKey } from './StatusBadge'

// ── Types ─────────────────────────────────────────────────────────────────────

export type LoopType = 'requirements' | 'build' | 'production' | 'security'

export interface ActivityEntry {
  id: string
  /** ISO timestamp string, e.g. "2026-05-10T14:23:01Z" */
  time: string
  loop: LoopType
  agentName: string
  action: string
  status: StatusKey
  timeAgo: string
  costUsd: number
}

export interface AgentActivityFeedProps {
  entries: ActivityEntry[]
  onRowClick?: (entry: ActivityEntry) => void
  /** CSS max-height value (e.g. "400px") — enables internal scrolling */
  maxHeight?: string
}

// ── Loop dot colors ───────────────────────────────────────────────────────────

const LOOP_COLORS: Record<LoopType, string> = {
  requirements: '#F59E0B',
  build:        '#3B82F6',
  production:   '#10B981',
  security:     '#A855F7',
}

// ── Time formatting ───────────────────────────────────────────────────────────

function formatTime(iso: string): string {
  try {
    const d = new Date(iso)
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const ss = String(d.getSeconds()).padStart(2, '0')
    return `${hh}:${mm}:${ss}`
  } catch {
    return iso.slice(11, 19) // fallback: slice ISO string
  }
}

// ── Row ───────────────────────────────────────────────────────────────────────

interface FeedRowProps {
  entry: ActivityEntry
  onClick?: (entry: ActivityEntry) => void
}

function FeedRow({ entry, onClick }: FeedRowProps) {
  const [hovered, setHovered] = useState(false)
  const dotColor = LOOP_COLORS[entry.loop]
  const costStr =
    entry.costUsd < 0.01
      ? `$${entry.costUsd.toFixed(4)}`
      : `$${entry.costUsd.toFixed(2)}`

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={() => onClick?.(entry)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick?.(entry)
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: hovered ? '8px 12px' : '8px 0',
        margin: hovered ? '0 -12px' : '0',
        borderBottom: '1px solid #1C1E30',
        borderRadius: hovered ? '4px' : '0',
        background: hovered ? '#161928' : 'transparent',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'background 0.12s, padding 0.12s, margin 0.12s',
        userSelect: 'none',
      }}
    >
      {/* Time */}
      <span
        style={{
          fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
          fontSize: '11px',
          color: '#5A6080',
          flexShrink: 0,
          width: '60px',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatTime(entry.time)}
      </span>

      {/* Loop dot */}
      <span
        style={{
          display: 'inline-block',
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: dotColor,
          flexShrink: 0,
        }}
        title={entry.loop}
      />

      {/* Agent name */}
      <span
        style={{
          fontFamily: 'var(--font-ui, Inter, sans-serif)',
          fontSize: '12px',
          fontWeight: 500,
          color: '#94A3B8',
          flexShrink: 0,
          width: '160px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {entry.agentName}
      </span>

      {/* Action description */}
      <span
        style={{
          fontFamily: 'var(--font-ui, Inter, sans-serif)',
          fontSize: '13px',
          color: '#E2E8F0',
          flex: 1,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
        }}
        title={entry.action}
      >
        {entry.action}
      </span>

      {/* Result badge */}
      <span style={{ flexShrink: 0 }}>
        <StatusBadge status={entry.status} variant="badge" size="sm" />
      </span>

      {/* Time ago */}
      <span
        style={{
          fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
          fontSize: '11px',
          color: '#5A6080',
          flexShrink: 0,
          width: '60px',
          textAlign: 'right',
          whiteSpace: 'nowrap',
        }}
      >
        {entry.timeAgo}
      </span>

      {/* Cost */}
      <span
        style={{
          fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
          fontSize: '11px',
          color: '#94A3B8',
          flexShrink: 0,
          width: '50px',
          textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {costStr}
      </span>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function AgentActivityFeed({
  entries,
  onRowClick,
  maxHeight,
}: AgentActivityFeedProps) {
  if (entries.length === 0) {
    return (
      <div
        style={{
          padding: '32px 0',
          textAlign: 'center',
          fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
          fontSize: '12px',
          color: '#5A6080',
        }}
      >
        No agent activity yet.
      </div>
    )
  }

  return (
    <div
      style={{
        overflowY: maxHeight ? 'auto' : 'visible',
        maxHeight,
        // Account for hover row expansion bleeding into padding
        padding: '0 12px',
        margin: '0 -12px',
      }}
    >
      {entries.map((entry) => (
        <FeedRow key={entry.id} entry={entry} onClick={onRowClick} />
      ))}
    </div>
  )
}

export default AgentActivityFeed
