import { useState } from 'react'
import {
  RefreshCw,
  Settings,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
} from 'lucide-react'

// ── Design tokens ─────────────────────────────────────────────────────────────
const BG_PRIMARY   = '#07080F'
const BG_ELEVATED  = '#111320'
const BG_HOVER     = '#161928'
const BORDER_SUBTLE  = '#1C1E30'
const BORDER_DEFAULT = '#252840'
const BRAND_PRIMARY  = '#2563EB'
const SUCCESS        = '#22C55E'
const WARNING        = '#F59E0B'
const WARNING_BG     = '#1C1105'
const ERROR          = '#EF4444'
const ERROR_BG       = '#1C0505'
const TEXT_PRIMARY   = '#E2E8F0'
const TEXT_SECONDARY = '#94A3B8'
const TEXT_MUTED     = '#5A6080'

const MONO = "'IBM Plex Mono', monospace"
const UI   = "'Inter', sans-serif"
const DISP = "'Syne', sans-serif"

// ── Mock data ─────────────────────────────────────────────────────────────────

interface SignalSource {
  name: string
  status: 'connected' | 'needs_auth' | 'disconnected'
  count: string
  unit: string
  lastSeen: string
}

const SIGNAL_SOURCES: SignalSource[] = [
  { name: 'Slack',         status: 'connected',  count: '247', unit: 'messages', lastSeen: '2m ago'  },
  { name: 'Jira',          status: 'connected',  count: '34',  unit: 'issues',   lastSeen: '5m ago'  },
  { name: 'Notion',        status: 'connected',  count: '12',  unit: 'pages',    lastSeen: '1h ago'  },
  { name: 'GitHub Issues', status: 'connected',  count: '8',   unit: 'issues',   lastSeen: '15m ago' },
  { name: 'Gong',          status: 'needs_auth', count: '—',   unit: '',         lastSeen: '—'       },
  { name: 'Gmail',         status: 'connected',  count: '23',  unit: 'threads',  lastSeen: '30m ago' },
]

interface SignalCluster {
  id: string
  name: string
  signalCount: number
  sources: { name: string; count: number; color: string }[]
  confidence: number
  spec: ClusterSpec
}

interface ClusterSpec {
  status: string
  confidence: number
  signals: number
  generatedAgo: string
  problemStatement: string
  proposedSolution: string
  acceptanceCriteria: string[]
  openQuestions: string[]
}

const SIGNAL_CLUSTERS: SignalCluster[] = [
  {
    id: 'cl_01',
    name: 'Payment Flow Issues',
    signalCount: 18,
    sources: [
      { name: 'Slack',  count: 12, color: '#A78BFA' },
      { name: 'Jira',   count: 4,  color: '#60A5FA' },
      { name: 'Gong',   count: 2,  color: '#FB923C' },
    ],
    confidence: 87,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 87,
      signals: 18,
      generatedAgo: '3 minutes ago',
      problemStatement:
        'Users encounter hard failures when payments decline during checkout. The current implementation shows a generic error page with no retry mechanism, causing drop-offs even for temporary network or processor issues. 12 Slack messages and 4 Jira tickets reference payment failures directly, and 2 Gong call recordings contain customer complaints about lost orders due to single-attempt payment logic.',
      proposedSolution:
        'Implement an exponential-backoff retry system for payment processing that retries up to 3 times with delays of 2s, 5s, and 10s. Show a "Retrying payment…" status indicator during retries rather than an error page. Log all retry attempts to Datadog with structured metadata. Use idempotency keys to prevent duplicate charges across retries.',
      acceptanceCriteria: [
        'Payment retry attempts up to 3× with exponential backoff (2s / 5s / 10s)',
        'User sees "Retrying payment…" status, not error page during retries',
        'Failed retry logged to Datadog with customer_id + order_id + attempt number',
        'Retry logic does not trigger duplicate charges (idempotency key per checkout session)',
        'Successful retry clears error state and continues to confirmation page',
        'Max retry window configurable via environment variable (default: 17s total)',
      ],
      openQuestions: [
        'What is the max acceptable retry window? (2s / 5s / 10s delays = 17s total — OK with product?)',
        'Should retry apply to all payment methods or card-only? (PayPal/Apple Pay have own retry semantics)',
      ],
    },
  },
  {
    id: 'cl_02',
    name: 'Mobile Performance',
    signalCount: 11,
    sources: [
      { name: 'Jira',   count: 8, color: '#60A5FA' },
      { name: 'GitHub', count: 3, color: '#34D399' },
    ],
    confidence: 79,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 79,
      signals: 11,
      generatedAgo: '18 minutes ago',
      problemStatement:
        'Mobile users report slow initial load times (avg 6.2s TTI on 4G) and janky scrolling in the product listing page. 8 Jira tickets track specific performance regressions introduced in v2.14, and 3 GitHub issues reference bundle size growth after adding the analytics SDK.',
      proposedSolution:
        'Code-split the analytics SDK into a deferred chunk, implement virtual scrolling for product lists exceeding 50 items, and add resource hints (preconnect, prefetch) for critical API endpoints. Target sub-3s TTI on mid-range devices.',
      acceptanceCriteria: [
        'TTI on Moto G5 (emulated 4G) < 3s for product listing page',
        'Analytics SDK loaded deferred — not in critical path',
        'Product list with 200+ items uses virtual scrolling (react-window)',
        'Lighthouse performance score ≥ 85 on mobile preset',
        'Bundle size for main chunk ≤ 180KB gzipped',
      ],
      openQuestions: [
        'Which analytics events are required on initial load vs. deferred?',
        'Do we have a budget for a performance monitoring tool (e.g., SpeedCurve)?',
      ],
    },
  },
  {
    id: 'cl_03',
    name: '2FA / Auth Requests',
    signalCount: 9,
    sources: [
      { name: 'Slack',  count: 7, color: '#A78BFA' },
      { name: 'Notion', count: 2, color: '#9CA3AF' },
    ],
    confidence: 91,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 91,
      signals: 9,
      generatedAgo: '1 hour ago',
      problemStatement:
        'Multiple stakeholders have requested two-factor authentication for the checkout flow specifically, not just admin accounts. 7 Slack messages from the security and product channels reference this, and 2 Notion pages in the security roadmap document it as a Q2 requirement.',
      proposedSolution:
        'Add optional TOTP-based 2FA prompt during checkout for high-value orders (>$500) or when the shipping address differs from the account address. Use the existing TOTP infrastructure from the admin MFA feature. Allow users to trust a device for 30 days.',
      acceptanceCriteria: [
        '2FA prompt triggered for orders > $500 or new shipping address',
        'Existing TOTP infrastructure reused — no new authenticator app required',
        'Device trust persists for 30 days via secure httpOnly cookie',
        'Skip 2FA option available for orders < $50 with saved payment method',
        'Fallback to email OTP if authenticator app unavailable',
      ],
      openQuestions: [
        'What is the exact threshold for "high-value" order? ($200 / $500 / $1000?)',
        'Should 2FA be mandatory or opt-in for standard users vs. enterprise accounts?',
      ],
    },
  },
  {
    id: 'cl_04',
    name: 'API Rate Limiting',
    signalCount: 7,
    sources: [
      { name: 'Jira',   count: 5, color: '#60A5FA' },
      { name: 'GitHub', count: 2, color: '#34D399' },
    ],
    confidence: 83,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 83,
      signals: 7,
      generatedAgo: '2 hours ago',
      problemStatement:
        'Public API endpoints have no rate limiting, enabling abuse and causing uneven resource utilization. 5 Jira tickets track abuse incidents and 2 GitHub issues reference missing rate-limit headers in API responses.',
      proposedSolution:
        'Implement Redis sliding-window rate limiting: 1000 req/min per IP for unauthenticated, 5000 req/min per auth token. Return standard 429 responses with Retry-After and X-RateLimit-* headers. Exempt internal service-to-service calls via shared secret.',
      acceptanceCriteria: [
        'Rate limit: 1000 req/min per IP (unauthenticated)',
        'Rate limit: 5000 req/min per auth token (authenticated)',
        '429 response with Retry-After and X-RateLimit-Remaining headers',
        'Redis sliding-window algorithm (not fixed window)',
        'Internal service calls bypass rate limiting via X-Internal-Key header',
        'Rate limit events logged to Datadog for alerting',
      ],
      openQuestions: [
        'Should rate limits be configurable per endpoint or global only?',
        'What is the burst allowance? (e.g., 2× for 10s before throttling)',
      ],
    },
  },
  {
    id: 'cl_05',
    name: 'Dashboard Export',
    signalCount: 4,
    sources: [
      { name: 'Slack', count: 3, color: '#A78BFA' },
      { name: 'Jira',  count: 1, color: '#60A5FA' },
    ],
    confidence: 72,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 72,
      signals: 4,
      generatedAgo: '4 hours ago',
      problemStatement:
        'Users cannot export dashboard data for offline reporting. 3 Slack messages from customer success and 1 Jira ticket from a key account request CSV and Excel export from all data grid views.',
      proposedSolution:
        'Add Export CSV and Export XLSX buttons to all DataTable components. Generate files client-side using the existing SheetJS dependency. Include all visible columns in the export, respecting current filter/sort state.',
      acceptanceCriteria: [
        'Export CSV and Export XLSX available on all DataTable instances',
        'Export respects current filter and sort state',
        'File names include table name + timestamp (e.g., tasks-2026-05-10.csv)',
        'Export of 10,000+ rows completes in < 3s (web worker offload)',
        'Column headers match display labels, not internal keys',
      ],
      openQuestions: [
        'Should export include hidden columns or only visible ones?',
        'Do we need server-side export for datasets > 100K rows?',
      ],
    },
  },
  {
    id: 'cl_06',
    name: 'Onboarding Flow',
    signalCount: 3,
    sources: [
      { name: 'Gong', count: 3, color: '#FB923C' },
    ],
    confidence: 65,
    spec: {
      status: 'DRAFT — Pending Review',
      confidence: 65,
      signals: 3,
      generatedAgo: '6 hours ago',
      problemStatement:
        'Sales calls reveal that trial users struggle with the initial setup flow. 3 Gong recordings from the past week contain customer confusion about connecting their first data source and understanding the agent loop concept.',
      proposedSolution:
        'Redesign the onboarding wizard to include an interactive product tour, pre-populated demo project, and a checklist-based "Quick Win" flow that walks users through their first automated task end-to-end.',
      acceptanceCriteria: [
        'Interactive product tour covers: Dashboard, Requirements, Build Loop, Monitoring',
        'Demo project pre-loaded for all new accounts (deletable, non-billable)',
        'Quick Win checklist: Connect source → Review spec → Approve build → Merge PR',
        'Onboarding completion tracked via analytics event',
        'Skip option available at every step',
      ],
      openQuestions: [
        'Should the demo project run real agent tasks or use pre-recorded responses?',
        'What is the target activation metric (time to first approved PR)?',
      ],
    },
  },
]

// ── Source row ────────────────────────────────────────────────────────────────

function sourceInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
}

function sourceInitialColor(name: string) {
  const colors: Record<string, { bg: string; text: string }> = {
    Slack:          { bg: '#4A154B', text: '#A78BFA' },
    Jira:           { bg: '#0052CC22', text: '#60A5FA' },
    Notion:         { bg: '#1F2937', text: '#9CA3AF' },
    'GitHub Issues':{ bg: '#064E3B', text: '#34D399' },
    Gong:           { bg: '#431407', text: '#FB923C' },
    Gmail:          { bg: '#450A0A', text: '#F87171' },
  }
  return colors[name] ?? { bg: '#1F2937', text: '#9CA3AF' }
}

function SourceRow({ source }: { source: SignalSource }) {
  const ic = sourceInitialColor(source.name)
  return (
    <div
      style={{
        display:       'flex',
        alignItems:    'center',
        gap:           10,
        padding:       '8px 0',
        borderBottom:  `1px solid ${BORDER_SUBTLE}`,
      }}
    >
      {/* Initials badge */}
      <div
        style={{
          width:          28,
          height:         28,
          borderRadius:   6,
          background:     ic.bg,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          fontFamily:     MONO,
          fontSize:       9,
          fontWeight:     700,
          color:          ic.text,
          flexShrink:     0,
          letterSpacing:  '0.04em',
        }}
      >
        {sourceInitials(source.name)}
      </div>

      {/* Name */}
      <span style={{ fontFamily: UI, fontSize: 12, color: TEXT_PRIMARY, flex: 1, minWidth: 0 }}>
        {source.name}
      </span>

      {/* Status */}
      {source.status === 'connected' && (
        <CheckCircle2 size={12} color={SUCCESS} style={{ flexShrink: 0 }} />
      )}
      {source.status === 'needs_auth' && (
        <AlertTriangle size={12} color={WARNING} style={{ flexShrink: 0 }} />
      )}
      {source.status === 'disconnected' && (
        <XCircle size={12} color={ERROR} style={{ flexShrink: 0 }} />
      )}

      {/* Count */}
      <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT_SECONDARY, flexShrink: 0, width: 60, textAlign: 'right' }}>
        {source.count !== '—' ? `${source.count} ${source.unit}` : (
          <span style={{ color: WARNING, fontSize: 9 }}>Needs auth</span>
        )}
      </span>

      {/* Last seen */}
      <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT_MUTED, flexShrink: 0, width: 52, textAlign: 'right' }}>
        {source.lastSeen}
      </span>
    </div>
  )
}

// ── Cluster row ───────────────────────────────────────────────────────────────

function ClusterRow({
  cluster,
  selected,
  onClick,
}: {
  cluster: SignalCluster
  selected: boolean
  onClick: () => void
}) {
  const [hov, setHov] = useState(false)
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding:      '10px 12px',
        borderRadius: 6,
        background:   selected ? '#0D0F1F' : hov ? BG_HOVER : 'transparent',
        borderLeft:   selected ? `2px solid ${BRAND_PRIMARY}` : '2px solid transparent',
        cursor:       'pointer',
        transition:   'background 0.12s, border-color 0.12s',
        marginBottom: 2,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontFamily: UI, fontSize: 13, fontWeight: 600, color: selected ? TEXT_PRIMARY : TEXT_SECONDARY }}>
          {cluster.name}
        </span>
        <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: BRAND_PRIMARY }}>
          {cluster.signalCount}
        </span>
      </div>

      {/* Source tags */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
        {cluster.sources.map((s) => (
          <span
            key={s.name}
            style={{
              fontFamily:   MONO,
              fontSize:     9,
              color:        s.color,
              background:   `${s.color}18`,
              border:       `1px solid ${s.color}40`,
              borderRadius: 3,
              padding:      '1px 5px',
            }}
          >
            {s.name}({s.count})
          </span>
        ))}
      </div>

      {/* Confidence bar */}
      <div>
        <div
          style={{
            height:       3,
            background:   BORDER_SUBTLE,
            borderRadius: 2,
            overflow:     'hidden',
          }}
        >
          <div
            style={{
              height:       '100%',
              width:        `${cluster.confidence}%`,
              background:   cluster.confidence >= 85 ? SUCCESS : cluster.confidence >= 70 ? BRAND_PRIMARY : WARNING,
              borderRadius: 2,
              transition:   'width 0.4s ease',
            }}
          />
        </div>
        <span style={{ fontFamily: MONO, fontSize: 9, color: TEXT_MUTED, marginTop: 2, display: 'block' }}>
          {cluster.confidence}% confidence
        </span>
      </div>
    </div>
  )
}

// ── Spec panel ────────────────────────────────────────────────────────────────

function SpecPanel({ cluster }: { cluster: SignalCluster }) {
  const spec = cluster.spec
  const [checked, setChecked] = useState<Record<number, boolean>>({})

  function toggleCheck(idx: number) {
    setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  const SPEC_SECTION: React.CSSProperties = {
    fontFamily:    MONO,
    fontSize:      10,
    letterSpacing: '0.12em',
    textTransform: 'uppercase' as const,
    color:         TEXT_MUTED,
    margin:        '0 0 8px',
  }

  const SPEC_TEXT: React.CSSProperties = {
    fontSize:   14,
    fontFamily: UI,
    color:      TEXT_PRIMARY,
    lineHeight: 1.6,
    margin:     0,
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Spec header */}
      <div style={{ marginBottom: 20, paddingBottom: 16, borderBottom: `1px solid ${BORDER_SUBTLE}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <h2
            style={{
              fontFamily: DISP,
              fontSize:   20,
              fontWeight: 800,
              color:      TEXT_PRIMARY,
              margin:     0,
            }}
          >
            {cluster.name}
          </h2>
          {/* Status badge */}
          <span
            style={{
              fontFamily:   MONO,
              fontSize:     9,
              fontWeight:   600,
              color:        WARNING,
              background:   WARNING_BG,
              border:       '1px solid #78350F',
              borderRadius: 3,
              padding:      '3px 7px',
              letterSpacing:'0.06em',
            }}
          >
            {spec.status}
          </span>
        </div>
        <p style={{ fontFamily: MONO, fontSize: 11, color: TEXT_MUTED, margin: 0 }}>
          Confidence: {spec.confidence}% &nbsp;·&nbsp; {spec.signals} signals &nbsp;·&nbsp; Generated {spec.generatedAgo}
        </p>
      </div>

      {/* Scrollable spec body */}
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
        {/* Problem Statement */}
        <section style={{ marginBottom: 20 }}>
          <p style={SPEC_SECTION}>Problem Statement</p>
          <p style={SPEC_TEXT}>{spec.problemStatement}</p>
        </section>

        {/* Proposed Solution */}
        <section style={{ marginBottom: 20 }}>
          <p style={SPEC_SECTION}>Proposed Solution</p>
          <p style={SPEC_TEXT}>{spec.proposedSolution}</p>
        </section>

        {/* Acceptance Criteria */}
        <section style={{ marginBottom: 20 }}>
          <p style={SPEC_SECTION}>Acceptance Criteria</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {spec.acceptanceCriteria.map((criterion, idx) => (
              <label
                key={idx}
                style={{
                  display:   'flex',
                  gap:       10,
                  alignItems:'flex-start',
                  cursor:    'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={!!checked[idx]}
                  onChange={() => toggleCheck(idx)}
                  style={{
                    marginTop:   3,
                    accentColor: BRAND_PRIMARY,
                    flexShrink:  0,
                    cursor:      'pointer',
                  }}
                />
                <span
                  style={{
                    fontFamily:      UI,
                    fontSize:        13,
                    color:           checked[idx] ? TEXT_MUTED : TEXT_PRIMARY,
                    lineHeight:      1.5,
                    textDecoration:  checked[idx] ? 'line-through' : 'none',
                    transition:      'color 0.15s',
                  }}
                >
                  {criterion}
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* Open Questions */}
        <section style={{ marginBottom: 20 }}>
          <p style={SPEC_SECTION}>Open Questions</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {spec.openQuestions.map((q, idx) => (
              <div
                key={idx}
                style={{
                  background:  WARNING_BG,
                  border:      `1px solid #78350F`,
                  borderLeft:  `3px solid ${WARNING}`,
                  borderRadius: 4,
                  padding:     '8px 12px',
                  display:     'flex',
                  gap:         8,
                  alignItems:  'flex-start',
                }}
              >
                <span style={{ color: WARNING, fontFamily: MONO, fontSize: 13, flexShrink: 0, marginTop: 1 }}>?</span>
                <span style={{ fontFamily: UI, fontSize: 13, color: TEXT_PRIMARY, lineHeight: 1.5 }}>{q}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Linked signals */}
        <section style={{ marginBottom: 24 }}>
          <p style={SPEC_SECTION}>Linked Signals</p>
          <button
            style={{
              display:     'inline-flex',
              alignItems:  'center',
              gap:         6,
              fontFamily:  MONO,
              fontSize:    12,
              color:       BRAND_PRIMARY,
              background:  'none',
              border:      'none',
              padding:     0,
              cursor:      'pointer',
              textDecoration:'underline',
              textUnderlineOffset: 3,
            }}
          >
            View {cluster.signalCount} source signals <ExternalLink size={11} />
          </button>
        </section>
      </div>

      {/* Action bar */}
      <div
        style={{
          paddingTop:   14,
          borderTop:    `1px solid ${BORDER_SUBTLE}`,
          display:      'flex',
          gap:          8,
          flexWrap:     'wrap',
          alignItems:   'center',
        }}
      >
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     11,
            fontWeight:   700,
            color:        '#fff',
            background:   BRAND_PRIMARY,
            border:       'none',
            borderRadius: 5,
            padding:      '8px 16px',
            cursor:       'pointer',
            letterSpacing:'0.02em',
          }}
        >
          Approve Spec — Create Ticket
        </button>
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     11,
            color:        TEXT_SECONDARY,
            background:   'transparent',
            border:       `1px solid ${BORDER_DEFAULT}`,
            borderRadius: 5,
            padding:      '8px 14px',
            cursor:       'pointer',
          }}
        >
          Edit
        </button>
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     11,
            color:        ERROR,
            background:   'transparent',
            border:       `1px solid ${ERROR_BG}`,
            borderRadius: 5,
            padding:      '8px 14px',
            cursor:       'pointer',
          }}
        >
          Reject
        </button>
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     11,
            color:        TEXT_SECONDARY,
            background:   'transparent',
            border:       `1px solid ${BORDER_DEFAULT}`,
            borderRadius: 5,
            padding:      '8px 14px',
            cursor:       'pointer',
          }}
        >
          Request Clarification
        </button>
      </div>
    </div>
  )
}

// ── Requirements Page ─────────────────────────────────────────────────────────

export default function RequirementsPage() {
  const [selectedCluster, setSelectedCluster] = useState<SignalCluster>(SIGNAL_CLUSTERS[0])

  return (
    <div
      style={{
        padding:    24,
        maxWidth:   1440,
        fontFamily: UI,
        background: BG_PRIMARY,
        minHeight:  '100%',
      }}
    >
      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontFamily: DISP, fontSize: 24, fontWeight: 800, color: TEXT_PRIMARY, margin: 0 }}>
            Requirements
          </h1>
          <p style={{ fontFamily: MONO, fontSize: 12, color: TEXT_MUTED, margin: '6px 0 0' }}>
            47 signals ingested from 6 sources in the last 24 hours
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            style={{
              display:      'inline-flex',
              alignItems:   'center',
              gap:          6,
              fontFamily:   MONO,
              fontSize:     11,
              color:        TEXT_SECONDARY,
              background:   'transparent',
              border:       `1px solid ${BORDER_DEFAULT}`,
              borderRadius: 5,
              padding:      '7px 14px',
              cursor:       'pointer',
            }}
          >
            <RefreshCw size={12} />
            Scan Now
          </button>
          <button
            style={{
              display:      'inline-flex',
              alignItems:   'center',
              gap:          6,
              fontFamily:   MONO,
              fontSize:     11,
              color:        TEXT_SECONDARY,
              background:   'transparent',
              border:       `1px solid ${BORDER_DEFAULT}`,
              borderRadius: 5,
              padding:      '7px 14px',
              cursor:       'pointer',
            }}
          >
            <Settings size={12} />
            Configure Sources
          </button>
        </div>
      </div>

      {/* ── 35 / 65 split ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '35% 65%', gap: 20, alignItems: 'start' }}>
        {/* LEFT PANEL */}
        <div>
          {/* Signal Sources */}
          <div
            style={{
              background:   BG_ELEVATED,
              border:       `1px solid ${BORDER_SUBTLE}`,
              borderRadius: 8,
              padding:      '16px 16px 8px',
              marginBottom: 16,
              boxShadow:    '0 1px 3px rgba(0,0,0,0.4)',
            }}
          >
            <p
              style={{
                fontFamily:    MONO,
                fontSize:      10,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color:         TEXT_MUTED,
                margin:        '0 0 12px',
              }}
            >
              Signal Sources
            </p>

            {SIGNAL_SOURCES.map((src) => (
              <SourceRow key={src.name} source={src} />
            ))}
          </div>

          {/* Signal Clusters */}
          <div
            style={{
              background:   BG_ELEVATED,
              border:       `1px solid ${BORDER_SUBTLE}`,
              borderRadius: 8,
              padding:      '16px 12px 12px',
              boxShadow:    '0 1px 3px rgba(0,0,0,0.4)',
            }}
          >
            <p
              style={{
                fontFamily:    MONO,
                fontSize:      10,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color:         TEXT_MUTED,
                margin:        '0 0 10px 4px',
              }}
            >
              Signal Clusters
            </p>

            {SIGNAL_CLUSTERS.map((cluster) => (
              <ClusterRow
                key={cluster.id}
                cluster={cluster}
                selected={selectedCluster.id === cluster.id}
                onClick={() => setSelectedCluster(cluster)}
              />
            ))}
          </div>
        </div>

        {/* RIGHT PANEL — Generated Specification */}
        <div
          style={{
            background:   BG_ELEVATED,
            border:       `1px solid ${BORDER_SUBTLE}`,
            borderRadius: 8,
            padding:      '20px 24px',
            boxShadow:    '0 1px 3px rgba(0,0,0,0.4)',
            minHeight:    600,
            display:      'flex',
            flexDirection:'column',
          }}
        >
          <SpecPanel key={selectedCluster.id} cluster={selectedCluster} />
        </div>
      </div>
    </div>
  )
}
