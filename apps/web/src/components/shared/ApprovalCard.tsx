/**
 * ApprovalCard — the primary human-in-the-loop decision surface.
 *
 * Always renders:
 *   1. Context    — "What I found"
 *   2. Decision   — "What I decided"
 *   3. Recommendation — "What I recommend"
 *   4. Risk level badge
 *   5. Action buttons (Approve / Review First / Reject)
 *
 * For build PRs also renders: files changed, additions/deletions, test count, Snyk, SonarQube.
 * For production also renders: confidence progress bar + PR link.
 */

import React, { useState } from 'react'
import { ExternalLink, GitPullRequest, ShieldCheck, Activity, FlaskConical } from 'lucide-react'

// ── Types ─────────────────────────────────────────────────────────────────────

export type ApprovalType = 'requirements' | 'build' | 'production'
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface ApprovalCardProps {
  id: string
  type: ApprovalType
  title: string
  agentName: string
  timeAgo: string
  context: string
  decision: string
  recommendation: string
  risk: RiskLevel
  // Build-specific
  filesChanged?: number
  additions?: number
  deletions?: number
  testsPassing?: number
  snykPassed?: boolean
  sonarPassed?: boolean
  // Production-specific
  confidence?: number
  prUrl?: string
  onApprove: (id: string) => void
  onReview?: (id: string) => void
  onReject?: (id: string) => void
}

// ── Constants ─────────────────────────────────────────────────────────────────

const TYPE_CONFIG: Record<ApprovalType, { color: string; label: string }> = {
  requirements: { color: '#F59E0B', label: 'REQUIREMENTS' },
  build:        { color: '#3B82F6', label: 'BUILD'        },
  production:   { color: '#10B981', label: 'PRODUCTION'   },
}

const RISK_CONFIG: Record<RiskLevel, { color: string; bg: string; border: string; pulse: boolean }> = {
  LOW:      { color: '#22C55E', bg: '#052E16', border: '#166534', pulse: false },
  MEDIUM:   { color: '#F59E0B', bg: '#1C1105', border: '#78350F', pulse: false },
  HIGH:     { color: '#EF4444', bg: '#1C0505', border: '#7F1D1D', pulse: false },
  CRITICAL: { color: '#EF4444', bg: '#1C0505', border: '#7F1D1D', pulse: true  },
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      style={{
        margin: '0 0 4px 0',
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize: '10px',
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: '#5A6080',
      }}
    >
      {children}
    </p>
  )
}

function SectionText({ children }: { children: React.ReactNode }) {
  return (
    <p
      style={{
        margin: 0,
        fontSize: '13px',
        color: '#E2E8F0',
        lineHeight: 1.55,
      }}
    >
      {children}
    </p>
  )
}

function Divider() {
  return (
    <div
      style={{
        height: '1px',
        backgroundColor: '#1C1E30',
        margin: '0 -16px',
      }}
    />
  )
}

function GhostButton({
  onClick,
  children,
  color,
}: {
  onClick: () => void
  children: React.ReactNode
  color?: string
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? 'rgba(255,255,255,0.05)' : 'transparent',
        border: `1px solid ${hovered ? '#363B5C' : '#252840'}`,
        borderRadius: '5px',
        padding: '6px 12px',
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize: '11px',
        fontWeight: 500,
        color: color ?? '#94A3B8',
        cursor: 'pointer',
        transition: 'all 0.15s',
        letterSpacing: '0.02em',
      }}
    >
      {children}
    </button>
  )
}

function PrimaryButton({
  onClick,
  children,
  color,
}: {
  onClick: () => void
  children: React.ReactNode
  color: string
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? `${color}dd` : color,
        border: `1px solid ${color}`,
        borderRadius: '5px',
        padding: '6px 14px',
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize: '11px',
        fontWeight: 600,
        color: '#ffffff',
        cursor: 'pointer',
        transition: 'all 0.15s',
        letterSpacing: '0.03em',
      }}
    >
      {children}
    </button>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function ApprovalCard({
  id,
  type,
  title,
  agentName,
  timeAgo,
  context,
  decision,
  recommendation,
  risk,
  filesChanged,
  additions,
  deletions,
  testsPassing,
  snykPassed,
  sonarPassed,
  confidence,
  prUrl,
  onApprove,
  onReview,
  onReject,
}: ApprovalCardProps) {
  const typeCfg = TYPE_CONFIG[type]
  const riskCfg = RISK_CONFIG[risk]
  const approveLabel = type === 'production' ? 'Deploy Fix' : 'Approve & Merge'

  return (
    <div
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderLeft: `3px solid ${typeCfg.color}`,
        borderRadius: '8px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Type label */}
          <span
            style={{
              display: 'inline-block',
              fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
              fontSize: '9px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: typeCfg.color,
              marginBottom: '4px',
            }}
          >
            {typeCfg.label}
          </span>

          {/* Title */}
          <p
            style={{
              margin: 0,
              fontSize: '14px',
              fontWeight: 600,
              color: '#E2E8F0',
              lineHeight: 1.35,
              marginBottom: '4px',
            }}
          >
            {title}
          </p>

          {/* Agent + time */}
          <p
            style={{
              margin: 0,
              fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
              fontSize: '11px',
              color: '#5A6080',
            }}
          >
            {agentName} &middot; {timeAgo}
          </p>
        </div>

        {/* Risk badge */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: riskCfg.color,
            backgroundColor: riskCfg.bg,
            border: `1px solid ${riskCfg.border}`,
            borderRadius: '3px',
            padding: '3px 8px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            ...(riskCfg.pulse
              ? { animation: 'pulse-dot 1.5s ease-in-out infinite' }
              : {}),
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: riskCfg.color,
              flexShrink: 0,
            }}
          />
          {risk}
        </span>
      </div>

      <Divider />

      {/* ── Body sections ────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* What I found */}
        <div>
          <SectionLabel>What I Found</SectionLabel>
          <SectionText>{context}</SectionText>
        </div>

        {/* What I decided */}
        <div>
          <SectionLabel>What I Decided</SectionLabel>
          <SectionText>{decision}</SectionText>
        </div>

        {/* Recommendation */}
        <div>
          <SectionLabel>Recommendation</SectionLabel>
          <SectionText>{recommendation}</SectionText>
        </div>
      </div>

      {/* ── Build PR metadata ─────────────────────────────────────────────── */}
      {type === 'build' && (
        <>
          <Divider />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              flexWrap: 'wrap',
            }}
          >
            {/* Files changed / diffs */}
            {filesChanged !== undefined && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: '#94A3B8',
                }}
              >
                <GitPullRequest size={12} color="#5A6080" />
                {filesChanged} file{filesChanged !== 1 ? 's' : ''} changed
                {additions !== undefined && (
                  <span style={{ color: '#22C55E' }}>+{additions}</span>
                )}
                {deletions !== undefined && (
                  <span style={{ color: '#EF4444' }}>-{deletions}</span>
                )}
                {additions !== undefined && deletions !== undefined && (
                  <span style={{ color: '#5A6080' }}>lines</span>
                )}
              </span>
            )}

            {/* Tests */}
            {testsPassing !== undefined && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: '#22C55E',
                }}
              >
                <FlaskConical size={11} color="#22C55E" />
                Tests: {testsPassing} ✓
              </span>
            )}

            {/* Snyk */}
            {snykPassed !== undefined && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: snykPassed ? '#22C55E' : '#EF4444',
                }}
              >
                <ShieldCheck size={11} color={snykPassed ? '#22C55E' : '#EF4444'} />
                Snyk {snykPassed ? '✓' : '✗'}
              </span>
            )}

            {/* SonarQube */}
            {sonarPassed !== undefined && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: sonarPassed ? '#22C55E' : '#EF4444',
                }}
              >
                <Activity size={11} color={sonarPassed ? '#22C55E' : '#EF4444'} />
                SonarQube {sonarPassed ? '✓' : '✗'}
              </span>
            )}
          </div>
        </>
      )}

      {/* ── Production confidence bar ─────────────────────────────────────── */}
      {type === 'production' && confidence !== undefined && (
        <>
          <Divider />
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
              }}
            >
              <SectionLabel>Deployment Confidence</SectionLabel>
              <span
                style={{
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: confidence >= 80 ? '#22C55E' : confidence >= 50 ? '#F59E0B' : '#EF4444',
                }}
              >
                {confidence}%
              </span>
            </div>
            <div
              style={{
                height: '6px',
                background: '#1C1E30',
                borderRadius: '3px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${confidence}%`,
                  background:
                    confidence >= 80
                      ? '#10B981'
                      : confidence >= 50
                      ? '#F59E0B'
                      : '#EF4444',
                  borderRadius: '3px',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>

            {/* PR link */}
            {prUrl && (
              <a
                href={prUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  marginTop: '8px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: '#2563EB',
                  textDecoration: 'none',
                }}
              >
                <ExternalLink size={11} />
                View Pull Request
              </a>
            )}
          </div>
        </>
      )}

      <Divider />

      {/* ── Action buttons ────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <PrimaryButton onClick={() => onApprove(id)} color={typeCfg.color}>
          {approveLabel}
        </PrimaryButton>

        {onReview && (
          <GhostButton onClick={() => onReview(id)}>Review First</GhostButton>
        )}

        {onReject && (
          <GhostButton onClick={() => onReject(id)} color="#EF4444">
            Reject
          </GhostButton>
        )}
      </div>
    </div>
  )
}

export default ApprovalCard
