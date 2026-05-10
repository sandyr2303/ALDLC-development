import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router'
import {
  BarChart2,
  GitPullRequest,
  ShieldCheck,
  Activity,
  ArrowUp,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'
import { BarChart, Bar, ResponsiveContainer, Cell } from 'recharts'
import { ActivityFeed } from '@/components/ui/activity-feed'
import { AgentCard } from '@/components/ui/agent-card'
import type { ActivityEntry } from '@/types/api'
import type { AgentRunState } from '@/types/agent-events'

// ── Design tokens ─────────────────────────────────────────────────────────────
const BG_PRIMARY   = '#07080F'
const BG_SECONDARY = '#0D0F1A'
const BG_ELEVATED  = '#111320'
const BG_HOVER     = '#161928'
const BORDER_SUBTLE  = '#1C1E30'
const BORDER_DEFAULT = '#252840'
const BRAND_PRIMARY  = '#2563EB'
const SUCCESS        = '#22C55E'
const SUCCESS_BG     = '#052E16'
const WARNING        = '#F59E0B'
const WARNING_BG     = '#1C1105'
const ERROR          = '#EF4444'
const ERROR_BG       = '#1C0505'
const TEXT_PRIMARY   = '#E2E8F0'
const TEXT_SECONDARY = '#94A3B8'
const TEXT_MUTED     = '#5A6080'
const AGENT_BUILD    = '#3B82F6'

const MONO = "'IBM Plex Mono', monospace"
const UI   = "'Inter', sans-serif"
const DISP = "'Syne', sans-serif"

const CARD_STYLE: React.CSSProperties = {
  background:   BG_ELEVATED,
  border:       `1px solid ${BORDER_SUBTLE}`,
  borderRadius: 8,
  padding:      20,
  boxShadow:    '0 1px 3px rgba(0,0,0,0.4), 0 1px 2px rgba(0,0,0,0.3)',
  display:      'flex',
  flexDirection:'column' as const,
  gap:          12,
}

const SECTION_LABEL_STYLE: React.CSSProperties = {
  fontFamily:    MONO,
  fontSize:      11,
  letterSpacing: '0.1em',
  textTransform: 'uppercase' as const,
  color:         TEXT_MUTED,
  margin:        0,
}

// ── Mock data ─────────────────────────────────────────────────────────────────

const SPARKLINE_DATA = [12, 18, 22, 15, 28, 31, 47]

const MOCK_ACTIVITY: ActivityEntry[] = [
  { id: 'a01', agentId: 'req-agent-01',      agentRole: 'requirements', action: 'Clustered 34 Slack signals into 6 requirement groups',     description: 'Payment, Auth, Mobile, API, Dashboard, Onboarding',              model: 'claude-sonnet-4-5', tokensUsed: 8420,  costUsd: 0.0084, status: 'success', timestamp: new Date(Date.now() - 1  * 60000).toISOString() },
  { id: 'a02', agentId: 'coder-agent-01',    agentRole: 'coder',        action: 'Opened PR #247: Payment retry logic',                        description: '4 files changed, +225 -26 lines, 14 tests added',               model: 'claude-opus-4',    tokensUsed: 54200, costUsd: 0.0813, status: 'success', timestamp: new Date(Date.now() - 4  * 60000).toISOString() },
  { id: 'a03', agentId: 'security-agent-01', agentRole: 'security',     action: 'Remediated CVE-2026-1234 in auth middleware',                description: 'JWT validation bypass patched — severity 8.1 HIGH',             model: 'claude-sonnet-4-5', tokensUsed: 9800,  costUsd: 0.0098, status: 'success', timestamp: new Date(Date.now() - 7  * 60000).toISOString() },
  { id: 'a04', agentId: 'monitor-agent-01',  agentRole: 'monitor',      action: 'Investigated CloudWatch alarm: API latency spike',           description: 'Root cause: connection pool exhaustion in order service',        model: 'claude-haiku-4',   tokensUsed: 3100,  costUsd: 0.0015, status: 'success', timestamp: new Date(Date.now() - 9  * 60000).toISOString() },
  { id: 'a05', agentId: 'coder-agent-02',    agentRole: 'coder',        action: 'Generated payment/retry.ts — exponential backoff logic',     description: '127 lines written, 3 unit tests, docstrings complete',          model: 'claude-opus-4',    tokensUsed: 31400, costUsd: 0.0471, status: 'success', timestamp: new Date(Date.now() - 12 * 60000).toISOString() },
  { id: 'a06', agentId: 'req-agent-01',      agentRole: 'requirements', action: 'Ingested 12 Jira tickets from PROJ sprint 28',               description: 'Matched 4 to existing specs, 8 queued for AI clustering',       model: 'claude-haiku-4',   tokensUsed: 2900,  costUsd: 0.0014, status: 'success', timestamp: new Date(Date.now() - 15 * 60000).toISOString() },
  { id: 'a07', agentId: 'security-agent-01', agentRole: 'security',     action: 'Snyk dependency scan passed — PR #247',                     description: '0 new CVEs, 2 low-severity advisories acknowledged',            model: 'claude-haiku-4',   tokensUsed: 1800,  costUsd: 0.0009, status: 'success', timestamp: new Date(Date.now() - 18 * 60000).toISOString() },
  { id: 'a08', agentId: 'coder-agent-03',    agentRole: 'coder',        action: 'Architecture plan approved: payment service refactor',       description: 'Stripe abstraction layer, adapter pattern, 6 new interfaces',   model: 'claude-opus-4',    tokensUsed: 18200, costUsd: 0.0273, status: 'success', timestamp: new Date(Date.now() - 22 * 60000).toISOString() },
  { id: 'a09', agentId: 'monitor-agent-01',  agentRole: 'monitor',      action: 'API timeout in /orders detected — P2 incident opened',      description: 'Error rate 3.2%, avg latency 4.1s, affecting 12% of users',    model: 'claude-sonnet-4-5', tokensUsed: 4200,  costUsd: 0.0042, status: 'error',   timestamp: new Date(Date.now() - 25 * 60000).toISOString() },
  { id: 'a10', agentId: 'coder-agent-01',    agentRole: 'coder',        action: 'Updated services/order.ts — connection pool config',         description: 'maxPoolSize 10→25, idleTimeoutMillis 30s→60s',                 model: 'claude-opus-4',    tokensUsed: 22100, costUsd: 0.0331, status: 'success', timestamp: new Date(Date.now() - 28 * 60000).toISOString() },
  { id: 'a11', agentId: 'req-agent-01',      agentRole: 'requirements', action: 'Processed 7 Gong call transcripts — extracted 11 signals',  description: '"Payment retry" mentioned 6×, "Mobile perf" 5×',              model: 'claude-sonnet-4-5', tokensUsed: 11200, costUsd: 0.0112, status: 'success', timestamp: new Date(Date.now() - 33 * 60000).toISOString() },
  { id: 'a12', agentId: 'security-agent-01', agentRole: 'security',     action: 'SonarQube quality gate passed — coverage 84%',              description: 'PR #247 code quality: A, 0 code smells, 0 bugs',               model: 'claude-haiku-4',   tokensUsed: 2100,  costUsd: 0.001,  status: 'success', timestamp: new Date(Date.now() - 38 * 60000).toISOString() },
  { id: 'a13', agentId: 'coder-agent-02',    agentRole: 'coder',        action: 'Wrote 14 test cases for payment retry module',              description: 'Happy path, backoff timing, duplicate charge guard, error log', model: 'claude-opus-4',    tokensUsed: 16800, costUsd: 0.0252, status: 'success', timestamp: new Date(Date.now() - 42 * 60000).toISOString() },
  { id: 'a14', agentId: 'monitor-agent-01',  agentRole: 'monitor',      action: 'Datadog anomaly resolved — order service latency normal',   description: 'P99 back to 280ms after connection pool fix deployed',         model: 'claude-haiku-4',   tokensUsed: 1600,  costUsd: 0.0008, status: 'success', timestamp: new Date(Date.now() - 46 * 60000).toISOString() },
  { id: 'a15', agentId: 'req-agent-01',      agentRole: 'requirements', action: 'Spec generated: "2FA Checkout Flow" — 9 signals merged',   description: 'Slack(7) + Notion(2), confidence 87%, awaiting review',        model: 'claude-sonnet-4-5', tokensUsed: 7400,  costUsd: 0.0074, status: 'success', timestamp: new Date(Date.now() - 50 * 60000).toISOString() },
  { id: 'a16', agentId: 'coder-agent-03',    agentRole: 'coder',        action: 'Semgrep SAST scan — 0 security issues found',              description: 'Scanned 1247 lines across 8 files in payment module',          model: 'claude-haiku-4',   tokensUsed: 1400,  costUsd: 0.0007, status: 'success', timestamp: new Date(Date.now() - 55 * 60000).toISOString() },
  { id: 'a17', agentId: 'coder-agent-01',    agentRole: 'coder',        action: 'Secret detection scan passed — no credentials leaked',      description: 'Checked 4 files with TruffleHog + git-secrets',               model: 'claude-haiku-4',   tokensUsed: 900,   costUsd: 0.0004, status: 'success', timestamp: new Date(Date.now() - 60 * 60000).toISOString() },
  { id: 'a18', agentId: 'monitor-agent-01',  agentRole: 'monitor',      action: 'Synthesized RCA for /orders timeout incident',             description: 'Thread exhaustion from N+1 query in OrderService.list()',      model: 'claude-sonnet-4-5', tokensUsed: 5600,  costUsd: 0.0056, status: 'success', timestamp: new Date(Date.now() - 68 * 60000).toISOString() },
  { id: 'a19', agentId: 'req-agent-01',      agentRole: 'requirements', action: 'Classified 6 GitHub issues as "API Rate Limiting" cluster', description: 'Issues #284, #289, #301, #318, #320, #334 grouped',          model: 'claude-haiku-4',   tokensUsed: 3400,  costUsd: 0.0017, status: 'success', timestamp: new Date(Date.now() - 74 * 60000).toISOString() },
  { id: 'a20', agentId: 'security-agent-01', agentRole: 'security',     action: 'Auto-remediated CVE-2026-0891 in lodash dependency',       description: 'Upgraded 4.17.15 → 4.17.21, PR #246 auto-merged',             model: 'claude-haiku-4',   tokensUsed: 2800,  costUsd: 0.0014, status: 'success', timestamp: new Date(Date.now() - 82 * 60000).toISOString() },
]

const MOCK_AGENT_RUNS: AgentRunState[] = [
  {
    runId: 'run_01',
    agentId: 'coder-agent-01',
    taskId: 'task_01',
    status: 'running',
    currentStep: 'coding',
    stepIndex: 3,
    totalSteps: 6,
    totalCostUsd: 0.0813,
    totalTokens: 54200,
    model: 'claude-opus-4',
    startedAt: new Date(Date.now() - 16 * 60000).toISOString(),
    estimatedCompletionAt: new Date(Date.now() + 6 * 60000).toISOString(),
  },
  {
    runId: 'run_02',
    agentId: 'coder-agent-02',
    taskId: 'task_02',
    status: 'waiting_approval',
    currentStep: 'architecture',
    stepIndex: 2,
    totalSteps: 6,
    totalCostUsd: 0.0412,
    totalTokens: 27500,
    model: 'claude-opus-4',
    startedAt: new Date(Date.now() - 31 * 60000).toISOString(),
  },
  {
    runId: 'run_03',
    agentId: 'monitor-agent-01',
    taskId: 'inc_01',
    status: 'running',
    currentStep: 'root_cause',
    stepIndex: 2,
    totalSteps: 4,
    totalCostUsd: 0.0112,
    totalTokens: 8200,
    model: 'claude-sonnet-4-5',
    startedAt: new Date(Date.now() - 9 * 60000).toISOString(),
    estimatedCompletionAt: new Date(Date.now() + 3 * 60000).toISOString(),
  },
]

const TASK_TITLES: Record<string, string> = {
  task_01: 'Payment retry logic — PR #247',
  task_02: 'Add 2FA to checkout flow — arch design',
  inc_01:  'API timeout /orders — root cause analysis',
}

// ── Approval card ─────────────────────────────────────────────────────────────

interface ApprovalItem {
  id: string
  type: 'requirements' | 'build' | 'production'
  title: string
  risk: 'LOW' | 'MEDIUM' | 'HIGH'
  meta: string
}

const PENDING_APPROVALS: ApprovalItem[] = [
  {
    id: 'apr_01',
    type: 'requirements',
    title: 'Add 2FA to checkout flow',
    risk: 'LOW',
    meta: '12 Slack signals + 3 Jira tickets · Confidence 87%',
  },
  {
    id: 'apr_02',
    type: 'build',
    title: 'PR #247: Payment retry logic',
    risk: 'MEDIUM',
    meta: 'Snyk ✓ · SonarQube ✓ · 47 tests passing · 4 files changed',
  },
  {
    id: 'apr_03',
    type: 'production',
    title: 'API timeout in /orders — root cause found',
    risk: 'HIGH',
    meta: 'Confidence 94% · Fix generated · Connection pool exhaustion',
  },
]

function riskConfig(risk: ApprovalItem['risk']) {
  if (risk === 'HIGH')   return { text: ERROR,   bg: ERROR_BG,   border: '#7F1D1D' }
  if (risk === 'MEDIUM') return { text: WARNING,  bg: WARNING_BG, border: '#78350F' }
  return                        { text: SUCCESS,  bg: SUCCESS_BG, border: '#166534' }
}

function typeAccent(type: ApprovalItem['type']) {
  if (type === 'requirements') return WARNING
  if (type === 'build')        return AGENT_BUILD
  return ERROR
}

function ApprovalCard({ item }: { item: ApprovalItem }) {
  const [hov, setHov] = useState(false)
  const rc = riskConfig(item.risk)
  const accent = typeAccent(item.type)
  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background:   hov ? BG_HOVER : BG_ELEVATED,
        border:       `1px solid ${BORDER_DEFAULT}`,
        borderLeft:   `3px solid ${accent}`,
        borderRadius: 6,
        padding:      '12px 14px',
        cursor:       'pointer',
        transition:   'background 0.15s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span
          style={{
            fontFamily:    MONO,
            fontSize:      9,
            fontWeight:    600,
            letterSpacing: '0.08em',
            color:         rc.text,
            background:    rc.bg,
            border:        `1px solid ${rc.border}`,
            borderRadius:  3,
            padding:       '2px 6px',
          }}
        >
          {item.risk} RISK
        </span>
        <span
          style={{
            fontFamily:    MONO,
            fontSize:      10,
            color:         accent,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          {item.type}
        </span>
      </div>

      <p style={{ fontFamily: UI, fontSize: 13, fontWeight: 500, color: TEXT_PRIMARY, margin: '0 0 6px', lineHeight: 1.4 }}>
        {item.title}
      </p>
      <p style={{ fontFamily: MONO, fontSize: 10, color: TEXT_MUTED, margin: '0 0 10px' }}>
        {item.meta}
      </p>

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     10,
            fontWeight:   600,
            color:        '#fff',
            background:   BRAND_PRIMARY,
            border:       'none',
            borderRadius: 4,
            padding:      '5px 12px',
            cursor:       'pointer',
          }}
        >
          Approve
        </button>
        <button
          style={{
            fontFamily:   MONO,
            fontSize:     10,
            color:        TEXT_SECONDARY,
            background:   'transparent',
            border:       `1px solid ${BORDER_DEFAULT}`,
            borderRadius: 4,
            padding:      '5px 12px',
            cursor:       'pointer',
          }}
        >
          Review
        </button>
      </div>
    </div>
  )
}

// ── Metric card ───────────────────────────────────────────────────────────────

interface MetricCardProps {
  icon:       React.ReactNode
  value?:     string
  label:      string
  trend?:     { pct: string; up: boolean }
  sparkData?: number[]
  sparkColor?:string
  children?:  React.ReactNode
}

function MetricCard({ icon, value, label, trend, sparkData, sparkColor, children }: MetricCardProps) {
  return (
    <div style={CARD_STYLE}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={SECTION_LABEL_STYLE}>{label}</span>
        <span style={{ color: TEXT_MUTED }}>{icon}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <div>
          {value && (
            <div
              style={{
                fontFamily:    MONO,
                fontSize:      32,
                fontWeight:    700,
                color:         TEXT_PRIMARY,
                lineHeight:    1,
                letterSpacing: '-0.02em',
              }}
            >
              {value}
            </div>
          )}
          {trend && (
            <div
              style={{
                display:    'flex',
                alignItems: 'center',
                gap:        3,
                marginTop:  4,
                fontFamily: MONO,
                fontSize:   11,
                color:      trend.up ? SUCCESS : ERROR,
              }}
            >
              <ArrowUp size={11} style={{ transform: trend.up ? 'none' : 'rotate(180deg)' }} />
              {trend.pct}
            </div>
          )}
        </div>

        {sparkData && (
          <div style={{ width: 60, height: 32, flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sparkData.map((v, i) => ({ v, i }))} barCategoryGap={2}>
                <Bar dataKey="v" radius={[1, 1, 0, 0]}>
                  {sparkData.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={idx === sparkData.length - 1 ? (sparkColor ?? AGENT_BUILD) : `${sparkColor ?? AGENT_BUILD}55`}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {children && <div>{children}</div>}
    </div>
  )
}

// ── UTC clock subtitle ────────────────────────────────────────────────────────

function UTCSubtitle() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const utcStr = now.toLocaleString('en-US', {
    timeZone:  'UTC',
    month:     'short',
    day:       'numeric',
    year:      'numeric',
    hour:      '2-digit',
    minute:    '2-digit',
    second:    '2-digit',
    hour12:    false,
  })

  return (
    <p style={{ fontFamily: MONO, fontSize: 11, color: TEXT_MUTED, margin: '4px 0 0' }}>
      {utcStr} UTC &nbsp;·&nbsp; Auto-refreshes every 30s
    </p>
  )
}

// ── Dashboard Page ────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()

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
      {/* Page header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: DISP, fontSize: 24, fontWeight: 800, color: TEXT_PRIMARY, margin: 0 }}>
          Platform Overview
        </h1>
        <UTCSubtitle />
      </div>

      {/* ── Metrics row ── */}
      <div
        style={{
          display:             'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap:                 16,
          marginBottom:        28,
        }}
      >
        {/* Card 1 — Agent Tasks Today */}
        <MetricCard
          icon={<BarChart2 size={14} />}
          value="47"
          label="Agent Tasks Today"
          trend={{ pct: '+12% vs yesterday', up: true }}
          sparkData={SPARKLINE_DATA}
          sparkColor={AGENT_BUILD}
        >
          <p style={{ fontFamily: MONO, fontSize: 11, color: TEXT_SECONDARY, margin: 0 }}>
            tasks completed today
          </p>
        </MetricCard>

        {/* Card 2 — PRs Opened by AI */}
        <MetricCard
          icon={<GitPullRequest size={14} />}
          value="8"
          label="PRs Opened by AI"
        >
          <p style={{ fontFamily: MONO, fontSize: 11, color: TEXT_SECONDARY, margin: '0 0 6px' }}>
            awaiting your review
          </p>
          <button
            onClick={() => navigate('/build')}
            style={{
              display:    'inline-flex',
              alignItems: 'center',
              gap:        4,
              fontFamily: MONO,
              fontSize:   11,
              color:      BRAND_PRIMARY,
              background: 'none',
              border:     'none',
              padding:    0,
              cursor:     'pointer',
            }}
          >
            Review all <ArrowRight size={11} />
          </button>
        </MetricCard>

        {/* Card 3 — Security Gate Results */}
        <MetricCard
          icon={<ShieldCheck size={14} />}
          value="94%"
          label="Security Gate Pass Rate"
        >
          <p style={{ fontFamily: MONO, fontSize: 11, color: TEXT_SECONDARY, margin: '0 0 4px' }}>
            pass rate today
          </p>
          <p style={{ fontFamily: MONO, fontSize: 11, color: SUCCESS, margin: 0 }}>
            3 CVEs auto-remediated
          </p>
        </MetricCard>

        {/* Card 4 — Production Health */}
        <MetricCard
          icon={<Activity size={14} />}
          label="Production Health"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <CheckCircle2 size={14} color={SUCCESS} />
            <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 700, color: SUCCESS }}>
              All systems operational
            </span>
          </div>
          <p style={{ fontFamily: MONO, fontSize: 10, color: TEXT_MUTED, margin: 0 }}>
            Last incident: 4 days ago
          </p>
        </MetricCard>
      </div>

      {/* ── Main 60/40 split ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '60% 40%', gap: 20 }}>
        {/* LEFT — Recent Agent Activity */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <p style={SECTION_LABEL_STYLE}>Recent Agent Activity</p>
            <button
              onClick={() => navigate('/activity')}
              style={{
                display:    'inline-flex',
                alignItems: 'center',
                gap:        4,
                fontFamily: MONO,
                fontSize:   11,
                color:      BRAND_PRIMARY,
                background: 'none',
                border:     'none',
                padding:    0,
                cursor:     'pointer',
              }}
            >
              View all <ArrowRight size={11} />
            </button>
          </div>

          <div
            style={{
              background:   BG_SECONDARY,
              border:       `1px solid ${BORDER_SUBTLE}`,
              borderRadius: 8,
              overflow:     'hidden',
              boxShadow:    '0 1px 3px rgba(0,0,0,0.4)',
              cursor:       'pointer',
            }}
            onClick={() => navigate('/activity')}
          >
            <ActivityFeed entries={MOCK_ACTIVITY} compact maxHeight="540px" />
          </div>
        </div>

        {/* RIGHT — Pending Approvals + Active Agents */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Pending Approvals */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <p style={SECTION_LABEL_STYLE}>Pending Approvals</p>
              <span
                style={{
                  fontFamily:   MONO,
                  fontSize:     10,
                  fontWeight:   600,
                  color:        WARNING,
                  background:   WARNING_BG,
                  border:       '1px solid #78350F',
                  borderRadius: 10,
                  padding:      '2px 8px',
                }}
              >
                5 actions waiting
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {PENDING_APPROVALS.map((item) => (
                <ApprovalCard key={item.id} item={item} />
              ))}
            </div>
          </div>

          {/* Active Agents */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <p style={SECTION_LABEL_STYLE}>Active Agents</p>
              <span
                style={{
                  fontFamily:   MONO,
                  fontSize:     10,
                  color:        AGENT_BUILD,
                  background:   '#0D1F3C',
                  border:       '1px solid #1E3A5F',
                  borderRadius: 10,
                  padding:      '2px 8px',
                }}
              >
                {MOCK_AGENT_RUNS.length} running
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {MOCK_AGENT_RUNS.map((run) => (
                <AgentCard
                  key={run.runId}
                  run={run}
                  taskTitle={TASK_TITLES[run.taskId] ?? run.taskId}
                  onClick={() => navigate(`/build/${run.taskId}`)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
