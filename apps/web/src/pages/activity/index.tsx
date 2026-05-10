import { useState } from 'react'

// ── Design tokens (CSS variables) ─────────────────────────────────────────────
const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const ELEVATED= 'var(--bg-elevated)'
const BORDER1 = 'var(--border-subtle)'
const BORDER2 = 'var(--border-default)'
const TEXT1   = 'var(--text-primary)'
const TEXT2   = 'var(--text-secondary)'
const TEXT3   = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const AMBER   = 'var(--warning)'
const RED     = 'var(--error)'
const PURPLE  = 'var(--agent-security)'
const MONO    = "'IBM Plex Mono', monospace"
const SYNE    = "'Syne', sans-serif"
const INTER   = "'Inter', sans-serif"

// ── Types ─────────────────────────────────────────────────────────────────────
type ActivityView = 'table' | 'timeline' | 'detail'
type LoopTone = 'info' | 'warn' | 'ok' | 'agent'
type StatusTone = 'ok' | 'warn' | 'err'

interface DetailFile { op: 'read' | 'write'; file: string }

interface Row {
  time: string; loop: string; loopTone: LoopTone; agent: string
  action: string; status: string; statusTone: StatusTone; cost: string; dur: string
  reasoning?: string[]
  files?: DetailFile[]
  inputTokens?: number
  outputTokens?: number
}

// ── Data ──────────────────────────────────────────────────────────────────────
const ROWS: Row[] = [
  {
    time: '14:23:01', loop: 'BUILD', loopTone: 'info',  agent: 'Code',     action: 'Wrote RetryService.rb (+89 lines)',  status: 'done',   statusTone: 'ok',   cost: '$0.12', dur: '1m 42s',
    reasoning: [
      'read PaymentService.rb · located retry hook at line 89',
      'read PaymentClient.rb interface',
      'checked PLATFORM.md → "no breaking iface changes"',
      'drafted class · MAX_ATTEMPTS = 3, exp backoff',
      'self-checked vs convention "use Sidekiq for async"',
      'wrote 89 lines · saved to retry_service.rb',
    ],
    files: [
      { op: 'read',  file: 'PaymentService.rb' },
      { op: 'read',  file: 'PaymentClient.rb' },
      { op: 'read',  file: 'PLATFORM.md' },
      { op: 'write', file: 'retry_service.rb (+89)' },
    ],
    inputTokens: 4231, outputTokens: 1894,
  },
  {
    time: '14:21:19', loop: 'BUILD', loopTone: 'info',  agent: 'Security', action: 'Snyk scan — 0 CVEs',                 status: 'done',   statusTone: 'ok',   cost: '$0.02', dur: '23s',
    reasoning: [
      'Snyk scan detected 0 new vulnerabilities.',
      'Retrying because previous scan timed out at 28s.',
      'Second attempt completed in 23s — all clear.',
    ],
    files: [
      { op: 'read',  file: 'package-lock.json' },
      { op: 'read',  file: 'src/deps.ts' },
    ],
    inputTokens: 892, outputTokens: 234,
  },
  {
    time: '14:20:54', loop: 'BUILD', loopTone: 'info',  agent: 'Test',     action: 'Generated 14 unit tests · all pass', status: 'done',   statusTone: 'ok',   cost: '$0.09', dur: '1m 5s',
    reasoning: [
      'Read RetryService.rb to understand interface.',
      'Identified 14 edge cases: max retries, backoff interval, idempotency key collision.',
      'Generated RSpec tests for each edge case.',
      'Ran tests locally — all 14 pass.',
    ],
    files: [
      { op: 'read',  file: 'retry_service.rb' },
      { op: 'write', file: 'spec/retry_service_spec.rb (+92)' },
    ],
    inputTokens: 2105, outputTokens: 988,
  },
  {
    time: '14:18:12', loop: 'REQS',  loopTone: 'warn',  agent: 'Req.',     action: 'Clustered 18 signals → 1 spec',      status: 'review', statusTone: 'warn', cost: '$0.04', dur: '2m 31s',
    reasoning: [
      'Ingested 18 Slack signals tagged #payment-retry.',
      'Clustered using semantic similarity — 3 themes emerged.',
      'Dominant theme: "retry on transient 503 errors".',
      'Drafted spec: payment_retry.yaml · awaiting human review.',
    ],
    files: [
      { op: 'read',  file: 'signals/slack_batch_42.json' },
      { op: 'write', file: 'specs/payment_retry.yaml' },
    ],
    inputTokens: 1540, outputTokens: 620,
  },
  {
    time: '14:06:44', loop: 'PROD',  loopTone: 'ok',    agent: 'Monitor',  action: 'Investigated CW alarm #47',          status: 'done',   statusTone: 'ok',   cost: '$0.22', dur: '4m 12s',
    reasoning: [
      'CloudWatch alarm fired: p99 latency > 2s on /orders.',
      'Queried X-Ray traces for the alarm window.',
      'Root cause: N+1 query on orders.user_id — missing index.',
      'Proposed fix: add index migration.',
    ],
    files: [
      { op: 'read',  file: 'cloudwatch/alarm_47.json' },
      { op: 'read',  file: 'src/controllers/orders_controller.rb' },
    ],
    inputTokens: 3812, outputTokens: 1420,
  },
  {
    time: '13:54:21', loop: 'PROD',  loopTone: 'ok',    agent: 'Monitor',  action: 'Deployed fix · incident #46',        status: 'done',   statusTone: 'ok',   cost: '$0.08', dur: '45s',
    reasoning: [
      'Applied migration 20260510_add_index.sql to production.',
      'Confirmed p99 latency dropped to 180ms post-deploy.',
      'Closed incident #46.',
    ],
    files: [
      { op: 'read',  file: 'migrations/20260510_add_index.sql' },
      { op: 'write', file: 'deploy/prod_run_log.txt' },
    ],
    inputTokens: 1022, outputTokens: 310,
  },
  {
    time: '13:52:08', loop: 'PROD',  loopTone: 'ok',    agent: 'Security', action: 'Snyk on incident fix · pass',        status: 'done',   statusTone: 'ok',   cost: '$0.02', dur: '18s',
    reasoning: [
      'Scanned incident fix diff for new vulnerabilities.',
      'Migration file is SQL-only, no new deps introduced.',
      'Scan passed — 0 CVEs.',
    ],
    files: [
      { op: 'read',  file: 'migrations/20260510_add_index.sql' },
    ],
    inputTokens: 610, outputTokens: 140,
  },
  {
    time: '13:47:33', loop: 'BUILD', loopTone: 'info',  agent: 'Code',     action: 'Fix attempt 1/3 · Snyk failed',      status: 'retry',  statusTone: 'err',  cost: '$0.09', dur: '1m 22s',
    reasoning: [
      'First fix attempt for CVE-2026-1234 in lodash.',
      'Upgraded lodash to 4.17.22 — Snyk re-scan failed.',
      'Snyk reports indirect dep still pinned to vulnerable version.',
      'Scheduling retry attempt 2/3.',
    ],
    files: [
      { op: 'read',  file: 'package.json' },
      { op: 'write', file: 'package.json (lodash bump)' },
    ],
    inputTokens: 1380, outputTokens: 540,
  },
  {
    time: '13:14:02', loop: 'BUILD', loopTone: 'agent', agent: 'Security', action: 'Patched CVE-2026-1234 (lodash)',      status: 'done',   statusTone: 'ok',   cost: '$0.08', dur: '38s',
    reasoning: [
      'Identified CVE-2026-1234 in lodash 4.17.20.',
      'Bumped lodash to 4.17.22 and resolved transitive dep.',
      'Snyk scan passed — vulnerability remediated.',
    ],
    files: [
      { op: 'read',  file: 'package-lock.json' },
      { op: 'write', file: 'package.json' },
      { op: 'write', file: 'package-lock.json' },
    ],
    inputTokens: 980, outputTokens: 290,
  },
  {
    time: '12:52:18', loop: 'REQS',  loopTone: 'warn',  agent: 'Req.',     action: 'Ingested 23 Gmail threads',          status: 'done',   statusTone: 'ok',   cost: '$0.02', dur: '12s',
    reasoning: [
      'Pulled 23 Gmail threads labeled "product-feedback".',
      'Extracted structured signals: feature requests, pain points.',
      'Stored 23 signals in signals/gmail_batch_41.json.',
    ],
    files: [
      { op: 'write', file: 'signals/gmail_batch_41.json (+23)' },
    ],
    inputTokens: 740, outputTokens: 180,
  },
  {
    time: '12:30:55', loop: 'BUILD', loopTone: 'info',  agent: 'Test',     action: 'Coverage report · 84%',              status: 'done',   statusTone: 'ok',   cost: '$0.01', dur: '9s',
    reasoning: [
      'Ran SimpleCov across full test suite.',
      'Overall coverage: 84% (target: 80%).',
      'Lowest coverage: PaymentClient.rb at 61% — flagged for follow-up.',
    ],
    files: [
      { op: 'read',  file: 'coverage/index.html' },
      { op: 'write', file: 'coverage/summary.json' },
    ],
    inputTokens: 420, outputTokens: 98,
  },
  {
    time: '12:08:11', loop: 'PROD',  loopTone: 'ok',    agent: 'Monitor',  action: 'Anomaly check · /orders ok',         status: 'done',   statusTone: 'ok',   cost: '$0.03', dur: '21s',
    reasoning: [
      'Scheduled anomaly check for /orders endpoint.',
      'p50: 42ms, p99: 310ms — within normal bounds.',
      'Error rate: 0.02% — below 0.1% threshold.',
      'All clear, no action required.',
    ],
    files: [
      { op: 'read',  file: 'cloudwatch/metrics_orders.json' },
    ],
    inputTokens: 560, outputTokens: 120,
  },
]

// ── Token colors ──────────────────────────────────────────────────────────────
const LOOP_COLOR: Record<LoopTone, string> = { info: BLUE, warn: AMBER, ok: GREEN, agent: PURPLE }

function loopStyle(tone: LoopTone) {
  const c = LOOP_COLOR[tone]
  return { fontFamily: MONO, fontSize: 9, fontWeight: 600, color: c, background: `${c}18`, border: `1px solid ${c}44`, borderRadius: 3, padding: '1px 6px', letterSpacing: '0.06em', whiteSpace: 'nowrap' as const, display: 'inline-block' }
}

const STATUS_COLOR: Record<StatusTone, string> = { ok: GREEN, warn: AMBER, err: RED }

function statusStyle(tone: StatusTone) {
  const c = STATUS_COLOR[tone]
  return { fontFamily: MONO, fontSize: 9, fontWeight: 600, color: c, background: `${c}18`, border: `1px solid ${c}44`, borderRadius: 3, padding: '1px 6px', letterSpacing: '0.04em', whiteSpace: 'nowrap' as const, display: 'inline-block' }
}

function dotColor(tone: LoopTone | 'err') {
  const m: Record<string, string> = { info: BLUE, warn: AMBER, ok: GREEN, agent: PURPLE, err: RED }
  return m[tone] ?? TEXT3
}

// ── Shared components ─────────────────────────────────────────────────────────
function FilterPill({ label, active, onClick }: { label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} style={{
      background: active ? 'rgba(63, 109, 176, 0.12)' : ELEVATED,
      border: active ? '1px solid rgba(63, 109, 176, 0.35)' : `1px solid ${BORDER2}`,
      borderRadius: 4, padding: '4px 10px', fontSize: 11,
      color: active ? BLUE : TEXT2,
      fontWeight: active ? 600 : 400,
      cursor: 'pointer', fontFamily: MONO, whiteSpace: 'nowrap' as const,
    }}>
      {label}
    </button>
  )
}

function ViewTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{ background: active ? ELEVATED : 'transparent', border: `1px solid ${active ? BORDER2 : 'transparent'}`, borderRadius: 4, padding: '5px 12px', fontFamily: MONO, fontSize: 11, fontWeight: active ? 600 : 400, color: active ? TEXT1 : TEXT3, cursor: 'pointer', whiteSpace: 'nowrap' as const }}>
      {children}
    </button>
  )
}

// ── Table View ────────────────────────────────────────────────────────────────
function TableView({ rows, onRowClick }: { rows: Row[]; onRowClick: (idx: number) => void }) {
  const COL = '130px 70px 110px 1fr 80px 50px 60px'
  return (
    <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: COL, gap: 6, background: ELEVATED, padding: '7px 10px', borderBottom: `1px solid ${BORDER1}` }}>
        {['TIME ↓', 'LOOP', 'AGENT', 'ACTION', 'STATUS', 'COST', 'DUR'].map((h) => (
          <span key={h} style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.06em', textTransform: 'uppercase' as const }}>{h}</span>
        ))}
      </div>
      {rows.map((row, idx) => (
        <div key={idx}
          onClick={() => onRowClick(idx)}
          style={{ display: 'grid', gridTemplateColumns: COL, gap: 6, padding: '5px 10px', borderBottom: `1px dashed ${BORDER1}`, alignItems: 'center', cursor: 'pointer', transition: 'background 0.1s' }}
          onMouseEnter={e => (e.currentTarget.style.background = ELEVATED)}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.time}</span>
          <div><span style={loopStyle(row.loopTone)}>{row.loop}</span></div>
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{row.agent} Agent</span>
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{row.action}</span>
          <div><span style={statusStyle(row.statusTone)}>{row.status}</span></div>
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.cost}</span>
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.dur}</span>
        </div>
      ))}
    </div>
  )
}

// ── Timeline View (grouped by hour, respects filters) ────────────────────────
function TimelineView({ rows }: { rows: Row[] }) {
  // Group rows by hour portion of their time string
  const groupMap = rows.reduce((acc, row) => {
    const hour = row.time.slice(0, 2) // "14" from "14:23:01"
    const key = `${hour}:00`
    const nextHour = parseInt(hour) + 1
    const currentHour = new Date().getHours()
    const label = parseInt(hour) === currentHour
      ? `${hour}:00 — now`
      : `${hour}:00 — ${nextHour < 10 ? '0' : ''}${nextHour}:00`
    if (!acc[key]) acc[key] = { label, key, events: [] as Row[] }
    acc[key].events.push(row)
    return acc
  }, {} as Record<string, { label: string; key: string; events: Row[] }>)

  const groupList = Object.values(groupMap).sort((a, b) => b.key.localeCompare(a.key))

  if (groupList.length === 0) {
    return (
      <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, padding: '32px 20px', textAlign: 'center' }}>
        <span style={{ fontFamily: MONO, fontSize: 11, color: TEXT3 }}>No events match the current filters.</span>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {groupList.map((group) => {
        const count = group.events.length
        const spend = group.events.reduce((sum, e) => {
          const val = parseFloat(e.cost?.replace('$', '') || '0')
          return sum + (isNaN(val) ? 0 : val)
        }, 0)
        const spendStr = `$${spend.toFixed(2)}`
        return (
          <div key={group.key}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 6, borderBottom: `1.5px solid ${BORDER2}`, marginBottom: 8 }}>
              <span style={{ fontFamily: SYNE, fontSize: 14, fontWeight: 700, color: TEXT1 }}>{group.label}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{count} action{count !== 1 ? 's' : ''} · {spendStr}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {group.events.map((e, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '54px 10px 100px 1fr 50px', gap: 10, padding: '4px 0', alignItems: 'center' }}>
                  <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, textAlign: 'right' as const }}>{e.time.slice(0, 5)}</span>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor(e.loopTone), display: 'inline-block', flexShrink: 0 }} />
                  <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT2 }}>{e.agent} Agent</span>
                  <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{e.action}</span>
                  <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, textAlign: 'right' as const }}>{e.cost}</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Detail View ───────────────────────────────────────────────────────────────
function DetailView({ initialIdx }: { initialIdx: number }) {
  const [selIdx, setSelIdx] = useState(initialIdx)
  const sel = ROWS[selIdx]

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 12, minHeight: 480 }}>
      {/* Left: compact list */}
      <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '70px 60px 1fr 50px', gap: 6, padding: '7px 10px', background: ELEVATED, fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.06em', borderBottom: `1px solid ${BORDER1}` }}>
          <span>TIME</span><span>LOOP</span><span>ACTION</span><span style={{ textAlign: 'right' as const }}>COST</span>
        </div>
        {ROWS.map((row, idx) => {
          const isSel = selIdx === idx
          return (
            <div key={idx} onClick={() => setSelIdx(idx)}
              style={{ display: 'grid', gridTemplateColumns: '70px 60px 1fr 50px', gap: 6, padding: '6px 10px', borderBottom: `1px dashed ${BORDER1}`, alignItems: 'center', cursor: 'pointer', background: isSel ? `${BLUE}0a` : 'transparent', borderLeft: isSel ? `2px solid ${BLUE}` : '2px solid transparent', transition: 'background 0.1s' }}>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{row.time.slice(0, 5)}</span>
              <div><span style={loopStyle(row.loopTone)}>{row.loop}</span></div>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{row.action}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, textAlign: 'right' as const }}>{row.cost}</span>
            </div>
          )
        })}
      </div>

      {/* Right: detail panel */}
      <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, padding: '14px 16px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={loopStyle(sel.loopTone)}>{sel.loop} · {sel.agent.toUpperCase()} AGENT</span>
          <span style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3 }}>2026-05-10 {sel.time} · {sel.dur} · {sel.cost}</span>
        </div>
        <div style={{ fontFamily: SYNE, fontSize: 15, fontWeight: 700, color: TEXT1, marginBottom: 14 }}>{sel.action}</div>

        {/* Reasoning chain */}
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 6 }}>Reasoning Chain</div>
        <div style={{ fontFamily: MONO, fontSize: 10, lineHeight: 1.7, color: TEXT2, marginBottom: 14 }}>
          {sel.reasoning
            ? sel.reasoning.map((step, i) => <div key={i}>{i + 1}. {step}</div>)
            : <div style={{ color: TEXT3 }}>Reasoning chain for this action is stored in audit log.</div>
          }
        </div>

        {/* Files touched */}
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 6 }}>Files Touched</div>
        <div style={{ fontFamily: MONO, fontSize: 10, lineHeight: 1.8, color: TEXT2, marginBottom: 14 }}>
          {sel.files
            ? sel.files.map((f, i) => (
                <div key={i} style={{ display: 'flex', gap: 8 }}>
                  <span style={{ color: f.op === 'write' ? GREEN : TEXT3, width: 36 }}>{f.op}</span>
                  <span style={{ color: f.op === 'write' ? GREEN : TEXT2 }}>{f.file}</span>
                </div>
              ))
            : <div style={{ color: TEXT3 }}>Files touched: {sel.agent.toLowerCase()} operations on {sel.loop.toLowerCase()} artifacts.</div>
          }
        </div>

        {/* Tokens & cost */}
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 6 }}>Tokens · Cost</div>
        <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT2, lineHeight: 1.7, marginBottom: 14 }}>
          {sel.inputTokens !== undefined && sel.outputTokens !== undefined ? (
            <>
              <div>input &nbsp; {sel.inputTokens.toLocaleString()} · output {sel.outputTokens.toLocaleString()}</div>
              <div>model: claude-sonnet-4.6 · cost: {sel.cost} · dur: {sel.dur}</div>
            </>
          ) : (
            <div>model: claude-sonnet-4.6 · cost: {sel.cost} · dur: {sel.dur}</div>
          )}
        </div>

        {/* Linked */}
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 6 }}>Linked</div>
        <div style={{ fontFamily: MONO, fontSize: 10, color: BLUE, marginBottom: 14, lineHeight: 1.8 }}>
          → PR #247 &nbsp;&nbsp; → spec "payment retry"
        </div>

        {/* Actions */}
        <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: `1px solid ${BORDER1}`, display: 'flex', gap: 6 }}>
          <button
            onClick={() => {
              const prompt = sel.reasoning
                ? sel.reasoning.join('\n')
                : 'Full prompt not available for this action.'
              alert(`Agent Prompt:\n\n${prompt}`)
            }}
            style={{ background: 'transparent', border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '5px 12px', fontFamily: MONO, fontSize: 10, color: TEXT2, cursor: 'pointer' }}
          >
            full prompt
          </button>
          <button
            onClick={() => {
              window.open('about:blank', '_blank')
            }}
            style={{ background: 'transparent', border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '5px 12px', fontFamily: MONO, fontSize: 10, color: TEXT3, cursor: 'pointer' }}
          >
            view diff
          </button>
          <button
            onClick={() => {
              alert(`Scheduling replay of: ${sel.action}\n\nThis will re-run the agent with the same context.`)
            }}
            style={{ background: 'transparent', border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '5px 12px', fontFamily: MONO, fontSize: 10, color: TEXT3, cursor: 'pointer' }}
          >
            replay
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function ActivityPage() {
  const [view, setView] = useState<ActivityView>('table')
  const [loopFilter, setLoopFilter] = useState('All loops')
  const [agentFilter, setAgentFilter] = useState('All agents')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [search, setSearch] = useState('')
  const [selIdx, setSelIdx] = useState(0)

  const filteredRows = ROWS.filter((row) => {
    if (search && !row.action.toLowerCase().includes(search.toLowerCase()) && !row.agent.toLowerCase().includes(search.toLowerCase())) return false
    if (loopFilter !== 'All loops' && row.loop !== loopFilter) return false
    if (agentFilter !== 'All agents' && row.agent !== agentFilter) return false
    if (statusFilter !== 'All statuses' && row.status !== statusFilter) return false
    return true
  })

  // ── Footer stats (derived from filteredRows) ──────────────────────────────
  const footerTaskCount = filteredRows.length
  const footerSpend = filteredRows.reduce((sum, r) => {
    const val = parseFloat(r.cost?.replace('$', '') || '0')
    return sum + (isNaN(val) ? 0 : val)
  }, 0)
  const footerSuccessRate = filteredRows.length === 0
    ? 100
    : Math.round(
        (filteredRows.filter(r => r.statusTone === 'ok').length / filteredRows.length) * 100
      )
  const footerPending = filteredRows.filter(r => r.status === 'review').length

  return (
    <div style={{ padding: 24, background: BG, minHeight: '100%', fontFamily: INTER, color: TEXT1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h1 style={{ fontFamily: SYNE, fontSize: 26, fontWeight: 800, color: TEXT1, margin: 0, marginBottom: 4 }}>Activity Log</h1>
          <span style={{ fontFamily: MONO, fontSize: 11, color: TEXT3 }}>every agent action · auditable · exportable</span>
        </div>
        {/* View tabs */}
        <div style={{ display: 'flex', gap: 3, background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 6, padding: 3 }}>
          <ViewTab active={view === 'table'}    onClick={() => setView('table')}   >⊞ Table</ViewTab>
          <ViewTab active={view === 'timeline'} onClick={() => setView('timeline')}>◷ Timeline</ViewTab>
          <ViewTab active={view === 'detail'}   onClick={() => setView('detail')}  >⊡ Detail</ViewTab>
        </div>
      </div>

      {/* Filter bar — only for table & timeline */}
      {view !== 'detail' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          {(['All loops', 'BUILD', 'REQS', 'PROD'] as const).map((opt) => (
            <FilterPill key={opt} label={opt === 'All loops' ? 'All loops ▾' : opt} active={loopFilter === opt} onClick={() => setLoopFilter(opt)} />
          ))}
          {(['All agents', 'Code', 'Security', 'Test', 'Req.', 'Monitor'] as const).map((opt) => (
            <FilterPill key={opt} label={opt === 'All agents' ? 'All agents ▾' : opt} active={agentFilter === opt} onClick={() => setAgentFilter(opt)} />
          ))}
          {(['All statuses', 'done', 'review', 'retry'] as const).map((opt) => (
            <FilterPill key={opt} label={opt === 'All statuses' ? 'All statuses ▾' : opt} active={statusFilter === opt} onClick={() => setStatusFilter(opt)} />
          ))}
          <FilterPill label="last 24h ▾" active />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search…"
            style={{ background: ELEVATED, border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '4px 10px', fontSize: 11, color: TEXT2, fontFamily: MONO, outline: 'none', width: 140 }}
          />
          <div style={{ flex: 1 }} />
          <button
            onClick={() => {
              const headers = ['Time', 'Loop', 'Agent', 'Action', 'Status', 'Cost', 'Duration']
              const csvRows = filteredRows.map(r => [
                r.time, r.loop, r.agent, `"${r.action}"`, r.status, r.cost, r.dur
              ].join(','))
              const csv = [headers.join(','), ...csvRows].join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `activity-log-${new Date().toISOString().slice(0, 10)}.csv`
              a.click()
              URL.revokeObjectURL(url)
            }}
            style={{ background: 'transparent', border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '4px 12px', fontSize: 11, color: TEXT2, fontFamily: MONO, cursor: 'pointer' }}
          >
            Export CSV
          </button>
        </div>
      )}

      {/* Views */}
      {view === 'table' && (
        <TableView
          rows={filteredRows}
          onRowClick={(idx) => {
            // Find the global ROWS index for the selected filteredRows item
            const globalIdx = ROWS.indexOf(filteredRows[idx])
            setSelIdx(globalIdx >= 0 ? globalIdx : 0)
            setView('detail')
          }}
        />
      )}
      {view === 'timeline' && <TimelineView rows={filteredRows} />}
      {view === 'detail'   && <DetailView initialIdx={selIdx} />}

      {/* Footer — table & timeline only */}
      {view !== 'detail' && (
        <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 6, padding: '7px 10px', display: 'flex', gap: 18, fontFamily: MONO, fontSize: 10, marginTop: 8, flexWrap: 'wrap' }}>
          <span><span style={{ color: TEXT3 }}>showing </span><b>{footerTaskCount} task{footerTaskCount !== 1 ? 's' : ''}</b></span>
          <span><span style={{ color: TEXT3 }}>spend </span><b>${footerSpend.toFixed(2)}</b></span>
          <span><span style={{ color: TEXT3 }}>success </span><b>{footerSuccessRate}%</b></span>
          <span><span style={{ color: TEXT3 }}>pending approvals </span><b>{footerPending}</b></span>
        </div>
      )}
    </div>
  )
}
