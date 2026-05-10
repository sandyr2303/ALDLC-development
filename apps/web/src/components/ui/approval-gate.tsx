import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Cross2Icon } from '@radix-ui/react-icons'
import type { ApprovalRequest } from '@/types/api'
import { formatConfidence, formatRelativeTime } from '@/lib/format'

interface ApprovalGateProps {
  approval: ApprovalRequest
  open: boolean
  onOpenChange: (open: boolean) => void
  onApprove: (id: string) => Promise<void>
  onRedirect: (id: string, instructions: string) => Promise<void>
}

const RISK_CONFIG = {
  low: {
    label: 'LOW RISK',
    color: '#10B981',
    bg: '#064E3B',
    border: '#059669',
    headerBg: '#05260F',
    headerBorder: '#059669',
  },
  medium: {
    label: 'MEDIUM RISK',
    color: '#c08a2c',
    bg: '#451A03',
    border: '#D97706',
    headerBg: '#251000',
    headerBorder: '#D97706',
  },
  high: {
    label: 'HIGH RISK',
    color: '#b84a3a',
    bg: '#450A0A',
    border: '#B91C1C',
    headerBg: '#280606',
    headerBorder: '#B91C1C',
  },
  critical: {
    label: 'CRITICAL',
    color: '#b84a3a',
    bg: '#450A0A',
    border: '#7F1D1D',
    headerBg: '#200404',
    headerBorder: '#7F1D1D',
  },
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '10px',
        fontWeight: 500,
        color: '#4B5563',
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        marginBottom: '8px',
      }}
    >
      {children}
    </div>
  )
}

function ContentBlock({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        backgroundColor: '#0A0F1A',
        border: '1px solid #1F2937',
        borderRadius: '4px',
        padding: '10px 12px',
        fontSize: '13px',
        fontFamily: 'var(--font-ui)',
        color: '#D1D5DB',
        lineHeight: 1.6,
        whiteSpace: 'pre-wrap',
      }}
    >
      {children}
    </div>
  )
}

export function ApprovalGate({
  approval,
  open,
  onOpenChange,
  onApprove,
  onRedirect,
}: ApprovalGateProps) {
  const [mode, setMode] = useState<'review' | 'redirect'>('review')
  const [redirectInstructions, setRedirectInstructions] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const risk = RISK_CONFIG[approval.riskLevel] ?? RISK_CONFIG.high
  const confidencePct = Math.round(approval.confidenceScore * 100)

  async function handleApprove() {
    setLoading(true)
    setError(null)
    try {
      await onApprove(approval.id)
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleRedirect() {
    if (!redirectInstructions.trim()) {
      setError('Please provide redirect instructions')
      return
    }
    setLoading(true)
    setError(null)
    try {
      await onRedirect(approval.id, redirectInstructions.trim())
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Redirect failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* Overlay */}
        <Dialog.Overlay
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
            zIndex: 50,
          }}
        />

        {/* Content */}
        <Dialog.Content
          style={{
            position: 'fixed',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 51,
            width: '100%',
            maxWidth: '600px',
            maxHeight: '90vh',
            overflowY: 'auto',
            backgroundColor: '#111827',
            border: '1px solid #374151',
            borderRadius: '6px',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)',
            outline: 'none',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* ── Header ──────────────────────────────────────────── */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: `1px solid ${risk.headerBorder}`,
              backgroundColor: risk.headerBg,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
              flexShrink: 0,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              {/* Top row: label + risk badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    fontWeight: 500,
                    color: '#6B7280',
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                  }}
                >
                  APPROVAL REQUIRED
                </span>
                {/* Risk badge */}
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9px',
                    fontWeight: 600,
                    color: risk.color,
                    backgroundColor: risk.bg,
                    border: `1px solid ${risk.border}`,
                    borderRadius: '3px',
                    padding: '2px 6px',
                    letterSpacing: '0.08em',
                  }}
                >
                  {risk.label}
                </span>
              </div>

              {/* Title */}
              <Dialog.Title
                style={{
                  margin: 0,
                  fontSize: '15px',
                  fontWeight: 600,
                  fontFamily: 'var(--font-ui)',
                  color: '#F9FAFB',
                  lineHeight: 1.3,
                }}
              >
                {approval.title}
              </Dialog.Title>

              {/* Meta */}
              <p
                style={{
                  margin: 0,
                  marginTop: '5px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  color: '#6B7280',
                }}
              >
                {approval.agentId}
                <span style={{ margin: '0 5px', color: '#374151' }}>·</span>
                {formatRelativeTime(approval.createdAt)}
                <span style={{ margin: '0 5px', color: '#374151' }}>·</span>
                {approval.relatedEntityId}
              </p>
            </div>

            <Dialog.Close asChild>
              <button
                style={{
                  flexShrink: 0,
                  width: '28px',
                  height: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'transparent',
                  border: '1px solid #374151',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  color: '#6B7280',
                  transition: 'border-color 0.1s, color 0.1s',
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.borderColor = '#4B5563'
                  el.style.color = '#9CA3AF'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.borderColor = '#374151'
                  el.style.color = '#6B7280'
                }}
              >
                <Cross2Icon style={{ width: '12px', height: '12px' }} />
              </button>
            </Dialog.Close>
          </div>

          {/* ── Body ────────────────────────────────────────────── */}
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
            {/* What I Found */}
            <section>
              <SectionLabel>What I Found</SectionLabel>
              <ContentBlock>{approval.findings}</ContentBlock>
            </section>

            {/* Recommendation */}
            <section>
              <SectionLabel>Recommendation</SectionLabel>
              <ContentBlock>{approval.recommendation}</ContentBlock>
            </section>

            {/* Risk Assessment */}
            <section>
              <SectionLabel>Risk Assessment</SectionLabel>
              <div
                style={{
                  backgroundColor: risk.bg,
                  border: `1px solid ${risk.border}`,
                  borderRadius: '4px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                {/* Confidence bar */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '5px',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        color: '#9CA3AF',
                        letterSpacing: '0.06em',
                      }}
                    >
                      CONFIDENCE
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: risk.color,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatConfidence(approval.confidenceScore)}
                    </span>
                  </div>
                  <div
                    style={{
                      height: '3px',
                      backgroundColor: 'rgba(0,0,0,0.4)',
                      borderRadius: '2px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${confidencePct}%`,
                        backgroundColor: risk.color,
                        borderRadius: '2px',
                        transition: 'width 0.4s ease',
                      }}
                    />
                  </div>
                </div>

                {/* Risk bullets */}
                {approval.risks.length > 0 && (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {approval.risks.map((r, i) => (
                      <li
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '7px',
                          fontSize: '12px',
                          fontFamily: 'var(--font-ui)',
                          color: '#D1D5DB',
                          lineHeight: 1.5,
                        }}
                      >
                        <span
                          style={{
                            marginTop: '6px',
                            flexShrink: 0,
                            width: '5px',
                            height: '5px',
                            borderRadius: '50%',
                            backgroundColor: risk.color,
                          }}
                        />
                        {r}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* Redirect textarea — revealed when mode=redirect */}
            {mode === 'redirect' && (
              <section>
                <SectionLabel>Redirect Instructions</SectionLabel>
                <textarea
                  value={redirectInstructions}
                  onChange={(e) => setRedirectInstructions(e.target.value)}
                  placeholder="Describe what you want the agent to do differently..."
                  rows={4}
                  autoFocus
                  style={{
                    width: '100%',
                    backgroundColor: '#0A0F1A',
                    border: '1px solid #374151',
                    borderRadius: '4px',
                    padding: '10px 12px',
                    fontSize: '13px',
                    fontFamily: 'var(--font-ui)',
                    color: '#F9FAFB',
                    resize: 'vertical',
                    outline: 'none',
                    transition: 'border-color 0.1s',
                    boxSizing: 'border-box',
                  }}
                  onFocus={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#2d5a9e' }}
                  onBlur={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#374151' }}
                />
              </section>
            )}

            {/* Error */}
            {error && (
              <p
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  color: '#b84a3a',
                }}
              >
                {error}
              </p>
            )}
          </div>

          {/* ── Footer ──────────────────────────────────────────── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '14px 20px',
              borderTop: '1px solid #1F2937',
              flexShrink: 0,
            }}
          >
            {mode === 'review' ? (
              <>
                {/* Redirect (ghost) */}
                <button
                  onClick={() => { setMode('redirect'); setError(null) }}
                  disabled={loading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '4px',
                    border: '1px solid #374151',
                    backgroundColor: 'transparent',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    fontFamily: 'var(--font-ui)',
                    fontWeight: 500,
                    color: '#9CA3AF',
                    opacity: loading ? 0.5 : 1,
                    transition: 'border-color 0.1s, color 0.1s, background 0.1s',
                  }}
                  onMouseEnter={(e) => {
                    if (!loading) {
                      const el = e.currentTarget as HTMLElement
                      el.style.borderColor = '#4B5563'
                      el.style.color = '#F9FAFB'
                      el.style.backgroundColor = '#1A2235'
                    }
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.borderColor = '#374151'
                    el.style.color = '#9CA3AF'
                    el.style.backgroundColor = 'transparent'
                  }}
                >
                  REDIRECT WITH INSTRUCTIONS
                </button>

                {/* Approve (primary) */}
                <button
                  onClick={handleApprove}
                  disabled={loading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 18px',
                    borderRadius: '4px',
                    border: 'none',
                    backgroundColor: loading ? '#1D4ED8' : '#2d5a9e',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    fontFamily: 'var(--font-ui)',
                    fontWeight: 600,
                    color: '#ffffff',
                    opacity: loading ? 0.7 : 1,
                    transition: 'background 0.1s',
                    letterSpacing: '0.01em',
                  }}
                  onMouseEnter={(e) => {
                    if (!loading) (e.currentTarget as HTMLElement).style.backgroundColor = '#3f6db0'
                  }}
                  onMouseLeave={(e) => {
                    if (!loading) (e.currentTarget as HTMLElement).style.backgroundColor = '#2d5a9e'
                  }}
                >
                  {loading ? 'APPROVING...' : 'APPROVE →'}
                </button>

                {/* Dismiss */}
                <button
                  onClick={() => onOpenChange(false)}
                  style={{
                    marginLeft: 'auto',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '11px',
                    fontFamily: 'var(--font-ui)',
                    color: '#4B5563',
                    transition: 'color 0.1s',
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = '#9CA3AF' }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = '#4B5563' }}
                >
                  Review later
                </button>
              </>
            ) : (
              <>
                {/* Back */}
                <button
                  onClick={() => { setMode('review'); setError(null) }}
                  disabled={loading}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '4px',
                    border: '1px solid #374151',
                    backgroundColor: 'transparent',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    fontFamily: 'var(--font-ui)',
                    color: '#9CA3AF',
                    opacity: loading ? 0.5 : 1,
                    transition: 'border-color 0.1s, color 0.1s',
                  }}
                  onMouseEnter={(e) => {
                    if (!loading) {
                      const el = e.currentTarget as HTMLElement
                      el.style.borderColor = '#4B5563'
                      el.style.color = '#F9FAFB'
                    }
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.borderColor = '#374151'
                    el.style.color = '#9CA3AF'
                  }}
                >
                  ← Back
                </button>

                {/* Send instructions */}
                <button
                  onClick={handleRedirect}
                  disabled={loading || !redirectInstructions.trim()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 18px',
                    borderRadius: '4px',
                    border: 'none',
                    backgroundColor: '#EA580C',
                    cursor: loading || !redirectInstructions.trim() ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    fontFamily: 'var(--font-ui)',
                    fontWeight: 600,
                    color: '#ffffff',
                    opacity: loading || !redirectInstructions.trim() ? 0.5 : 1,
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={(e) => {
                    if (!loading && redirectInstructions.trim())
                      (e.currentTarget as HTMLElement).style.backgroundColor = '#F97316'
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.backgroundColor = '#EA580C'
                  }}
                >
                  {loading ? 'SENDING...' : 'SEND INSTRUCTIONS →'}
                </button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
