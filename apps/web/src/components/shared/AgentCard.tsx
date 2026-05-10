/**
 * AgentCard — displays a running (or waiting/finished) agent task.
 *
 * Visual layout:
 * ┌─────────────────────────────────────────────────┐
 * │ [LOOP] Agent Name               [● Status]      │
 * │ PR #247: Add payment retry logic                │
 * ├─────────────────────────────────────────────────┤
 * │ Writing Code — step 3 of 6                     │
 * │ ████████░░░░░░░░░░░ 50%                        │
 * ├─────────────────────────────────────────────────┤
 * │ claude-opus-4-7  ·  24.5K tok  ·  4m 32s  ·  $0.18 │
 * └─────────────────────────────────────────────────┘
 *
 * Hover reveals [Pause] [Stop] ghost buttons.
 */

import React, { useState } from 'react'
import { Pause, Square } from 'lucide-react'
import { StatusBadge } from './StatusBadge'
import type { StatusKey } from './StatusBadge'

// ── Types ─────────────────────────────────────────────────────────────────────

export type AgentLoop = 'requirements' | 'build' | 'production' | 'security'
export type AgentCardStatus = 'running' | 'pending' | 'reviewing' | 'passed' | 'failed' | 'skipped'

export interface AgentCardProps {
  id: string
  loop: AgentLoop
  agentName: string
  taskTitle: string
  /** Current step label, e.g. "Writing Code" */
  currentStep: string
  stepIndex: number
  totalSteps: number
  status: AgentCardStatus
  model: string
  /** Total tokens consumed as a number */
  totalTokens: number
  /** Elapsed seconds */
  elapsedSeconds: number
  totalCostUsd: number
  onClick?: (id: string) => void
  onPause?: (id: string) => void
  onStop?: (id: string) => void
}

// ── Loop config ───────────────────────────────────────────────────────────────

const LOOP_CONFIG: Record<AgentLoop, { color: string; label: string }> = {
  requirements: { color: '#F59E0B', label: 'REQ'   },
  build:        { color: '#3B82F6', label: 'BUILD'  },
  production:   { color: '#10B981', label: 'PROD'   },
  security:     { color: '#A855F7', label: 'SEC'    },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${String(s).padStart(2, '0')}s`
}

function formatCost(usd: number): string {
  return `$${usd.toFixed(usd < 0.01 ? 4 : 2)}`
}

/** Normalize "anthropic/claude-opus-4-7" → "claude-opus-4-7" */
function normalizeModel(model: string): string {
  const parts = model.split('/')
  return parts[parts.length - 1] ?? model
}

// ── Status → card border color ────────────────────────────────────────────────

function cardBorderColor(status: AgentCardStatus): string {
  switch (status) {
    case 'running':   return '#2563EB'
    case 'reviewing': return '#F59E0B'
    case 'failed':    return '#EF4444'
    case 'passed':    return '#22C55E'
    default:          return '#1C1E30'
  }
}

// ── Ghost button ──────────────────────────────────────────────────────────────

interface GhostIconButtonProps {
  onClick: (e: React.MouseEvent) => void
  title: string
  children: React.ReactNode
}

function GhostIconButton({ onClick, title, children }: GhostIconButtonProps) {
  const [hov, setHov] = useState(false)
  return (
    <button
      title={title}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        background: hov ? 'rgba(255,255,255,0.08)' : 'transparent',
        border: `1px solid ${hov ? '#363B5C' : '#252840'}`,
        borderRadius: '4px',
        padding: '3px 7px',
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize: '10px',
        color: hov ? '#E2E8F0' : '#94A3B8',
        cursor: 'pointer',
        transition: 'all 0.12s',
      }}
    >
      {children}
    </button>
  )
}

// ── Divider ───────────────────────────────────────────────────────────────────

function Divider() {
  return <div style={{ height: '1px', background: '#1C1E30', margin: '0 -12px' }} />
}

// ── Main Component ────────────────────────────────────────────────────────────

export function AgentCard({
  id,
  loop,
  agentName,
  taskTitle,
  currentStep,
  stepIndex,
  totalSteps,
  status,
  model,
  totalTokens,
  elapsedSeconds,
  totalCostUsd,
  onClick,
  onPause,
  onStop,
}: AgentCardProps) {
  const [hovered, setHovered] = useState(false)
  const loopCfg = LOOP_CONFIG[loop]
  const progress = totalSteps > 0 ? Math.min(100, Math.round((stepIndex / totalSteps) * 100)) : 0
  const borderColor = cardBorderColor(status)
  const modelName = normalizeModel(model)

  // Map AgentCardStatus → StatusKey
  const statusKey: StatusKey =
    status === 'running'   ? 'running'   :
    status === 'reviewing' ? 'reviewing' :
    status === 'passed'    ? 'passed'    :
    status === 'failed'    ? 'failed'    :
    status === 'skipped'   ? 'skipped'   :
    'pending'

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={() => onClick?.(id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onClick) onClick(id)
      }}
      style={{
        background: '#111320',
        border: `1px solid ${borderColor}`,
        borderLeft: `3px solid ${loopCfg.color}`,
        borderRadius: '6px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 0.15s',
        position: 'relative',
      }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        {/* Loop type badge */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            background: `${loopCfg.color}18`,
            border: `1px solid ${loopCfg.color}40`,
            borderRadius: '3px',
            padding: '2px 6px',
            fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
            fontSize: '9px',
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: loopCfg.color,
          }}
        >
          {loopCfg.label}
        </span>

        {/* Agent name + task title */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            style={{
              margin: 0,
              fontFamily: 'var(--font-ui, Inter, sans-serif)',
              fontSize: '12px',
              fontWeight: 500,
              color: '#94A3B8',
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {agentName}
          </p>
          <p
            style={{
              margin: '2px 0 0 0',
              fontFamily: 'var(--font-ui, Inter, sans-serif)',
              fontSize: '13px',
              fontWeight: 600,
              color: '#E2E8F0',
              lineHeight: 1.3,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={taskTitle}
          >
            {taskTitle}
          </p>
        </div>

        {/* Status badge */}
        <StatusBadge status={statusKey} variant="badge" size="sm" />
      </div>

      <Divider />

      {/* ── Step progress ────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span
            style={{
              fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
              fontSize: '11px',
              color: '#94A3B8',
            }}
          >
            {currentStep}
            {totalSteps > 0 && (
              <span style={{ color: '#5A6080', marginLeft: '6px' }}>
                — step {stepIndex} of {totalSteps}
              </span>
            )}
          </span>
          {totalSteps > 0 && (
            <span
              style={{
                fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                fontSize: '10px',
                color: '#5A6080',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {progress}%
            </span>
          )}
        </div>

        {/* Progress bar */}
        {totalSteps > 0 && (
          <div
            style={{
              height: '4px',
              background: '#1C1E30',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                background: loopCfg.color,
                borderRadius: '2px',
                transition: 'width 0.5s ease',
              }}
            />
          </div>
        )}
      </div>

      <Divider />

      {/* ── Footer metadata ──────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        {/* Model · tokens · elapsed · cost */}
        <span
          style={{
            fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
            fontSize: '11px',
            color: '#5A6080',
            display: 'flex',
            gap: '6px',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ color: '#94A3B8' }}>{modelName}</span>
          <span>&middot;</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatTokens(totalTokens)} tok</span>
          <span>&middot;</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatElapsed(elapsedSeconds)}</span>
          <span>&middot;</span>
          <span style={{ color: '#94A3B8', fontVariantNumeric: 'tabular-nums' }}>
            {formatCost(totalCostUsd)}
          </span>
        </span>

        {/* Pause / Stop — only visible on hover */}
        {hovered && (onPause || onStop) && (
          <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
            {onPause && (
              <GhostIconButton
                title="Pause agent"
                onClick={(e) => {
                  e.stopPropagation()
                  onPause(id)
                }}
              >
                <Pause size={10} />
                Pause
              </GhostIconButton>
            )}
            {onStop && (
              <GhostIconButton
                title="Stop agent"
                onClick={(e) => {
                  e.stopPropagation()
                  onStop(id)
                }}
              >
                <Square size={10} />
                Stop
              </GhostIconButton>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

export function AgentCardSkeleton() {
  return (
    <div
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderLeft: '3px solid #252840',
        borderRadius: '6px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        <div
          className="skeleton"
          style={{ width: '40px', height: '20px', borderRadius: '3px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }}
        />
        <div style={{ flex: 1 }}>
          <div className="skeleton" style={{ height: '11px', width: '40%', borderRadius: '2px', marginBottom: '4px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
          <div className="skeleton" style={{ height: '13px', width: '75%', borderRadius: '2px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
        </div>
        <div className="skeleton" style={{ width: '60px', height: '20px', borderRadius: '3px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
      </div>
      <div style={{ height: '1px', background: '#1C1E30' }} />
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
          <div className="skeleton" style={{ height: '11px', width: '50%', borderRadius: '2px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
          <div className="skeleton" style={{ height: '11px', width: '10%', borderRadius: '2px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
        </div>
        <div className="skeleton" style={{ height: '4px', width: '100%', borderRadius: '2px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
      </div>
      <div style={{ height: '1px', background: '#1C1E30' }} />
      <div className="skeleton" style={{ height: '11px', width: '65%', borderRadius: '2px', background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)', backgroundSize: '800px 100%', animation: 'shimmer 1.4s ease-in-out infinite' }} />
    </div>
  )
}

export default AgentCard
