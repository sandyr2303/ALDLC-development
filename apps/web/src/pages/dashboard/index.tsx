import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router'

// ── Design tokens ──────────────────────────────────────────────────────────────
const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const ELEVATED= 'var(--bg-elevated)'
const TEXT1   = 'var(--text-primary)'
const TEXT2   = 'var(--text-secondary)'
const TEXT3   = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const RED     = 'var(--error)'
const MONO    = 'var(--font-mono)'
const SYNE    = 'var(--font-display)'
const INTER   = 'var(--font-ui)'

// ── Hex values for alpha-suffix template literals (CSS vars can't do ${X}44) ──
const BLUE_HEX   = '#3f6db0'
const GREEN_HEX  = '#4f8a55'
const AMBER_HEX  = '#c08a2c'
const RED_HEX    = '#b84a3a'
const BORDER1_HEX = '#c8c2b4'
const BORDER2_HEX = '#a09890'

// ── Data ──────────────────────────────────────────────────────────────────────
const ACTIVITY_ROWS = [
  { dot: GREEN_HEX,  agent: 'Requirements', action: 'Clustered 34 Slack signals → 6 reqs',     status: 'Pending Review', st: AMBER_HEX,  t: '2m',  cost: '$0.04' },
  { dot: BLUE_HEX,   agent: 'Build',        action: 'Opened PR #247: payment retry logic',      status: 'Merged',         st: GREEN_HEX,  t: '8m',  cost: '$0.31' },
  { dot: '#9050b0',  agent: 'Security',     action: 'Remediated CVE-2026-1234 in lodash',       status: 'Auto-fixed',     st: GREEN_HEX,  t: '12m', cost: '$0.08' },
  { dot: GREEN_HEX,  agent: 'Monitor',      action: 'Investigated CW alarm: API latency',       status: 'Root cause',     st: BLUE_HEX,   t: '1h',  cost: '$0.22' },
  { dot: RED_HEX,    agent: 'Build',        action: 'Snyk gate failed — retrying (2/3)',         status: 'Running',        st: BLUE_HEX,   t: '1h',  cost: '$0.11' },
  { dot: BLUE_HEX,   agent: 'Build',        action: 'Generated 14 unit tests for RetryService', status: 'Passed',         st: GREEN_HEX,  t: '2h',  cost: '$0.09' },
  { dot: AMBER_HEX,  agent: 'Requirements', action: 'Ingested 23 Gmail threads',                status: 'Indexed',        st: GREEN_HEX,  t: '3h',  cost: '$0.02' },
]

const APPROVALS = [
  {
    loop: 'PROD', loopColor: RED_HEX,
    title: 'Fix: NullPointerException in PaymentService.java:147',
    meta: 'incident #47 · payments-api · 8m open · 94% conf root cause',
    risk: 'HIGH', riskColor: RED_HEX,
    btns: [{ label: 'Deploy Fix', solid: true }, { label: 'Review PR' }, { label: 'Page On-Call', danger: true }],
  },
  {
    loop: 'BUILD', loopColor: BLUE_HEX,
    title: 'PR #247: Add payment retry logic',
    meta: '4 files · +225 −26 · 14 new tests · Snyk ✓ Sonar ✓',
    risk: 'MED', riskColor: AMBER_HEX,
    btns: [{ label: 'Approve & Merge', solid: true }, { label: 'Review' }, { label: 'Reject' }],
  },
  {
    loop: 'REQS', loopColor: AMBER_HEX,
    title: 'Spec: Add 2FA to checkout flow',
    meta: '18 signals: Slack(12) Jira(4) Gong(2) · 87% confidence',
    risk: 'LOW', riskColor: GREEN_HEX,
    btns: [{ label: 'Approve Spec', solid: true }, { label: 'Edit' }, { label: 'Reject' }],
  },
]

const AGENTS = [
  { dot: BLUE_HEX,  label: 'Code Agent · writing retry_service.rb · 1m 42s'    },
  { dot: BLUE_HEX,  label: 'Test Agent · running 47 specs · 23s'               },
  { dot: GREEN_HEX, label: 'Monitor Agent · idle, watching prod'                },
]

const SPARK_VALS = [12, 18, 22, 15, 28, 31, 47]
const SPARK_MAX  = Math.max(...SPARK_VALS)

// ── Helpers ───────────────────────────────────────────────────────────────────
function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const t = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
  return (
    <span style={{ fontFamily: MONO, fontSize: 12, color: TEXT3 }}>acme-platform · today · {t}</span>
  )
}

function Sparkline() {
  return (
    <svg width={52} height={28} style={{ display: 'block' }}>
      {SPARK_VALS.map((v, i) => {
        const barH = Math.max(3, (v / SPARK_MAX) * 24)
        return <rect key={i} x={i * 7 + 1} y={28 - barH} width={5} height={barH} rx={1} fill={i === SPARK_VALS.length - 1 ? BLUE_HEX : `${BLUE_HEX}44`} />
      })}
    </svg>
  )
}

function PulseDot({ color = BLUE_HEX }: { color?: string }) {
  return (
    <span className="pulse-dot" style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
  )
}

function Tag({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}44`, borderRadius: 3, padding: '2px 6px', letterSpacing: '0.06em', whiteSpace: 'nowrap' as const }}>
      {label}
    </span>
  )
}

function StatusTag({ label, color }: { label: string; color: string }) {
  return (
    <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}44`, borderRadius: 3, padding: '2px 6px', whiteSpace: 'nowrap' as const }}>
      {label}
    </span>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const navigate = useNavigate()
  const [approvals, setApprovals] = useState(APPROVALS)

  function getClickHandler(label: string, apIdx: number) {
    if (label === 'Deploy Fix') {
      return () => {
        if (window.confirm('Deploy the fix to production?')) {
          setApprovals(prev => prev.filter((_, i) => i !== apIdx))
          navigate('/monitoring')
        }
      }
    }
    if (label === 'Approve & Merge') {
      return () => {
        setApprovals(prev => prev.filter((_, i) => i !== apIdx))
      }
    }
    if (label === 'Approve Spec') {
      return () => {
        setApprovals(prev => prev.filter((_, i) => i !== apIdx))
        navigate('/requirements')
      }
    }
    if (label === 'Reject') {
      return () => setApprovals(prev => prev.filter((_, i) => i !== apIdx))
    }
    return undefined
  }

  return (
    <div style={{ padding: 24, background: BG, minHeight: '100%', fontFamily: INTER, color: TEXT1 }}>

      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontFamily: SYNE, fontSize: 26, fontWeight: 800, color: TEXT1, margin: 0, marginBottom: 4 }}>Dashboard</h1>
        <LiveClock />
      </div>

      {/* 4 metric cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        {/* Agent tasks today */}
        <div style={{ background: ELEVATED, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em', textTransform: 'uppercase' as const, marginBottom: 6 }}>Agent Tasks Today</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: TEXT1, lineHeight: 1 }}>47</span>
            <Sparkline />
          </div>
          <div style={{ fontFamily: MONO, fontSize: 10, color: GREEN }}>+12% vs yesterday</div>
        </div>

        {/* PRs awaiting review */}
        <div style={{ background: ELEVATED, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em', textTransform: 'uppercase' as const, marginBottom: 6 }}>PRs Awaiting Review</div>
          <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: TEXT1, lineHeight: 1, marginBottom: 4 }}>8</div>
          <button
            onClick={() => navigate('/build')}
            style={{ fontFamily: INTER, fontSize: 11, color: BLUE, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            review all →
          </button>
        </div>

        {/* Security gate pass rate */}
        <div style={{ background: ELEVATED, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em', textTransform: 'uppercase' as const, marginBottom: 6 }}>Security Gate Pass</div>
          <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: TEXT1, lineHeight: 1, marginBottom: 4 }}>94%</div>
          <div style={{ fontFamily: MONO, fontSize: 10, color: GREEN }}>3 CVEs auto-remediated</div>
        </div>

        {/* Production health */}
        <div style={{ background: ELEVATED, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em', textTransform: 'uppercase' as const, marginBottom: 6 }}>Production Health</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: GREEN, display: 'inline-block', flexShrink: 0, boxShadow: `0 0 6px ${GREEN_HEX}88` }} />
            <span style={{ fontFamily: MONO, fontSize: 18, fontWeight: 700, color: GREEN }}>OK</span>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>last incident: 4 days ago</div>
        </div>
      </div>

      {/* Main 2-column */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 14 }}>
        {/* LEFT — Recent Agent Activity */}
        <div style={{ background: SURFACE, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: `1px solid ${BORDER1_HEX}` }}>
            <span style={{ fontFamily: SYNE, fontSize: 14, fontWeight: 700, color: TEXT1 }}>Recent Agent Activity</span>
            <a href="/activity" style={{ fontFamily: MONO, fontSize: 10, color: BLUE, textDecoration: 'none' }}>view all →</a>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '10px 90px 1fr 90px 36px 44px', gap: 8, padding: '7px 14px', borderBottom: `1px solid ${BORDER1_HEX}55`, background: ELEVATED }}>
            {['', 'AGENT', 'ACTION', 'STATUS', 'TIME', 'COST'].map((h) => (
              <span key={h} style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em' }}>{h}</span>
            ))}
          </div>
          {ACTIVITY_ROWS.map((row) => (
            <div key={row.agent + row.t} style={{ display: 'grid', gridTemplateColumns: '10px 90px 1fr 90px 36px 44px', gap: 8, padding: '7px 14px', borderBottom: `1px solid ${BORDER1_HEX}44`, alignItems: 'center' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: row.dot, display: 'inline-block' }} />
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{row.agent}</span>
              <span style={{ fontFamily: INTER, fontSize: 12, color: TEXT2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{row.action}</span>
              <StatusTag label={row.status} color={row.st} />
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.t}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.cost}</span>
            </div>
          ))}
        </div>

        {/* RIGHT — Pending Approvals + Active Agents (single panel) */}
        <div style={{ background: SURFACE, border: `1px solid ${BORDER1_HEX}`, borderRadius: 8, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {/* Approvals header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: `1px solid ${BORDER1_HEX}` }}>
            <span style={{ fontFamily: SYNE, fontSize: 14, fontWeight: 700, color: TEXT1 }}>Pending Approvals</span>
            <Tag label={`${approvals.length} waiting`} color={AMBER_HEX} />
          </div>

          {/* Approval cards */}
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {approvals.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: TEXT3, fontFamily: MONO, fontSize: 11 }}>
                ✓ No pending approvals
              </div>
            ) : approvals.map((ap, apIdx) => (
              <div key={ap.title} style={{ borderLeft: `3px solid ${ap.loopColor}`, background: ELEVATED, border: `1px solid ${BORDER1_HEX}`, borderLeftWidth: 3, borderLeftColor: ap.loopColor, borderRadius: 4, padding: '9px 11px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                  <Tag label={ap.loop} color={ap.loopColor} />
                  <Tag label={`risk: ${ap.risk}`} color={ap.riskColor} />
                </div>
                <div style={{ fontFamily: INTER, fontSize: 12, fontWeight: 600, color: TEXT1, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{ap.title}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, marginBottom: 8 }}>{ap.meta}</div>
                <div style={{ display: 'flex', gap: 5 }}>
                  {ap.btns.map((btn) => (
                    <button
                      key={btn.label}
                      onClick={getClickHandler(btn.label, apIdx)}
                      style={{ background: btn.solid ? ap.loopColor : 'transparent', border: `1px solid ${btn.danger ? `${RED_HEX}50` : btn.solid ? ap.loopColor : BORDER2_HEX}`, borderRadius: 4, padding: '4px 10px', color: btn.solid ? '#fff' : btn.danger ? RED : TEXT2, fontFamily: INTER, fontSize: 12, fontWeight: btn.solid ? 600 : 500, cursor: 'pointer', whiteSpace: 'nowrap' as const }}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Divider + Active Agents */}
          <div style={{ borderTop: `1px dashed ${BORDER1_HEX}`, margin: '0 12px' }} />
          <div style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, color: TEXT3, letterSpacing: '0.1em', textTransform: 'uppercase' as const }}>Active Agents</span>
              <span style={{ fontFamily: MONO, fontSize: 9, color: BLUE, background: `${BLUE_HEX}18`, border: `1px solid ${BLUE_HEX}44`, borderRadius: 10, padding: '1px 8px' }}>3 running</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {AGENTS.map((ag) => (
                <div key={ag.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PulseDot color={ag.dot} />
                  <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT2 }}>{ag.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Auto-resolved footer */}
          <div style={{ borderTop: `1px dashed ${BORDER1_HEX}`, margin: '0 12px' }} />
          <div style={{ padding: '8px 12px 12px' }}>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 5 }}>Recent — auto-resolved · no action needed</div>
            {['✓ CVE-2026-1234 patched (Security)', '✓ Fix deployed: incident #46 (Monitor)', '✓ 3 stale dependency PRs auto-merged'].map((s) => (
              <div key={s.slice(0, 20)} style={{ fontFamily: MONO, fontSize: 10, color: GREEN, lineHeight: 1.8 }}>{s}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
