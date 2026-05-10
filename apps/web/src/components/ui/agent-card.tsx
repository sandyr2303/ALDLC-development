import { formatCost, formatRelativeTime, formatTokens } from '@/lib/format'
import { StatusBadge } from './status-badge'
import type { AgentRunState } from '@/types/agent-events'

interface AgentCardProps {
  run: AgentRunState
  taskTitle?: string
  onClick?: () => void
  className?: string
}

// Step labels for display
const STEP_LABELS: Record<string, string> = {
  spec: 'Reading Spec',
  architecture: 'Designing Architecture',
  coding: 'Writing Code',
  testing: 'Running Tests',
  security: 'Security Scan',
  pr_creation: 'Creating PR',
  review: 'Code Review',
  root_cause: 'Root Cause Analysis',
  fix_generation: 'Generating Fix',
  deploy: 'Deploying',
}

// Role abbreviations for the badge
const AGENT_ROLE_ABBREV: Record<string, string> = {
  requirements: 'REQ',
  architect: 'ARC',
  coder: 'COD',
  tester: 'TST',
  security: 'SEC',
  reviewer: 'REV',
  monitor: 'MON',
}

// Colors for each agent role badge
const AGENT_ROLE_COLORS: Record<string, { color: string; bg: string; border: string }> = {
  requirements: { color: '#A78BFA', bg: '#2E1065', border: '#7C3AED' },
  architect:    { color: '#818CF8', bg: '#1E1B4B', border: '#4338CA' },
  coder:        { color: '#60A5FA', bg: '#1E3A5F', border: '#2d5a9e' },
  tester:       { color: '#34D399', bg: '#064E3B', border: '#059669' },
  security:     { color: '#F87171', bg: '#450A0A', border: '#B91C1C' },
  reviewer:     { color: '#22D3EE', bg: '#0C4A6E', border: '#0284C7' },
  monitor:      { color: '#FB923C', bg: '#431407', border: '#EA580C' },
}

// Provider dot colors by model prefix
function getProviderDot(model: string): string {
  const m = model.toLowerCase()
  if (m.startsWith('claude')) return '#F97316'         // orange
  if (m.startsWith('gpt') || m.startsWith('o1') || m.startsWith('o3')) return '#10B981' // green
  if (m.startsWith('gemini')) return '#3f6db0'          // blue
  if (m.startsWith('qwen') || m.startsWith('deepseek')) return '#8B5CF6' // purple
  return '#6B7280'
}

// Normalize model name: strip org prefix like "anthropic/claude-opus-4-7" → "claude-opus-4-7"
function normalizeModel(model: string): string {
  const parts = model.split('/')
  return parts[parts.length - 1] ?? model
}

function deriveRole(agentId: string): string {
  return agentId.split('-')[0] ?? agentId
}

export function AgentCard({ run, taskTitle, onClick, className }: AgentCardProps) {
  const role = deriveRole(run.agentId)
  const roleAbbrev = AGENT_ROLE_ABBREV[role] ?? 'AGT'
  const roleColors = AGENT_ROLE_COLORS[role] ?? { color: '#9CA3AF', bg: '#1F2937', border: '#374151' }

  const stepLabel = run.currentStep
    ? (STEP_LABELS[run.currentStep] ?? run.currentStep)
    : 'Initializing'

  const progress = run.totalSteps > 0
    ? Math.round((run.stepIndex / run.totalSteps) * 100)
    : 0

  const modelName = normalizeModel(run.model)
  const providerDot = getProviderDot(modelName)

  const derivedStatus =
    run.status === 'finished'
      ? 'done'
      : run.status === 'error'
      ? 'failed'
      : run.status === 'waiting_approval'
      ? 'waiting_approval'
      : 'running'

  // Border color based on status
  const borderColor =
    derivedStatus === 'running'
      ? '#2d5a9e33'
      : derivedStatus === 'waiting_approval'
      ? '#D97706'
      : '#1F2937'

  return (
    <div
      className={className}
      onClick={onClick}
      style={{
        backgroundColor: '#111827',
        border: `1px solid ${borderColor}`,
        borderRadius: '5px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 0.15s',
      }}
      onMouseEnter={(e) => {
        if (onClick) {
          ;(e.currentTarget as HTMLElement).style.borderColor =
            derivedStatus === 'waiting_approval' ? '#D97706' : '#374151'
        }
      }}
      onMouseLeave={(e) => {
        if (onClick) {
          ;(e.currentTarget as HTMLElement).style.borderColor = borderColor
        }
      }}
    >
      {/* ── Header ──────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0 }}>
        {/* Role badge */}
        <span
          style={{
            flexShrink: 0,
            width: '28px',
            height: '28px',
            borderRadius: '4px',
            backgroundColor: roleColors.bg,
            border: `1px solid ${roleColors.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-mono)',
            fontSize: '8px',
            fontWeight: 600,
            color: roleColors.color,
            letterSpacing: '0.04em',
          }}
        >
          {roleAbbrev}
        </span>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Agent ID */}
          <p
            style={{
              margin: 0,
              fontSize: '11px',
              fontFamily: 'var(--font-mono)',
              color: '#9CA3AF',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              lineHeight: 1.2,
            }}
          >
            {run.agentId}
          </p>
          {/* Task title */}
          {taskTitle && (
            <p
              style={{
                margin: 0,
                marginTop: '2px',
                fontSize: '12px',
                fontFamily: 'var(--font-ui)',
                fontWeight: 500,
                color: '#D1D5DB',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                lineHeight: 1.3,
              }}
            >
              {taskTitle}
            </p>
          )}
        </div>

        {/* Status badge */}
        <StatusBadge status={derivedStatus} dot size="sm" />
      </div>

      {/* ── Separator ───────────────────────────────────────────── */}
      <div style={{ height: '1px', backgroundColor: '#1F2937', margin: '0 -12px' }} />

      {/* ── Step progress ───────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span
            style={{
              fontSize: '11px',
              fontFamily: 'var(--font-mono)',
              color: '#9CA3AF',
            }}
          >
            {stepLabel}
          </span>
          {run.totalSteps > 0 && (
            <span
              style={{
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                color: '#6B7280',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.stepIndex} / {run.totalSteps}
            </span>
          )}
        </div>

        {/* Progress bar */}
        {run.totalSteps > 0 && (
          <div
            style={{
              height: '3px',
              backgroundColor: '#1F2937',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                backgroundColor: '#2d5a9e',
                borderRadius: '2px',
                transition: 'width 0.5s ease',
              }}
            />
          </div>
        )}
      </div>

      {/* ── Separator ───────────────────────────────────────────── */}
      <div style={{ height: '1px', backgroundColor: '#1F2937', margin: '0 -12px' }} />

      {/* ── Footer metadata ─────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        {/* Model with provider dot */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            color: '#6B7280',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '120px',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: providerDot,
              flexShrink: 0,
            }}
          />
          {modelName}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Token count */}
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10px',
              color: '#6B7280',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatTokens(run.totalTokens)} tok
          </span>

          {/* ETA */}
          {run.estimatedCompletionAt && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                color: '#6B7280',
              }}
            >
              ETA {formatRelativeTime(run.estimatedCompletionAt)}
            </span>
          )}

          {/* Cost */}
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '10px',
              color: '#9CA3AF',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatCost(run.totalCostUsd)}
          </span>
        </div>
      </div>
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

interface AgentCardSkeletonProps {
  className?: string
}

export function AgentCardSkeleton({ className }: AgentCardSkeletonProps) {
  return (
    <div
      className={className}
      style={{
        backgroundColor: '#111827',
        border: '1px solid #1F2937',
        borderRadius: '5px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div className="skeleton" style={{ width: '28px', height: '28px', borderRadius: '4px' }} />
        <div style={{ flex: 1 }}>
          <div className="skeleton" style={{ height: '10px', borderRadius: '2px', width: '60%', marginBottom: '4px' }} />
          <div className="skeleton" style={{ height: '12px', borderRadius: '2px', width: '80%' }} />
        </div>
        <div className="skeleton" style={{ width: '60px', height: '18px', borderRadius: '3px' }} />
      </div>
      <div style={{ height: '1px', backgroundColor: '#1F2937' }} />
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
          <div className="skeleton" style={{ height: '11px', borderRadius: '2px', width: '35%' }} />
          <div className="skeleton" style={{ height: '11px', borderRadius: '2px', width: '15%' }} />
        </div>
        <div className="skeleton" style={{ height: '3px', borderRadius: '2px', width: '100%' }} />
      </div>
      <div style={{ height: '1px', backgroundColor: '#1F2937' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div className="skeleton" style={{ height: '10px', borderRadius: '2px', width: '25%' }} />
        <div className="skeleton" style={{ height: '10px', borderRadius: '2px', width: '30%' }} />
      </div>
    </div>
  )
}
