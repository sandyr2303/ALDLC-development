/**
 * StatusBadge — unified status indicator for the ALDLC Enterprise platform.
 *
 * Variants:
 *   'dot'   — 8px colored circle only (no label, no border)
 *   'badge' — dot + label text + rounded border
 *   'pill'  — full pill shape (wider border-radius)
 *
 * Statuses: running | passed | failed | pending | skipped | reviewing |
 *           active  | degraded | operational | incident
 */

import React from 'react'

// ── Types ─────────────────────────────────────────────────────────────────────

export type StatusKey =
  | 'running'
  | 'passed'
  | 'failed'
  | 'pending'
  | 'skipped'
  | 'reviewing'
  | 'active'
  | 'degraded'
  | 'operational'
  | 'incident'

export type StatusVariant = 'dot' | 'badge' | 'pill'
export type StatusSize = 'sm' | 'md'

interface StatusConfig {
  color: string
  bg: string
  border: string
  label: string
  pulse: boolean
}

// ── Config map ────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<StatusKey, StatusConfig> = {
  running: {
    color: '#3B82F6',
    bg: '#0D1F3C',
    border: '#1E3A5F',
    label: 'Running',
    pulse: true,
  },
  passed: {
    color: '#22C55E',
    bg: '#052E16',
    border: '#166534',
    label: 'Passed',
    pulse: false,
  },
  failed: {
    color: '#EF4444',
    bg: '#1C0505',
    border: '#7F1D1D',
    label: 'Failed',
    pulse: false,
  },
  pending: {
    color: '#F59E0B',
    bg: '#1C1105',
    border: '#78350F',
    label: 'Pending',
    pulse: false,
  },
  skipped: {
    color: '#5A6080',
    bg: '#111320',
    border: '#252840',
    label: 'Skipped',
    pulse: false,
  },
  reviewing: {
    color: '#6366F1',
    bg: '#0D0F1F',
    border: '#312E81',
    label: 'Review',
    pulse: true,
  },
  active: {
    color: '#22C55E',
    bg: '#052E16',
    border: '#166534',
    label: 'Active',
    pulse: true,
  },
  degraded: {
    color: '#F59E0B',
    bg: '#1C1105',
    border: '#78350F',
    label: 'Degraded',
    pulse: true,
  },
  operational: {
    color: '#22C55E',
    bg: '#052E16',
    border: '#166534',
    label: 'Operational',
    pulse: false,
  },
  incident: {
    color: '#EF4444',
    bg: '#1C0505',
    border: '#7F1D1D',
    label: 'Incident',
    pulse: true,
  },
}

const FALLBACK_CONFIG: StatusConfig = {
  color: '#5A6080',
  bg: '#111320',
  border: '#252840',
  label: 'Unknown',
  pulse: false,
}

function getConfig(status: string): StatusConfig {
  return STATUS_CONFIG[status as StatusKey] ?? { ...FALLBACK_CONFIG, label: status }
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface StatusBadgeProps {
  status: StatusKey
  variant?: StatusVariant
  size?: StatusSize
  /** Override the display label (badge / pill variants only) */
  label?: string
}

// ── Component ─────────────────────────────────────────────────────────────────

export function StatusBadge({
  status,
  variant = 'badge',
  size = 'sm',
  label,
}: StatusBadgeProps) {
  const cfg = getConfig(status)
  const displayLabel = label ?? cfg.label

  const dotSize = size === 'sm' ? 8 : 10

  const dotStyle: React.CSSProperties = {
    display: 'inline-block',
    width: `${dotSize}px`,
    height: `${dotSize}px`,
    borderRadius: '50%',
    backgroundColor: cfg.color,
    flexShrink: 0,
    ...(cfg.pulse
      ? { animation: 'pulse-dot 1.5s ease-in-out infinite' }
      : {}),
  }

  // ── dot only ────────────────────────────────────────────────
  if (variant === 'dot') {
    return <span className={cfg.pulse ? 'pulse-dot' : undefined} style={dotStyle} />
  }

  // ── badge / pill ─────────────────────────────────────────────
  const borderRadius = variant === 'pill' ? '999px' : '3px'
  const fontSize = size === 'sm' ? '10px' : '11px'
  const padding = size === 'sm' ? '2px 7px' : '3px 9px'
  const gap = size === 'sm' ? '5px' : '6px'

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap,
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize,
        fontWeight: 500,
        letterSpacing: '0.04em',
        color: cfg.color,
        backgroundColor: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius,
        padding,
        whiteSpace: 'nowrap',
        lineHeight: 1.4,
      }}
    >
      <span
        className={cfg.pulse ? 'pulse-dot' : undefined}
        style={dotStyle}
      />
      {displayLabel}
    </span>
  )
}

export default StatusBadge
