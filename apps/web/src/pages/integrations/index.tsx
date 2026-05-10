import React, { useState, useMemo, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

// ── Types ──────────────────────────────────────────────────────────────────────

type Status = 'connected' | 'needs-auth' | 'not-connected' | 'testing' | 'error'
type Category = 'Requirements' | 'Monitoring' | 'Security' | 'SCM' | 'CI/CD' | 'Custom MCP'
type ViewMode = 'grid' | 'table' | 'detail'
type SortDir = 'asc' | 'desc'
type MCPTransport = 'stdio' | 'http' | 'sse' | 'streamable-http'

// MCP server config — matches Claude Code's .mcp.json schema exactly
interface MCPServerConfig {
  name: string
  type: MCPTransport
  command?: string
  args?: string[]
  url?: string
  headers?: Record<string, string>
  env?: Record<string, string>
  oauth?: { clientId: string; callbackPort?: number; scopes?: string; authServerMetadataUrl?: string }
  headersHelper?: string
  alwaysLoad?: boolean
}

// A custom MCP the user has imported/configured
interface CustomMCP {
  id: string
  config: MCPServerConfig
  status: Status
  addedAt: string
  lastSync: string
  toolCount?: number
  errorMessage?: string
}

interface AccessItem {
  label: string
  enabled: boolean
}

interface Integration {
  id: string
  name: string
  category: Category
  status: Status
  metric: string
  lastSync: string
  owner: string
  workspace?: string
  connectedBy?: string
  connectedAt?: string
  channels?: string[]
  signalFlow?: string[]
  access?: AccessItem[]
  description?: string
}

// ── Data ───────────────────────────────────────────────────────────────────────

const ALL_INTEGRATIONS: Integration[] = [
  {
    id: 'slack', name: 'Slack', category: 'Requirements', status: 'connected',
    metric: '247 msgs / day', lastSync: '2m ago', owner: 'sarah@',
    workspace: 'acme.slack.com', connectedBy: 'sarah@', connectedAt: '12 Apr',
    channels: ['#cx-feedback', '#bug-reports', '#payments', '#mobile', '#prod-alerts', '#feature-requests'],
    signalFlow: ['247 messages scanned', '→ 38 marked relevant (15.4%)', '→ 18 clustered into "Payment Flow"', '→ 1 spec drafted (87% conf)', '→ awaiting your review'],
    access: [
      { label: 'read messages from watched channels', enabled: true },
      { label: 'read user names + emails', enabled: true },
      { label: 'post messages — disabled (read-only)', enabled: false },
      { label: 'DM users — disabled', enabled: false },
    ],
    description: 'Pull signals from Slack channels to feed the requirements discovery loop.',
  },
  {
    id: 'jira', name: 'Jira', category: 'Requirements', status: 'connected',
    metric: '34 issues / day', lastSync: '5m ago', owner: 'alex@',
    workspace: 'acme.atlassian.net', connectedBy: 'alex@', connectedAt: '3 Mar',
    channels: ['Platform', 'Payments', 'Mobile', 'Infra'],
    signalFlow: ['34 issues scanned today', '→ 12 marked relevant', '→ 8 linked to open specs', '→ 0 new specs triggered'],
    access: [
      { label: 'read issues and comments', enabled: true },
      { label: 'read project boards', enabled: true },
      { label: 'create issues — disabled', enabled: false },
      { label: 'modify issues — disabled', enabled: false },
    ],
    description: 'Track Jira issues as requirement signals across all connected projects.',
  },
  {
    id: 'gmail', name: 'Gmail', category: 'Requirements', status: 'connected',
    metric: '23 threads', lastSync: '30m ago', owner: 'sarah@',
    workspace: 'acme.com (Google Workspace)', connectedBy: 'sarah@', connectedAt: '5 Mar',
    channels: ['support@', 'feedback@', 'product@'],
    signalFlow: ['23 threads scanned today', '→ 7 marked relevant', '→ 4 tagged as feature requests', '→ 2 linked to specs'],
    access: [
      { label: 'read emails from watched labels', enabled: true },
      { label: 'read thread metadata', enabled: true },
      { label: 'send emails — disabled', enabled: false },
    ],
    description: 'Mine customer email threads for product signals.',
  },
  {
    id: 'github-issues', name: 'GitHub Issues', category: 'Requirements', status: 'connected',
    metric: '8 issues / day', lastSync: '15m ago', owner: 'alex@',
    workspace: 'github.com/acme-corp', connectedBy: 'alex@', connectedAt: '10 Jan',
    channels: ['acme/platform', 'acme/payments', 'acme/mobile'],
    signalFlow: ['8 issues opened today', '→ 5 marked relevant', '→ 3 linked to open specs'],
    access: [
      { label: 'read issues and labels', enabled: true },
      { label: 'read pull requests', enabled: true },
      { label: 'create issues — disabled', enabled: false },
    ],
    description: 'Track GitHub issues as first-class requirement signals.',
  },
  {
    id: 'notion', name: 'Notion', category: 'Requirements', status: 'connected',
    metric: '12 pages', lastSync: '1h ago', owner: 'sarah@',
    workspace: 'acme-team.notion.site', connectedBy: 'sarah@', connectedAt: '20 Jan',
    channels: ['Product Specs', 'Roadmap', 'Meeting Notes'],
    signalFlow: ['12 pages indexed', '→ 4 updated today', '→ 2 linked to active specs'],
    access: [
      { label: 'read pages and databases', enabled: true },
      { label: 'read comments', enabled: true },
      { label: 'create / edit pages — disabled', enabled: false },
    ],
    description: 'Index Notion pages as requirement signal sources.',
  },
  {
    id: 'gong', name: 'Gong', category: 'Requirements', status: 'not-connected',
    metric: '—', lastSync: 'never', owner: '—',
    description: 'Pull signals from customer call recordings and summaries.',
    access: [],
  },
  {
    id: 'cloudwatch', name: 'CloudWatch', category: 'Monitoring', status: 'connected',
    metric: '5 alarms watched', lastSync: '45s ago', owner: 'platform@',
    workspace: 'AWS us-east-1', connectedBy: 'platform@', connectedAt: '1 Feb',
    channels: ['PaymentAPI-errors', 'OrderDB-latency', 'AuthSvc-5xx', 'EKS-CPU', 'EKS-Memory'],
    signalFlow: ['5 alarms monitored', '→ 0 critical today', '→ 2 threshold alerts last 7d'],
    access: [
      { label: 'read CloudWatch metrics', enabled: true },
      { label: 'read alarm states', enabled: true },
      { label: 'read logs (selected groups)', enabled: true },
      { label: 'create alarms — disabled', enabled: false },
    ],
    description: 'Monitor AWS CloudWatch alarms to trigger the production loop.',
  },
  {
    id: 'datadog', name: 'Datadog', category: 'Monitoring', status: 'connected',
    metric: '42 monitors', lastSync: '2m ago', owner: 'platform@',
    workspace: 'acme.datadoghq.com', connectedBy: 'platform@', connectedAt: '15 Jan',
    channels: ['p0-alerts', 'p1-alerts', 'slo-breaches'],
    signalFlow: ['42 monitors tracked', '→ 1 triggered today (P1)', '→ root cause analysis started'],
    access: [
      { label: 'read monitors and events', enabled: true },
      { label: 'read metrics and traces', enabled: true },
      { label: 'create monitors — disabled', enabled: false },
    ],
    description: 'Connect Datadog monitors as production incident triggers.',
  },
  {
    id: 'sentry', name: 'Sentry', category: 'Monitoring', status: 'connected',
    metric: '3 projects · 1.2k errs/wk', lastSync: '5m ago', owner: 'platform@',
    workspace: 'acme.sentry.io', connectedBy: 'platform@', connectedAt: '20 Jan',
    channels: ['payments-service', 'orders-service', 'auth-service'],
    signalFlow: ['1,247 errors this week', '→ 12 new issue groups', '→ 2 linked to production loop'],
    access: [
      { label: 'read issues and events', enabled: true },
      { label: 'read releases', enabled: true },
      { label: 'create issues — disabled', enabled: false },
    ],
    description: 'Feed Sentry errors into the production monitoring loop.',
  },
  {
    id: 'newrelic', name: 'New Relic', category: 'Monitoring', status: 'connected',
    metric: '12 services', lastSync: '3m ago', owner: 'platform@',
    workspace: 'one.newrelic.com/acme', connectedBy: 'platform@', connectedAt: '10 Feb',
    channels: ['gateway', 'payments-api', 'orders-svc', 'auth-svc'],
    signalFlow: ['12 services traced', '→ 0 alerts today', '→ P50 latency nominal'],
    access: [
      { label: 'read APM metrics', enabled: true },
      { label: 'read distributed traces', enabled: true },
      { label: 'modify alert conditions — disabled', enabled: false },
    ],
    description: 'Monitor New Relic APM data for production anomalies.',
  },
  {
    id: 'pagerduty', name: 'PagerDuty', category: 'Monitoring', status: 'needs-auth',
    metric: 'auth needed', lastSync: '—', owner: 'platform@',
    description: 'Receive PagerDuty incidents as production loop triggers.',
    access: [],
  },
  {
    id: 'grafana', name: 'Grafana', category: 'Monitoring', status: 'not-connected',
    metric: '—', lastSync: 'never', owner: '—',
    description: 'Connect Grafana dashboards and alert rules.',
    access: [],
  },
  {
    id: 'snyk', name: 'Snyk', category: 'Security', status: 'connected',
    metric: 'auto-scan PRs', lastSync: 'at PR open', owner: 'sec@',
    workspace: 'app.snyk.io/org/acme', connectedBy: 'sec@', connectedAt: '5 Jan',
    channels: ['All repositories'],
    signalFlow: ['Scans all PRs automatically', '→ 0 critical CVEs today', '→ 3 low severity (auto-patched)'],
    access: [
      { label: 'scan dependencies on PR open', enabled: true },
      { label: 'read vulnerability database', enabled: true },
      { label: 'block merges on critical CVE', enabled: true },
      { label: 'auto-PR fixes', enabled: true },
    ],
    description: 'Continuous dependency scanning integrated into the build security gate.',
  },
  {
    id: 'sonarqube', name: 'SonarQube', category: 'Security', status: 'connected',
    metric: 'gate · cov 80%', lastSync: 'at PR open', owner: 'sec@',
    workspace: 'sonar.acme-internal.com', connectedBy: 'sec@', connectedAt: '5 Jan',
    channels: ['All repositories'],
    signalFlow: ['Quality gate runs on every PR', '→ Coverage 80% (gate passing)', '→ 0 new critical issues this week'],
    access: [
      { label: 'analyze code on PR', enabled: true },
      { label: 'enforce quality gate', enabled: true },
      { label: 'read historical metrics', enabled: true },
    ],
    description: 'Code quality and security gate inside the build loop.',
  },
  {
    id: 'semgrep', name: 'Semgrep', category: 'Security', status: 'connected',
    metric: '2 rule packs', lastSync: 'at PR open', owner: 'sec@',
    workspace: 'semgrep.dev/org/acme', connectedBy: 'sec@', connectedAt: '12 Jan',
    channels: ['OWASP Top 10', 'Custom Acme Rules'],
    signalFlow: ['2 rule packs active', '→ OWASP Top 10 enforcement', '→ 1 custom pack: acme-patterns'],
    access: [
      { label: 'scan code on PR', enabled: true },
      { label: 'block merge on match', enabled: true },
    ],
    description: 'Static analysis with custom rule packs in the build gate.',
  },
  {
    id: 'veracode', name: 'Veracode', category: 'Security', status: 'not-connected',
    metric: '—', lastSync: 'never', owner: '—',
    description: 'Enterprise SAST and DAST scanning.',
    access: [],
  },
  {
    id: 'codeql', name: 'CodeQL', category: 'Security', status: 'not-connected',
    metric: '—', lastSync: 'never', owner: '—',
    description: 'GitHub CodeQL semantic code analysis.',
    access: [],
  },
  {
    id: 'github', name: 'GitHub', category: 'SCM', status: 'connected',
    metric: 'main repo · 23 svcs', lastSync: 'live', owner: 'platform@',
    workspace: 'github.com/acme-corp', connectedBy: 'platform@', connectedAt: '1 Jan',
    channels: ['acme-corp/platform', 'acme-corp/payments', '+ 21 more'],
    signalFlow: ['PR events streamed live', '→ Code indexing triggered on merge', '→ 23 services tracked'],
    access: [
      { label: 'read repositories and PRs', enabled: true },
      { label: 'receive webhook events', enabled: true },
      { label: 'create PRs (agent fixes)', enabled: true },
      { label: 'merge PRs — requires human approval', enabled: false },
    ],
    description: 'Primary SCM integration — all code flows through GitHub.',
  },
  {
    id: 'circleci', name: 'CircleCI', category: 'CI/CD', status: 'connected',
    metric: '42 pipelines / day', lastSync: '3m ago', owner: 'platform@',
    workspace: 'app.circleci.com/acme', connectedBy: 'platform@', connectedAt: '1 Jan',
    channels: ['All pipelines'],
    signalFlow: ['42 pipelines today', '→ 39 passed, 3 failed', '→ 2 failures linked to incidents'],
    access: [
      { label: 'read pipeline status', enabled: true },
      { label: 'trigger pipelines (agent builds)', enabled: true },
      { label: 'cancel pipelines — disabled', enabled: false },
    ],
    description: 'CI/CD pipeline integration for the build loop.',
  },
]

// ── Design tokens ──────────────────────────────────────────────────────────────

const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const ELEVATED = 'var(--bg-elevated)'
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

// ── Token helpers ──────────────────────────────────────────────────────────────

const statusColor = (s: Status) => {
  if (s === 'connected') return GREEN
  if (s === 'needs-auth') return AMBER
  if (s === 'error') return RED
  if (s === 'testing') return BLUE
  return '#bbb5ad' // not-connected
}

const statusLabel = (s: Status) => {
  if (s === 'connected') return 'live'
  if (s === 'needs-auth') return 'auth req'
  if (s === 'error') return 'error'
  if (s === 'testing') return 'testing'
  return 'off'
}

const categoryColor: Record<Category, string> = {
  Requirements: BLUE,
  Monitoring: PURPLE,
  Security: RED,
  SCM: GREEN,
  'CI/CD': AMBER,
  'Custom MCP': PURPLE,
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatusDot({ status, size = 7 }: { status: Status; size?: number }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: '50%',
        background: statusColor(status),
        flexShrink: 0,
      }}
    />
  )
}

function StatusBadge({ status }: { status: Status }) {
  const bg =
    status === 'connected'
      ? 'rgba(79,138,85,0.12)'
      : status === 'needs-auth'
      ? 'rgba(192,138,44,0.12)'
      : status === 'error'
      ? 'rgba(184,74,58,0.12)'
      : status === 'testing'
      ? 'rgba(63,109,176,0.12)'
      : 'rgba(90,96,128,0.12)'
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        background: bg,
        border: `1px solid ${statusColor(status)}40`,
        borderRadius: 4,
        fontSize: 10,
        fontFamily: "'IBM Plex Mono', monospace",
        color: statusColor(status),
      }}
    >
      <StatusDot status={status} size={5} />
      {statusLabel(status)}
    </span>
  )
}

function CategoryTag({ category }: { category: Category }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '1px 6px',
        background: `${categoryColor[category]}18`,
        border: `1px solid ${categoryColor[category]}40`,
        borderRadius: 3,
        fontSize: 9,
        fontFamily: "'IBM Plex Mono', monospace",
        color: categoryColor[category],
      }}
    >
      {category}
    </span>
  )
}

// ── View: Card Grid ────────────────────────────────────────────────────────────

function CompactCard({
  integration,
  onClick,
  onConnect,
  onFixAuth,
}: {
  integration: Integration
  onClick: () => void
  onConnect?: (id: string) => void
  onFixAuth?: (id: string) => void
}) {
  const { name, status, metric } = integration
  const connected = status === 'connected'
  const needsAuth = status === 'needs-auth'

  return (
    <div
      onClick={onClick}
      style={{
        background: connected ? ELEVATED : SURFACE,
        border: connected
          ? `1px solid ${BORDER1}`
          : needsAuth
          ? `1px solid ${AMBER}`
          : `1px dashed ${BORDER1}`,
        borderRadius: 6,
        padding: '10px 12px',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background 0.15s',
      }}
      onMouseEnter={(e) => {
        ;(e.currentTarget as HTMLDivElement).style.borderColor = needsAuth ? AMBER : BORDER2
        ;(e.currentTarget as HTMLDivElement).style.background = connected ? '#e8e4db' : '#ede9e0'
      }}
      onMouseLeave={(e) => {
        ;(e.currentTarget as HTMLDivElement).style.borderColor = connected
          ? BORDER1
          : needsAuth
          ? AMBER
          : BORDER1
        ;(e.currentTarget as HTMLDivElement).style.background = connected ? ELEVATED : SURFACE
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        <StatusDot status={status} />
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: TEXT1,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {name}
        </span>
      </div>
      <div
        style={{
          fontSize: '9.5px',
          color: TEXT3,
          fontFamily: MONO,
          minHeight: 14,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {metric || 'not connected'}
      </div>
      <div style={{ marginTop: 8 }}>
        {connected ? (
          <span
            style={{
              fontSize: 9,
              color: BLUE,
              fontFamily: MONO,
              cursor: 'pointer',
            }}
          >
            configure →
          </span>
        ) : needsAuth ? (
          <button
            onClick={(e) => { e.stopPropagation(); onFixAuth?.(integration.id) }}
            style={{
              fontSize: 9,
              padding: '2px 8px',
              background: 'transparent',
              border: `1px solid ${AMBER}`,
              color: AMBER,
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            fix auth
          </button>
        ) : (
          <button
            onClick={(e) => { e.stopPropagation(); onConnect?.(integration.id) }}
            style={{
              fontSize: 9,
              padding: '2px 8px',
              background: 'transparent',
              border: `1px solid ${BORDER2}`,
              color: TEXT3,
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            connect
          </button>
        )}
      </div>
    </div>
  )
}

function GridView({
  integrations,
  onSelect,
  onConnect,
  onFixAuth,
}: {
  integrations: Integration[]
  onSelect: (id: string) => void
  onConnect?: (id: string) => void
  onFixAuth?: (id: string) => void
}) {
  const categories: Category[] = ['Requirements', 'Monitoring', 'Security', 'SCM', 'CI/CD', 'Custom MCP']
  const grouped = categories.map((cat) => ({
    label: cat.toUpperCase() + (cat === 'Requirements' ? ' SOURCES' : cat === 'Monitoring' ? ' & OBSERVABILITY' : ''),
    items: integrations.filter((i) => i.category === cat),
  })).filter((g) => g.items.length > 0)

  return (
    <div>
      {grouped.map((group) => (
        <div key={group.label} style={{ marginBottom: 24 }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 10,
              letterSpacing: '0.1em',
              color: TEXT3,
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            {group.label}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 8,
            }}
          >
            {group.items.map((integration) => (
              <CompactCard
                key={integration.id}
                integration={integration}
                onClick={() => onSelect(integration.id)}
                onConnect={onConnect}
                onFixAuth={onFixAuth}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── View: Dense Table ──────────────────────────────────────────────────────────

type SortKey = 'name' | 'category' | 'status' | 'metric' | 'lastSync' | 'owner'

function TableView({
  integrations,
  onSelect,
  onUpdateStatus,
}: {
  integrations: Integration[]
  onSelect: (id: string) => void
  onUpdateStatus?: (id: string, status: Status) => void
}) {
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [checked, setChecked] = useState<Set<string>>(new Set())

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const sorted = useMemo(() => {
    return [...integrations].sort((a, b) => {
      let av = a[sortKey] ?? ''
      let bv = b[sortKey] ?? ''
      if (typeof av === 'string') av = av.toLowerCase()
      if (typeof bv === 'string') bv = bv.toLowerCase()
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1 : -1
      return 0
    })
  }, [integrations, sortKey, sortDir])

  const toggleCheck = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allChecked = sorted.length > 0 && checked.size === sorted.length
  const toggleAll = () => {
    if (allChecked) setChecked(new Set())
    else setChecked(new Set(sorted.map((i) => i.id)))
  }

  const col = (key: SortKey, label: string) => (
    <span
      onClick={() => handleSort(key)}
      style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', alignItems: 'center', gap: 3 }}
    >
      {label}
      {sortKey === key && (
        <span style={{ opacity: 0.7, fontSize: 8 }}>{sortDir === 'asc' ? '↑' : '↓'}</span>
      )}
    </span>
  )

  const headerStyle: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: '32px 140px 110px 90px 1fr 110px 90px 80px',
    gap: 8,
    padding: '7px 10px',
    background: SURFACE,
    fontFamily: MONO,
    fontSize: 9,
    color: TEXT3,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    borderBottom: `1px solid ${BORDER1}`,
  }

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${BORDER1}`,
        borderRadius: 6,
        overflow: 'hidden',
      }}
    >
      <div style={headerStyle}>
        <span>
          <input
            type="checkbox"
            checked={allChecked}
            onChange={toggleAll}
            style={{ accentColor: BLUE, cursor: 'pointer' }}
          />
        </span>
        {col('name', 'Name')}
        {col('category', 'Category')}
        {col('status', 'Status')}
        {col('metric', 'Key Metric')}
        {col('lastSync', 'Last Sync')}
        {col('owner', 'Owner')}
        <span style={{ textAlign: 'right' }}>Actions</span>
      </div>

      {sorted.map((row, i) => (
        <div
          key={row.id}
          onClick={() => onSelect(row.id)}
          style={{
            display: 'grid',
            gridTemplateColumns: '32px 140px 110px 90px 1fr 110px 90px 80px',
            gap: 8,
            padding: '7px 10px',
            borderBottom: i < sorted.length - 1 ? `1px dashed ${BORDER1}` : 'none',
            fontSize: 10,
            alignItems: 'center',
            cursor: 'pointer',
            background: checked.has(row.id) ? 'rgba(59,130,246,0.06)' : 'transparent',
            transition: 'background 0.1s',
          }}
          onMouseEnter={(e) => {
            if (!checked.has(row.id))
              (e.currentTarget as HTMLDivElement).style.background = 'rgba(255,255,255,0.02)'
          }}
          onMouseLeave={(e) => {
            if (!checked.has(row.id))
              (e.currentTarget as HTMLDivElement).style.background = 'transparent'
          }}
        >
          <span onClick={(e) => { e.stopPropagation(); toggleCheck(row.id) }}>
            <input
              type="checkbox"
              checked={checked.has(row.id)}
              onChange={() => toggleCheck(row.id)}
              style={{ accentColor: BLUE, cursor: 'pointer' }}
            />
          </span>
          <span style={{ fontWeight: 600, color: TEXT1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.name}
          </span>
          <span>
            <CategoryTag category={row.category} />
          </span>
          <span>
            <StatusBadge status={row.status} />
          </span>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 9.5,
              color: TEXT2,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {row.metric}
          </span>
          <span style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3 }}>
            {row.lastSync}
          </span>
          <span style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3 }}>
            {row.owner}
          </span>
          <span style={{ textAlign: 'right' }}>
            {row.status === 'not-connected' ? (
              <button
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                  color: BLUE, fontFamily: MONO, fontSize: 9,
                }}
                onClick={(e) => { e.stopPropagation(); onUpdateStatus?.(row.id, 'connected') }}
              >
                connect →
              </button>
            ) : row.status === 'needs-auth' ? (
              <button
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                  color: AMBER, fontFamily: MONO, fontSize: 9,
                }}
                onClick={(e) => { e.stopPropagation(); onUpdateStatus?.(row.id, 'connected') }}
              >
                fix auth →
              </button>
            ) : (
              <button
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                  color: BLUE, fontFamily: MONO, fontSize: 9,
                }}
                onClick={(e) => { e.stopPropagation(); onSelect(row.id) }}
              >
                configure →
              </button>
            )}
          </span>
        </div>
      ))}

      {checked.size > 0 && (
        <div
          style={{
            padding: '8px 10px',
            background: 'rgba(59,130,246,0.08)',
            borderTop: `1px solid ${BORDER1}`,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span
            style={{ fontFamily: MONO, fontSize: 10, color: BLUE }}
          >
            {checked.size} selected
          </span>
          <button
            style={{
              fontSize: 10,
              padding: '3px 10px',
              background: 'transparent',
              border: `1px solid ${RED}`,
              color: RED,
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            disconnect
          </button>
          <button
            style={{
              fontSize: 10,
              padding: '3px 10px',
              background: 'transparent',
              border: `1px solid ${BORDER2}`,
              color: TEXT3,
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            export config
          </button>
        </div>
      )}
    </div>
  )
}

// ── View: Master / Detail ─────────────────────────────────────────────────────

function DetailPanel({ integration, onUpdateStatus }: { integration: Integration; onUpdateStatus?: (id: string, status: Status) => void }) {
  const { name, status, metric, workspace, connectedBy, connectedAt, channels, signalFlow, access, description } =
    integration
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<null | 'ok' | 'error'>(null)

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${BORDER1}`,
        borderRadius: 6,
        padding: 20,
        height: '100%',
        overflow: 'auto',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontFamily: SYNE,
              fontSize: 22,
              fontWeight: 800,
              color: TEXT1,
              marginBottom: 4,
            }}
          >
            {name}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <StatusBadge status={status} />
            {metric && metric !== '—' && (
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  color: TEXT3,
                }}
              >
                {metric}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          {status === 'connected' && (
            <>
              <button
                onClick={() => {
                  setTesting(true)
                  setTestResult(null)
                  setTimeout(() => {
                    setTesting(false)
                    setTestResult(integration.status === 'connected' ? 'ok' : 'error')
                  }, 1500)
                }}
                style={{
                  padding: '5px 12px',
                  background: 'transparent',
                  border: `1px solid ${testResult === 'ok' ? GREEN : testResult === 'error' ? RED : BORDER2}`,
                  color: testResult === 'ok' ? GREEN : testResult === 'error' ? RED : TEXT2,
                  borderRadius: 4,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {testing ? '…testing' : testResult === 'ok' ? '✓ connected' : testResult === 'error' ? '✗ failed' : 'test connection'}
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Disconnect ${name}?`)) {
                    onUpdateStatus?.(integration.id, 'not-connected')
                    setTestResult(null)
                  }
                }}
                style={{
                  padding: '5px 12px',
                  background: 'transparent',
                  border: `1px solid ${RED}`,
                  color: RED,
                  borderRadius: 4,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                disconnect
              </button>
            </>
          )}
          {status === 'needs-auth' && (
            <button
              onClick={() => onUpdateStatus?.(integration.id, 'connected')}
              style={{
                padding: '5px 12px',
                background: AMBER,
                border: 'none',
                color: '#000',
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              re-authenticate
            </button>
          )}
          {status === 'not-connected' && (
            <button
              onClick={() => onUpdateStatus?.(integration.id, 'connected')}
              style={{
                padding: '5px 16px',
                background: BLUE,
                border: 'none',
                color: '#fff',
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              connect
            </button>
          )}
        </div>
      </div>

      {/* Description */}
      {description && (
        <p
          style={{
            fontSize: 12,
            color: TEXT2,
            marginBottom: 16,
            lineHeight: 1.6,
          }}
        >
          {description}
        </p>
      )}

      {/* Meta cards */}
      {status === 'connected' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            marginBottom: 16,
          }}
        >
          {[
            { h: 'WORKSPACE', v: workspace ?? '—' },
            { h: 'CONNECTED BY', v: `${connectedBy ?? '—'} · ${connectedAt ?? '—'}` },
            { h: 'LAST SYNC', v: integration.lastSync },
          ].map((c) => (
            <div
              key={c.h}
              style={{
                background: ELEVATED,
                border: `1px solid ${BORDER1}`,
                borderRadius: 4,
                padding: '8px 10px',
              }}
            >
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 9,
                  letterSpacing: '0.06em',
                  color: TEXT3,
                  textTransform: 'uppercase',
                  marginBottom: 3,
                }}
              >
                {c.h}
              </div>
              <div style={{ fontSize: 11, fontFamily: MONO, color: TEXT1 }}>
                {c.v}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Channels / configs */}
      {channels && channels.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: '0.06em',
              color: TEXT3,
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            {integration.category === 'Monitoring'
              ? 'MONITORS / CHANNELS WATCHED'
              : integration.category === 'Security'
              ? 'SCOPE'
              : 'CHANNELS WATCHED'}{' '}
            · {channels.length}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {channels.map((ch) => (
              <span
                key={ch}
                style={{
                  display: 'inline-block',
                  padding: '2px 8px',
                  background: ELEVATED,
                  border: `1px solid ${BORDER2}`,
                  borderRadius: 4,
                  fontSize: 10,
                  fontFamily: MONO,
                  color: TEXT2,
                }}
              >
                {ch}
              </span>
            ))}
            <span
              style={{
                display: 'inline-block',
                padding: '2px 8px',
                background: 'rgba(59,130,246,0.08)',
                border: '1px solid rgba(59,130,246,0.3)',
                borderRadius: 4,
                fontSize: 10,
                fontFamily: MONO,
                color: BLUE,
                cursor: 'pointer',
              }}
            >
              + add
            </span>
          </div>
        </div>
      )}

      {/* Signal flow */}
      {signalFlow && signalFlow.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: '0.06em',
              color: TEXT3,
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            SIGNAL FLOW · last 24h
          </div>
          <div
            style={{
              padding: '10px 14px',
              background: ELEVATED,
              border: `1px solid ${BORDER1}`,
              borderRadius: 4,
              fontFamily: MONO,
              fontSize: 10,
              lineHeight: 1.8,
              color: TEXT2,
            }}
          >
            {signalFlow.map((line, i) => (
              <div key={i} style={{ color: line.startsWith('→') ? TEXT3 : TEXT1 }}>
                {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Access permissions */}
      {access && access.length > 0 && (
        <div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: '0.06em',
              color: TEXT3,
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            ACCESS PERMISSIONS
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {access.map((item, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: item.enabled ? GREEN : 'transparent',
                    border: item.enabled ? 'none' : `1px solid ${BORDER2}`,
                    flexShrink: 0,
                  }}
                />
                <span style={{ color: item.enabled ? TEXT1 : TEXT3 }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Not connected state */}
      {status === 'not-connected' && (
        <div
          style={{
            padding: '20px',
            background: ELEVATED,
            border: `1px dashed ${BORDER2}`,
            borderRadius: 6,
            textAlign: 'center',
            marginTop: 8,
          }}
        >
          <div style={{ fontSize: 13, color: TEXT3, marginBottom: 8 }}>
            Not connected yet
          </div>
          <div style={{ fontSize: 11, color: TEXT3, maxWidth: 280, margin: '0 auto', lineHeight: 1.6 }}>
            Connect to start receiving signals from {name}.
          </div>
        </div>
      )}
    </div>
  )
}

function MasterDetailView({
  integrations,
  selectedId,
  onSelect,
  customMCPs = [],
  onUpdateStatus,
}: {
  integrations: Integration[]
  selectedId: string
  onSelect: (id: string) => void
  customMCPs?: CustomMCP[]
  onUpdateStatus?: (id: string, status: Status) => void
}) {
  const categories: Category[] = ['Requirements', 'Monitoring', 'Security', 'SCM', 'CI/CD', 'Custom MCP']
  const selected = integrations.find((i) => i.id === selectedId) ?? integrations[0]
  const selectedCustomMCP = customMCPs.find((m) => m.id === selectedId)

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '220px 1fr',
        gap: 12,
        height: 'calc(100vh - 260px)',
        minHeight: 400,
      }}
    >
      {/* Left sidebar */}
      <div
        style={{
          background: SURFACE,
          border: `1px solid ${BORDER1}`,
          borderRadius: 6,
          overflow: 'auto',
        }}
      >
        {categories.map((cat) => {
          const items = integrations.filter((i) => i.category === cat)
          if (items.length === 0) return null
          return (
            <div key={cat}>
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 9,
                  letterSpacing: '0.08em',
                  color: TEXT3,
                  textTransform: 'uppercase',
                  padding: '10px 12px 4px',
                }}
              >
                {cat}
              </div>
              {items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onSelect(item.id)}
                  style={{
                    padding: '6px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    background:
                      selectedId === item.id ? 'rgba(59,130,246,0.08)' : 'transparent',
                    borderLeft:
                      selectedId === item.id
                        ? `3px solid ${BLUE}`
                        : '3px solid transparent',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={(e) => {
                    if (selectedId !== item.id)
                      (e.currentTarget as HTMLDivElement).style.background =
                        'rgba(255,255,255,0.02)'
                  }}
                  onMouseLeave={(e) => {
                    if (selectedId !== item.id)
                      (e.currentTarget as HTMLDivElement).style.background = 'transparent'
                  }}
                >
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11,
                      fontWeight: selectedId === item.id ? 600 : 400,
                      color: selectedId === item.id ? TEXT1 : TEXT2,
                    }}
                  >
                    <StatusDot status={item.status} size={5} />
                    {item.name}
                  </span>
                  {selectedId === item.id && item.metric && item.metric !== '—' && (
                    <span
                      style={{
                        fontFamily: MONO,
                        fontSize: 8.5,
                        color: TEXT3,
                      }}
                    >
                      {item.metric.split(' ')[0]}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )
        })}
      </div>

      {/* Right detail */}
      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.15 }}
          style={{ overflow: 'auto' }}
        >
          {selectedCustomMCP
            ? <CustomMCPDetail mcp={selectedCustomMCP} />
            : <DetailPanel integration={selected} onUpdateStatus={onUpdateStatus} />
          }
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ── MCP Utilities ─────────────────────────────────────────────────────────────

function parseClaudeMCPConfig(json: string): { servers: MCPServerConfig[]; error?: string } {
  try {
    const parsed = JSON.parse(json)
    // Support both { mcpServers: {...} } and bare { serverName: {...} }
    const map: Record<string, any> = parsed.mcpServers ?? parsed
    if (typeof map !== 'object' || Array.isArray(map)) {
      return { servers: [], error: 'Expected { mcpServers: { ... } } or { serverName: { ... } }' }
    }
    const servers: MCPServerConfig[] = Object.entries(map).map(([name, cfg]: [string, any]) => {
      const transport: MCPTransport = cfg.type ?? (cfg.url ? 'http' : 'stdio')
      return {
        name,
        type: transport,
        command: cfg.command,
        args: cfg.args,
        url: cfg.url,
        headers: cfg.headers,
        env: cfg.env,
        oauth: cfg.oauth,
        headersHelper: cfg.headersHelper,
        alwaysLoad: cfg.alwaysLoad,
      }
    })
    return { servers }
  } catch {
    return { servers: [], error: 'Invalid JSON — paste a valid mcp.json config' }
  }
}

const MCP_JSON_EXAMPLE = `{
  "mcpServers": {
    "my-tool": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "my-mcp-package"],
      "env": {
        "API_KEY": "your-key-here"
      }
    },
    "my-api": {
      "type": "http",
      "url": "https://api.example.com/mcp",
      "headers": {
        "Authorization": "Bearer \${API_TOKEN}"
      }
    }
  }
}`

// ── KV Editor (env vars / headers) ────────────────────────────────────────────

interface KVPair { key: string; val: string }

function KVEditor({
  label,
  pairs,
  onChange,
  placeholder = 'VALUE',
}: {
  label: string
  pairs: KVPair[]
  onChange: (pairs: KVPair[]) => void
  placeholder?: string
}) {
  const add = () => onChange([...pairs, { key: '', val: '' }])
  const remove = (i: number) => onChange(pairs.filter((_, idx) => idx !== i))
  const update = (i: number, field: 'key' | 'val', v: string) =>
    onChange(pairs.map((p, idx) => (idx === i ? { ...p, [field]: v } : p)))

  const inputStyle: React.CSSProperties = {
    flex: 1,
    background: BG,
    border: `1px solid ${BORDER2}`,
    borderRadius: 3,
    padding: '4px 8px',
    color: TEXT1,
    fontSize: 11,
    fontFamily: MONO,
    outline: 'none',
    minWidth: 0,
  }

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: TEXT3, textTransform: 'uppercase' }}>
          {label}
        </span>
        <button
          onClick={add}
          style={{ background: 'transparent', border: `1px solid ${BORDER2}`, color: BLUE, borderRadius: 3, padding: '2px 8px', fontSize: 10, cursor: 'pointer', fontFamily: MONO }}
        >
          + add
        </button>
      </div>
      {pairs.length === 0 && (
        <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, padding: '6px 0' }}>
          None configured
        </div>
      )}
      {pairs.map((p, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 5, alignItems: 'center' }}>
          <input style={inputStyle} placeholder="KEY" value={p.key} onChange={(e) => update(i, 'key', e.target.value)} />
          <span style={{ color: TEXT3, fontSize: 11 }}>=</span>
          <input style={inputStyle} placeholder={placeholder} value={p.val} onChange={(e) => update(i, 'val', e.target.value)} />
          <button
            onClick={() => remove(i)}
            style={{ background: 'transparent', border: 'none', color: TEXT3, fontSize: 14, cursor: 'pointer', padding: '0 4px', lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

// ── Custom MCP Tab ─────────────────────────────────────────────────────────────

function CustomMCPTab({ onSave }: { onSave: (configs: MCPServerConfig[]) => void }) {
  const [method, setMethod] = useState<'paste' | 'manual'>('paste')

  // Paste mode state
  const [jsonText, setJsonText] = useState('')
  const [parsed, setParsed] = useState<MCPServerConfig[]>([])
  const [parseError, setParseError] = useState('')
  const [importing, setImporting] = useState<Set<string>>(new Set())
  const [imported, setImported] = useState<Set<string>>(new Set())

  // Manual mode state
  const [mName, setMName] = useState('')
  const [mTransport, setMTransport] = useState<MCPTransport>('http')
  const [mUrl, setMUrl] = useState('')
  const [mCommand, setMCommand] = useState('')
  const [mArgs, setMArgs] = useState('')
  const [mEnv, setMEnv] = useState<KVPair[]>([])
  const [mHeaders, setMHeaders] = useState<KVPair[]>([])
  const [mOAuthClientId, setMOAuthClientId] = useState('')
  const [mOAuthScopes, setMOAuthScopes] = useState('')
  const [mAlwaysLoad, setMAlwaysLoad] = useState(false)
  const [mTesting, setMTesting] = useState(false)
  const [mTestResult, setMTestResult] = useState<'ok' | 'error' | null>(null)
  const [mSaving, setMSaving] = useState(false)

  const handleParse = () => {
    if (!jsonText.trim()) { setParseError('Paste your mcp.json first'); return }
    const result = parseClaudeMCPConfig(jsonText)
    if (result.error) { setParseError(result.error); setParsed([]); return }
    setParseError('')
    setParsed(result.servers)
  }

  const handleImport = (cfg: MCPServerConfig) => {
    setImporting((p) => new Set([...p, cfg.name]))
    setTimeout(() => {
      setImporting((p) => { const n = new Set(p); n.delete(cfg.name); return n })
      setImported((p) => new Set([...p, cfg.name]))
      onSave([cfg])
    }, 1200)
  }

  const handleImportAll = () => {
    const toImport = parsed.filter((s) => !imported.has(s.name))
    toImport.forEach((cfg) => handleImport(cfg))
  }

  const handleTest = () => {
    setMTesting(true)
    setMTestResult(null)
    setTimeout(() => {
      setMTesting(false)
      setMTestResult(mUrl || mCommand ? 'ok' : 'error')
    }, 1800)
  }

  const handleManualSave = () => {
    if (!mName.trim()) return
    const cfg: MCPServerConfig = {
      name: mName.trim(),
      type: mTransport,
      alwaysLoad: mAlwaysLoad,
    }
    if (mTransport === 'stdio') {
      cfg.command = mCommand
      cfg.args = mArgs.split(' ').filter(Boolean)
    } else {
      cfg.url = mUrl
      if (mHeaders.length > 0)
        cfg.headers = Object.fromEntries(mHeaders.filter((p) => p.key).map((p) => [p.key, p.val]))
      if (mOAuthClientId)
        cfg.oauth = { clientId: mOAuthClientId, scopes: mOAuthScopes }
    }
    if (mEnv.length > 0)
      cfg.env = Object.fromEntries(mEnv.filter((p) => p.key).map((p) => [p.key, p.val]))
    setMSaving(true)
    setTimeout(() => { setMSaving(false); onSave([cfg]) }, 800)
  }

  const tabBtn = (m: 'paste' | 'manual', label: string) => (
    <button
      onClick={() => setMethod(m)}
      style={{
        padding: '8px 16px',
        background: method === m ? ELEVATED : 'transparent',
        border: 'none',
        borderBottom: method === m ? `2px solid ${BLUE}` : '2px solid transparent',
        color: method === m ? TEXT1 : TEXT3,
        fontSize: 12,
        cursor: 'pointer',
        fontFamily: INTER,
        fontWeight: method === m ? 600 : 400,
        transition: 'all 0.1s',
      }}
    >
      {label}
    </button>
  )

  const fieldLabel = (t: string) => (
    <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: TEXT3, textTransform: 'uppercase', marginBottom: 5 }}>
      {t}
    </div>
  )

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: BG,
    border: `1px solid ${BORDER2}`,
    borderRadius: 4,
    padding: '7px 10px',
    color: TEXT1,
    fontSize: 12,
    fontFamily: MONO,
    outline: 'none',
    boxSizing: 'border-box',
    marginBottom: 14,
  }

  const isStdio = mTransport === 'stdio'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      {/* Sub-tabs */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${BORDER1}`, flexShrink: 0 }}>
        {tabBtn('paste', '📋 Paste mcp.json')}
        {tabBtn('manual', '⚙ Manual Setup')}
      </div>

      {/* Paste mode */}
      {method === 'paste' && (
        <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
          <div style={{ marginBottom: 10, fontSize: 11, color: TEXT2, lineHeight: 1.6 }}>
            Paste your <span style={{ fontFamily: MONO, color: BLUE }}>.mcp.json</span> or Claude Code settings — same format Claude Code uses. The system will discover all servers and import them.
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => { setJsonText(e.target.value); setParseError(''); setParsed([]) }}
            placeholder={MCP_JSON_EXAMPLE}
            rows={8}
            style={{
              width: '100%',
              background: BG,
              border: `1px solid ${parseError ? RED : BORDER2}`,
              borderRadius: 4,
              padding: '10px 12px',
              color: TEXT1,
              fontSize: 11,
              fontFamily: MONO,
              outline: 'none',
              resize: 'vertical',
              boxSizing: 'border-box',
              lineHeight: 1.6,
            }}
          />
          {parseError && (
            <div style={{ color: RED, fontSize: 10, fontFamily: MONO, marginTop: 4, marginBottom: 8 }}>
              ✗ {parseError}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 16 }}>
            <button
              onClick={handleParse}
              style={{ padding: '6px 16px', background: BLUE, border: 'none', color: '#fff', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Parse Config
            </button>
            <button
              onClick={() => { setJsonText(''); setParsed([]); setParseError('') }}
              style={{ padding: '6px 12px', background: 'transparent', border: `1px solid ${BORDER2}`, color: TEXT3, borderRadius: 4, fontSize: 12, cursor: 'pointer' }}
            >
              Clear
            </button>
          </div>

          {/* Discovered servers */}
          {parsed.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontFamily: MONO, fontSize: 10, color: GREEN }}>
                  ✓ {parsed.length} server{parsed.length !== 1 ? 's' : ''} discovered
                </span>
                {parsed.some((s) => !imported.has(s.name)) && (
                  <button
                    onClick={handleImportAll}
                    style={{ padding: '4px 12px', background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.3)', color: BLUE, borderRadius: 4, fontSize: 11, cursor: 'pointer', fontWeight: 600 }}
                  >
                    Import All
                  </button>
                )}
              </div>
              {parsed.map((srv) => (
                <div
                  key={srv.name}
                  style={{
                    background: ELEVATED,
                    border: `1px solid ${imported.has(srv.name) ? 'rgba(79,138,85,0.3)' : BORDER1}`,
                    borderRadius: 6,
                    padding: '10px 14px',
                    marginBottom: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: TEXT1 }}>{srv.name}</span>
                        <span style={{
                          display: 'inline-block', padding: '1px 6px',
                          background: srv.type === 'stdio' ? 'rgba(99,102,241,0.15)' : 'rgba(59,130,246,0.15)',
                          border: `1px solid ${srv.type === 'stdio' ? 'rgba(99,102,241,0.4)' : 'rgba(59,130,246,0.4)'}`,
                          borderRadius: 3, fontSize: 9, fontFamily: MONO,
                          color: srv.type === 'stdio' ? PURPLE : BLUE,
                        }}>{srv.type}</span>
                      </div>
                      <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, lineHeight: 1.7 }}>
                        {srv.type === 'stdio'
                          ? <span>{srv.command} {(srv.args ?? []).join(' ')}</span>
                          : <span>{srv.url}</span>
                        }
                        {srv.env && Object.keys(srv.env).length > 0 && (
                          <span style={{ marginLeft: 8, color: TEXT3 }}>
                            · {Object.keys(srv.env).length} env var{Object.keys(srv.env).length !== 1 ? 's' : ''}
                          </span>
                        )}
                        {srv.headers && Object.keys(srv.headers).length > 0 && (
                          <span style={{ marginLeft: 8, color: TEXT3 }}>
                            · {Object.keys(srv.headers).length} header{Object.keys(srv.headers).length !== 1 ? 's' : ''}
                          </span>
                        )}
                        {srv.oauth && <span style={{ marginLeft: 8, color: AMBER }}>· OAuth2</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => handleImport(srv)}
                      disabled={importing.has(srv.name) || imported.has(srv.name)}
                      style={{
                        padding: '4px 12px', flexShrink: 0,
                        background: imported.has(srv.name) ? 'rgba(79,138,85,0.12)' : BLUE,
                        border: imported.has(srv.name) ? '1px solid rgba(79,138,85,0.3)' : 'none',
                        color: imported.has(srv.name) ? GREEN : '#fff',
                        borderRadius: 4, fontSize: 11, fontWeight: 600,
                        cursor: imported.has(srv.name) ? 'default' : 'pointer',
                        opacity: importing.has(srv.name) ? 0.6 : 1,
                      }}
                    >
                      {importing.has(srv.name) ? 'Importing...' : imported.has(srv.name) ? '✓ Imported' : 'Import'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual mode */}
      {method === 'manual' && (
        <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
          <div style={{ marginBottom: 14 }}>
            {fieldLabel('MCP server name')}
            <input style={inputStyle} placeholder="my-internal-api" value={mName} onChange={(e) => setMName(e.target.value)} />
          </div>

          <div style={{ marginBottom: 14 }}>
            {fieldLabel('Transport type')}
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {(['http', 'sse', 'streamable-http', 'stdio'] as MCPTransport[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setMTransport(t)}
                  style={{
                    padding: '5px 12px',
                    background: mTransport === t ? 'rgba(59,130,246,0.15)' : 'transparent',
                    border: mTransport === t ? '1px solid rgba(59,130,246,0.5)' : `1px solid ${BORDER2}`,
                    borderRadius: 4, fontSize: 10, cursor: 'pointer',
                    color: mTransport === t ? BLUE : TEXT3,
                    fontFamily: MONO,
                    transition: 'all 0.1s',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {isStdio ? (
            <>
              <div style={{ marginBottom: 0 }}>
                {fieldLabel('Command')}
                <input style={inputStyle} placeholder="npx" value={mCommand} onChange={(e) => setMCommand(e.target.value)} />
              </div>
              <div style={{ marginBottom: 0 }}>
                {fieldLabel('Args (space-separated)')}
                <input style={inputStyle} placeholder="-y my-mcp-package" value={mArgs} onChange={(e) => setMArgs(e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <div style={{ marginBottom: 0 }}>
                {fieldLabel('Endpoint URL')}
                <input style={inputStyle} placeholder="https://api.example.com/mcp" value={mUrl} onChange={(e) => setMUrl(e.target.value)} />
              </div>
              <KVEditor label="Headers" pairs={mHeaders} onChange={setMHeaders} placeholder="value or ${ENV_VAR}" />

              {/* OAuth2 */}
              <div style={{ marginBottom: 14, padding: '10px 12px', background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4 }}>
                <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: TEXT3, textTransform: 'uppercase', marginBottom: 8 }}>
                  OAuth2 (optional)
                </div>
                <input style={{ ...inputStyle, marginBottom: 8 }} placeholder="Client ID" value={mOAuthClientId} onChange={(e) => setMOAuthClientId(e.target.value)} />
                <input style={inputStyle} placeholder="Scopes (space-separated)" value={mOAuthScopes} onChange={(e) => setMOAuthScopes(e.target.value)} />
              </div>
            </>
          )}

          <KVEditor label="Environment Variables" pairs={mEnv} onChange={setMEnv} placeholder="${ENV_VAR} or literal value" />

          {/* Options */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <input
              type="checkbox" id="alwaysLoad" checked={mAlwaysLoad}
              onChange={(e) => setMAlwaysLoad(e.target.checked)}
              style={{ accentColor: BLUE, cursor: 'pointer' }}
            />
            <label htmlFor="alwaysLoad" style={{ fontSize: 11, color: TEXT2, cursor: 'pointer' }}>
              alwaysLoad — load tools at session start (not deferred)
            </label>
          </div>

          {/* Test + Save */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {!isStdio && (
              <button
                onClick={handleTest}
                disabled={mTesting || !mUrl}
                style={{
                  padding: '7px 14px', background: 'transparent',
                  border: `1px solid ${mTestResult === 'ok' ? GREEN : mTestResult === 'error' ? RED : BORDER2}`,
                  color: mTestResult === 'ok' ? GREEN : mTestResult === 'error' ? RED : TEXT2,
                  borderRadius: 4, fontSize: 12, cursor: mUrl ? 'pointer' : 'not-allowed', opacity: mUrl ? 1 : 0.5,
                }}
              >
                {mTesting ? 'Testing...' : mTestResult === 'ok' ? '✓ Connected' : mTestResult === 'error' ? '✗ Failed' : 'Test Connection'}
              </button>
            )}
            <button
              onClick={handleManualSave}
              disabled={!mName.trim() || mSaving}
              style={{
                padding: '7px 20px', background: mName.trim() ? BLUE : BORDER1,
                border: 'none', color: mName.trim() ? '#fff' : TEXT3,
                borderRadius: 4, fontSize: 12, fontWeight: 600,
                cursor: mName.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              {mSaving ? 'Saving...' : 'Save MCP'}
            </button>
            {mTestResult === 'error' && (
              <span style={{ fontSize: 10, color: RED, fontFamily: MONO }}>
                Connection failed — check URL and credentials
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Custom MCP Detail Panel ────────────────────────────────────────────────────

function CustomMCPDetail({ mcp }: { mcp: CustomMCP }) {
  const cfg = mcp.config
  const mcpStatusColor = mcp.status === 'connected' ? GREEN : mcp.status === 'error' ? RED : AMBER

  return (
    <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 6, padding: 20, height: '100%', overflow: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontFamily: SYNE, fontSize: 22, fontWeight: 800, color: TEXT1, marginBottom: 6 }}>
            {cfg.name}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '2px 8px',
              background: `${mcpStatusColor}18`, border: `1px solid ${mcpStatusColor}40`,
              borderRadius: 4, fontSize: 10, fontFamily: MONO, color: mcpStatusColor
            }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: mcpStatusColor, display: 'inline-block' }} />
              {mcp.status}
            </span>
            <span style={{
              display: 'inline-block', padding: '2px 8px',
              background: cfg.type === 'stdio' ? 'rgba(99,102,241,0.12)' : 'rgba(59,130,246,0.12)',
              border: `1px solid ${cfg.type === 'stdio' ? 'rgba(99,102,241,0.3)' : 'rgba(59,130,246,0.3)'}`,
              borderRadius: 4, fontSize: 10, fontFamily: MONO,
              color: cfg.type === 'stdio' ? PURPLE : BLUE
            }}>
              {cfg.type}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button style={{ padding: '5px 12px', background: 'transparent', border: `1px solid ${BORDER2}`, color: TEXT2, borderRadius: 4, fontSize: 11, cursor: 'pointer' }}>
            reconnect
          </button>
          <button style={{ padding: '5px 12px', background: 'transparent', border: `1px solid ${RED}`, color: RED, borderRadius: 4, fontSize: 11, cursor: 'pointer' }}>
            remove
          </button>
        </div>
      </div>

      {/* Config cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
        {[
          { h: 'TRANSPORT', v: cfg.type },
          { h: 'ADDED', v: mcp.addedAt },
          { h: 'LAST SYNC', v: mcp.lastSync },
        ].map((c) => (
          <div key={c.h} style={{ background: ELEVATED, border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '8px 10px' }}>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 3 }}>{c.h}</div>
            <div style={{ fontSize: 11, fontFamily: MONO, color: TEXT1 }}>{c.v}</div>
          </div>
        ))}
      </div>

      {/* Connection details */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 6 }}>
          {cfg.type === 'stdio' ? 'COMMAND' : 'ENDPOINT'}
        </div>
        <div style={{ background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '8px 12px', fontFamily: MONO, fontSize: 11, color: TEXT1 }}>
          {cfg.type === 'stdio'
            ? `${cfg.command ?? ''} ${(cfg.args ?? []).join(' ')}`
            : cfg.url
          }
        </div>
      </div>

      {/* Env vars */}
      {cfg.env && Object.keys(cfg.env).length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 6 }}>
            ENVIRONMENT VARIABLES · {Object.keys(cfg.env).length}
          </div>
          <div style={{ background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4, overflow: 'hidden' }}>
            {Object.entries(cfg.env).map(([k, v], i, arr) => (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 0, borderBottom: i < arr.length - 1 ? `1px dashed ${BORDER1}` : 'none' }}>
                <div style={{ padding: '6px 10px', fontFamily: MONO, fontSize: 10, color: PURPLE, borderRight: `1px solid ${BORDER1}` }}>{k}</div>
                <div style={{ padding: '6px 10px', fontFamily: MONO, fontSize: 10, color: TEXT2 }}>{v.startsWith('${') ? v : '••••••••'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Headers */}
      {cfg.headers && Object.keys(cfg.headers).length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 6 }}>
            HEADERS · {Object.keys(cfg.headers).length}
          </div>
          <div style={{ background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4, overflow: 'hidden' }}>
            {Object.entries(cfg.headers).map(([k, v], i, arr) => (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 0, borderBottom: i < arr.length - 1 ? `1px dashed ${BORDER1}` : 'none' }}>
                <div style={{ padding: '6px 10px', fontFamily: MONO, fontSize: 10, color: BLUE, borderRight: `1px solid ${BORDER1}` }}>{k}</div>
                <div style={{ padding: '6px 10px', fontFamily: MONO, fontSize: 10, color: TEXT2 }}>{k.toLowerCase() === 'authorization' ? '••••••••' : v}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OAuth2 */}
      {cfg.oauth && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 6 }}>OAUTH2</div>
          <div style={{ background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '8px 12px', fontFamily: MONO, fontSize: 10, color: TEXT2 }}>
            Client ID: {cfg.oauth.clientId}<br />
            {cfg.oauth.scopes && <>Scopes: {cfg.oauth.scopes}</>}
          </div>
        </div>
      )}

      {/* Export as mcp.json */}
      <div>
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: TEXT3, textTransform: 'uppercase', marginBottom: 6 }}>
          EXPORT AS MCP.JSON
        </div>
        <pre style={{
          background: BG, border: `1px solid ${BORDER1}`, borderRadius: 4,
          padding: '10px 12px', fontFamily: MONO, fontSize: 10,
          color: TEXT2, overflow: 'auto', margin: 0, lineHeight: 1.7
        }}>
{JSON.stringify({ mcpServers: { [cfg.name]: {
  type: cfg.type,
  ...(cfg.command ? { command: cfg.command } : {}),
  ...(cfg.args ? { args: cfg.args } : {}),
  ...(cfg.url ? { url: cfg.url } : {}),
  ...(cfg.headers ? { headers: cfg.headers } : {}),
  ...(cfg.env ? { env: cfg.env } : {}),
  ...(cfg.oauth ? { oauth: cfg.oauth } : {}),
  ...(cfg.alwaysLoad ? { alwaysLoad: true } : {}),
} } }, null, 2)}
        </pre>
      </div>
    </div>
  )
}

// ── Add Integration Modal ──────────────────────────────────────────────────────

const AVAILABLE_TO_ADD = [
  { id: 'gong', name: 'Gong', category: 'Requirements', description: 'Customer call recordings & summaries' },
  { id: 'grafana', name: 'Grafana', category: 'Monitoring', description: 'Dashboard alerts and annotations' },
  { id: 'pagerduty', name: 'PagerDuty', category: 'Monitoring', description: 'Incident alerts as production triggers' },
  { id: 'veracode', name: 'Veracode', category: 'Security', description: 'Enterprise SAST and DAST scanning' },
  { id: 'codeql', name: 'CodeQL', category: 'Security', description: 'GitHub semantic code analysis' },
  { id: 'linear', name: 'Linear', category: 'Requirements', description: 'Issue tracking and roadmap signals' },
  { id: 'confluence', name: 'Confluence', category: 'Requirements', description: 'Wiki pages as requirement sources' },
  { id: 'pendo', name: 'Pendo', category: 'Monitoring', description: 'Product analytics and user feedback' },
  { id: 'launchdarkly', name: 'LaunchDarkly', category: 'CI/CD', description: 'Feature flag events and rollouts' },
  { id: 'splunk', name: 'Splunk', category: 'Monitoring', description: 'Log aggregation and SIEM alerts' },
]

function AddIntegrationModal({
  onClose,
  onAddCustomMCP,
  onConnectIntegration,
}: {
  onClose: () => void
  onAddCustomMCP: (configs: MCPServerConfig[]) => void
  onConnectIntegration?: (id: string) => void
}) {
  const [tab, setTab] = useState<'browse' | 'custom'>('browse')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [connecting, setConnecting] = useState<string | null>(null)
  const [connected, setConnected] = useState<Set<string>>(new Set())

  const filtered = AVAILABLE_TO_ADD.filter((a) => {
    const matchSearch = a.name.toLowerCase().includes(search.toLowerCase())
    const matchCat = categoryFilter === 'all' || a.category === categoryFilter
    return matchSearch && matchCat
  })

  const handleConnect = (id: string) => {
    setConnecting(id)
    setTimeout(() => {
      setConnecting(null)
      setConnected((prev) => new Set([...prev, id]))
      onConnectIntegration?.(id)
    }, 1500)
  }

  const handleCustomSave = (configs: MCPServerConfig[]) => {
    onAddCustomMCP(configs)
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const tabStyle = (t: 'browse' | 'custom'): React.CSSProperties => ({
    padding: '12px 20px',
    background: 'transparent',
    border: 'none',
    borderBottom: tab === t ? `2px solid ${BLUE}` : '2px solid transparent',
    color: tab === t ? TEXT1 : TEXT3,
    fontSize: 13,
    fontWeight: tab === t ? 600 : 400,
    cursor: 'pointer',
    fontFamily: INTER,
    transition: 'all 0.1s',
  })

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(7,8,15,0.8)',
        backdropFilter: 'blur(4px)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.15 }}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: tab === 'custom' ? 620 : 560,
          maxHeight: '85vh',
          background: SURFACE,
          border: `1px solid ${BORDER2}`,
          borderRadius: 8,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          transition: 'width 0.2s',
        }}
      >
        {/* Modal header */}
        <div style={{ padding: '16px 20px 0', borderBottom: `1px solid ${BORDER1}`, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <div style={{ fontFamily: SYNE, fontSize: 18, fontWeight: 800, color: TEXT1 }}>
                Add Integration
              </div>
              <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, marginTop: 2 }}>
                Browse catalog or bring your own MCP
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: TEXT3, fontSize: 18, cursor: 'pointer', padding: '4px 8px' }}>
              ✕
            </button>
          </div>
          {/* Tab bar */}
          <div style={{ display: 'flex', gap: 0 }}>
            <button style={tabStyle('browse')} onClick={() => setTab('browse')}>
              Browse Catalog
            </button>
            <button style={tabStyle('custom')} onClick={() => setTab('custom')}>
              Custom MCP
              <span style={{
                display: 'inline-block', marginLeft: 6, padding: '1px 6px',
                background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)',
                borderRadius: 3, fontSize: 9, color: PURPLE, fontFamily: MONO,
                verticalAlign: 'middle',
              }}>BYOM</span>
            </button>
          </div>
        </div>

        {/* Browse tab */}
        {tab === 'browse' && (
          <>
            <div style={{ padding: '12px 20px', borderBottom: `1px solid ${BORDER1}`, display: 'flex', gap: 8, flexShrink: 0 }}>
              <input
                placeholder="Search integrations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
                style={{ flex: 1, background: ELEVATED, border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '6px 10px', color: TEXT1, fontSize: 12, fontFamily: INTER, outline: 'none' }}
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ background: ELEVATED, border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '6px 10px', color: TEXT2, fontSize: 11, fontFamily: MONO, cursor: 'pointer', outline: 'none' }}
              >
                <option value="all">All categories</option>
                <option value="Requirements">Requirements</option>
                <option value="Monitoring">Monitoring</option>
                <option value="Security">Security</option>
                <option value="CI/CD">CI/CD</option>
              </select>
            </div>

            <div style={{ overflow: 'auto', flex: 1 }}>
              {filtered.map((item, i) => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: i < filtered.length - 1 ? `1px solid ${BORDER1}` : 'none' }}>
                  <div style={{ width: 36, height: 36, background: ELEVATED, border: `1px solid ${BORDER1}`, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, fontFamily: MONO, color: TEXT2, flexShrink: 0 }}>
                    {item.name[0]}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: TEXT1 }}>{item.name}</span>
                      <CategoryTag category={item.category as Category} />
                    </div>
                    <div style={{ fontSize: 11, color: TEXT3 }}>{item.description}</div>
                  </div>
                  <button
                    onClick={() => handleConnect(item.id)}
                    disabled={connecting === item.id || connected.has(item.id)}
                    style={{
                      padding: '5px 14px',
                      background: connected.has(item.id) ? 'rgba(79,138,85,0.12)' : BLUE,
                      border: connected.has(item.id) ? '1px solid rgba(79,138,85,0.3)' : 'none',
                      color: connected.has(item.id) ? GREEN : '#fff',
                      borderRadius: 4, fontSize: 11, fontWeight: 600,
                      cursor: connected.has(item.id) ? 'default' : 'pointer',
                      whiteSpace: 'nowrap', opacity: connecting === item.id ? 0.7 : 1, transition: 'all 0.2s',
                    }}
                  >
                    {connecting === item.id ? 'Connecting...' : connected.has(item.id) ? '✓ Connected' : 'Connect'}
                  </button>
                </div>
              ))}
              {filtered.length === 0 && (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: TEXT3, fontFamily: MONO, fontSize: 11 }}>
                  No integrations match your search
                </div>
              )}
            </div>

            <div style={{ padding: '12px 20px', borderTop: `1px solid ${BORDER1}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{filtered.length} available</span>
              <button onClick={onClose} style={{ padding: '5px 14px', background: 'transparent', border: `1px solid ${BORDER2}`, color: TEXT2, borderRadius: 4, fontSize: 11, cursor: 'pointer' }}>Done</button>
            </div>
          </>
        )}

        {/* Custom MCP tab */}
        {tab === 'custom' && (
          <>
            <div style={{ padding: '10px 20px', borderBottom: `1px solid ${BORDER1}`, flexShrink: 0, background: 'rgba(99,102,241,0.05)' }}>
              <div style={{ fontSize: 11, color: TEXT2, lineHeight: 1.5 }}>
                <span style={{ color: PURPLE, fontWeight: 600 }}>Bring Your Own MCP</span>
                {' '}— import any MCP server using the same config format as Claude Code.
                Paste your <code style={{ fontFamily: MONO, background: ELEVATED, padding: '1px 4px', borderRadius: 2 }}>.mcp.json</code> or configure manually with endpoint + auth.
              </div>
            </div>
            <CustomMCPTab onSave={handleCustomSave} />
            <div style={{ padding: '12px 20px', borderTop: `1px solid ${BORDER1}`, display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
              <button onClick={onClose} style={{ padding: '5px 14px', background: 'transparent', border: `1px solid ${BORDER2}`, color: TEXT2, borderRadius: 4, fontSize: 11, cursor: 'pointer' }}>Close</button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

function customMCPtoIntegration(m: CustomMCP): Integration {
  const cfg = m.config
  return {
    id: m.id,
    name: cfg.name,
    category: 'Custom MCP',
    status: (['connected', 'needs-auth', 'not-connected', 'testing', 'error'] as const).includes(m.status as any)
      ? m.status as Status
      : 'not-connected',
    metric: m.toolCount ? `${m.toolCount} tools` : cfg.type === 'stdio' ? `stdio · ${cfg.command ?? ''}` : cfg.url ?? '—',
    lastSync: m.lastSync,
    owner: '—',
    description: `${cfg.type} MCP server`,
    workspace: cfg.type === 'stdio' ? `${cfg.command} ${(cfg.args ?? []).join(' ')}` : cfg.url,
    connectedBy: 'manual',
    connectedAt: m.addedAt,
    access: [],
  }
}

export default function IntegrationsPage() {
  const [view, setView] = useState<ViewMode>('grid')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [selectedId, setSelectedId] = useState('slack')
  const [showAddModal, setShowAddModal] = useState(false)
  const [search, setSearch] = useState('')
  const [customMCPs, setCustomMCPs] = useState<CustomMCP[]>([])
  const [integrations, setIntegrations] = useState<Integration[]>(ALL_INTEGRATIONS)

  const updateIntegrationStatus = useCallback((id: string, status: Status) => {
    setIntegrations((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)))
    setCustomMCPs((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)))
  }, [])

  const handleAddCustomMCP = useCallback((configs: MCPServerConfig[]) => {
    const newEntries: CustomMCP[] = configs.map((cfg) => ({
      id: `custom-${cfg.name}-${Date.now()}`,
      config: cfg,
      status: 'connected' as Status,
      addedAt: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric' }),
      lastSync: 'just now',
      toolCount: Math.floor(Math.random() * 12) + 1,
    }))
    setCustomMCPs((prev) => {
      // Deduplicate by name — update if exists
      const existing = new Set(prev.map((m) => m.config.name))
      const toAdd = newEntries.filter((e) => !existing.has(e.config.name))
      const toUpdate = newEntries.filter((e) => existing.has(e.config.name))
      return [
        ...prev.map((m) => toUpdate.find((u) => u.config.name === m.config.name) ?? m),
        ...toAdd,
      ]
    })
  }, [])

  const customIntegrations = useMemo(() => customMCPs.map(customMCPtoIntegration), [customMCPs])

  const allIntegrations = useMemo(() => [...integrations, ...customIntegrations], [integrations, customIntegrations])

  const filtered = useMemo(() => {
    return allIntegrations.filter((i) => {
      const matchStatus = statusFilter === 'all' || i.status === statusFilter
      const matchCat = categoryFilter === 'all' || i.category === categoryFilter
      const matchSearch =
        search === '' ||
        i.name.toLowerCase().includes(search.toLowerCase()) ||
        i.category.toLowerCase().includes(search.toLowerCase())
      return matchStatus && matchCat && matchSearch
    })
  }, [allIntegrations, statusFilter, categoryFilter, search])

  const connectedCount = allIntegrations.filter((i) => i.status === 'connected').length
  const needsAuthCount = allIntegrations.filter((i) => i.status === 'needs-auth').length
  const notConnectedCount = allIntegrations.filter((i) => i.status === 'not-connected').length

  return (
    <div
      style={{
        minHeight: '100vh',
        background: BG,
        color: TEXT1,
        fontFamily: INTER,
        padding: '32px',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 20,
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: SYNE,
              fontSize: 26,
              fontWeight: 800,
              color: TEXT1,
              margin: 0,
              marginBottom: 4,
            }}
          >
            Integrations
          </h1>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 11,
              color: TEXT3,
            }}
          >
            {connectedCount} connected · {needsAuthCount} need auth · {notConnectedCount} available
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* View toggle */}
          <div
            style={{
              display: 'flex',
              background: SURFACE,
              border: `1px solid ${BORDER1}`,
              borderRadius: 5,
              overflow: 'hidden',
            }}
          >
            {(['grid', 'table', 'detail'] as ViewMode[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{
                  padding: '6px 14px',
                  background: view === v ? ELEVATED : 'transparent',
                  border: 'none',
                  color: view === v ? TEXT1 : TEXT3,
                  fontSize: 11,
                  fontFamily: MONO,
                  cursor: 'pointer',
                  borderRight: v !== 'detail' ? `1px solid ${BORDER1}` : 'none',
                  transition: 'all 0.1s',
                }}
              >
                {v === 'grid' ? '⊞ grid' : v === 'table' ? '≡ table' : '◫ detail'}
              </button>
            ))}
          </div>

          {/* Add Integration */}
          <button
            onClick={() => setShowAddModal(true)}
            style={{
              background: BLUE,
              border: 'none',
              borderRadius: 5,
              padding: '8px 16px',
              color: '#fff',
              fontSize: 13,
              fontFamily: INTER,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.background = '#2d5a9e')
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.background = BLUE)
            }
          >
            + Add Integration
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 20,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        {/* Search */}
        <input
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            background: SURFACE,
            border: `1px solid ${BORDER1}`,
            borderRadius: 4,
            padding: '5px 10px',
            color: TEXT1,
            fontSize: 11,
            fontFamily: INTER,
            outline: 'none',
            width: 160,
          }}
        />

        {/* Status filter */}
        <div style={{ display: 'flex', gap: 4 }}>
          {[
            { val: 'all', label: 'All' },
            { val: 'connected', label: '● Connected' },
            { val: 'needs-auth', label: '● Auth needed' },
            { val: 'not-connected', label: '○ Not connected' },
          ].map(({ val, label }) => (
            <button
              key={val}
              onClick={() => setStatusFilter(val)}
              style={{
                padding: '4px 10px',
                background: statusFilter === val ? ELEVATED : 'transparent',
                border:
                  statusFilter === val ? `1px solid ${BORDER2}` : '1px solid transparent',
                borderRadius: 4,
                color:
                  val === 'all'
                    ? statusFilter === val
                      ? TEXT1
                      : TEXT3
                    : val === 'connected'
                    ? GREEN
                    : val === 'needs-auth'
                    ? AMBER
                    : TEXT3,
                fontSize: 10,
                fontFamily: MONO,
                cursor: 'pointer',
                opacity: statusFilter === val ? 1 : 0.7,
                transition: 'all 0.1s',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ width: 1, height: 18, background: BORDER1 }} />

        {/* Category filter */}
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          style={{
            background: SURFACE,
            border: `1px solid ${BORDER1}`,
            borderRadius: 4,
            padding: '5px 10px',
            color: TEXT2,
            fontSize: 10,
            fontFamily: MONO,
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          <option value="all">category: all ▾</option>
          <option value="Requirements">Requirements</option>
          <option value="Monitoring">Monitoring</option>
          <option value="Security">Security</option>
          <option value="SCM">SCM</option>
          <option value="CI/CD">CI/CD</option>
          {customMCPs.length > 0 && <option value="Custom MCP">Custom MCP ({customMCPs.length})</option>}
        </select>

        <span
          style={{
            fontFamily: MONO,
            fontSize: 9.5,
            color: TEXT3,
            marginLeft: 4,
          }}
        >
          {filtered.length} of {allIntegrations.length}
        </span>
      </div>

      {/* Custom MCPs banner */}
      <AnimatePresence>
        {customMCPs.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            style={{ marginBottom: 16, overflow: 'hidden' }}
          >
            <div style={{
              background: 'rgba(99,102,241,0.06)',
              border: '1px solid rgba(99,102,241,0.25)',
              borderRadius: 6,
              padding: '10px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}>
              <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: PURPLE, textTransform: 'uppercase', flexShrink: 0 }}>
                Custom MCPs
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1 }}>
                {customMCPs.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => { setSelectedId(m.id); setView('detail') }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '3px 10px',
                      background: ELEVATED, border: '1px solid rgba(99,102,241,0.3)',
                      borderRadius: 4, cursor: 'pointer',
                      fontFamily: MONO, fontSize: 10, color: TEXT1,
                    }}
                  >
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: GREEN, display: 'inline-block' }} />
                    {m.config.name}
                    <span style={{ color: TEXT3, fontSize: 9 }}>{m.config.type}</span>
                  </button>
                ))}
              </div>
              <button
                onClick={() => { setShowAddModal(true) }}
                style={{ padding: '3px 10px', background: 'transparent', border: '1px solid rgba(99,102,241,0.3)', color: PURPLE, borderRadius: 4, fontSize: 10, cursor: 'pointer', flexShrink: 0 }}
              >
                + add MCP
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Views */}
      <AnimatePresence mode="wait">
        {view === 'grid' && (
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <GridView
              integrations={filtered}
              onSelect={(id) => {
                setSelectedId(id)
                setView('detail')
              }}
              onConnect={(id) => updateIntegrationStatus(id, 'connected')}
              onFixAuth={(id) => updateIntegrationStatus(id, 'connected')}
            />
          </motion.div>
        )}

        {view === 'table' && (
          <motion.div
            key="table"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <TableView
              integrations={filtered}
              onSelect={(id) => {
                setSelectedId(id)
                setView('detail')
              }}
              onUpdateStatus={updateIntegrationStatus}
            />
          </motion.div>
        )}

        {view === 'detail' && (
          <motion.div
            key="detail"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <MasterDetailView
              integrations={filtered.length > 0 ? filtered : allIntegrations}
              selectedId={selectedId}
              onSelect={setSelectedId}
              customMCPs={customMCPs}
              onUpdateStatus={updateIntegrationStatus}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Integration Modal */}
      <AnimatePresence>
        {showAddModal && (
          <AddIntegrationModal
            onClose={() => setShowAddModal(false)}
            onAddCustomMCP={handleAddCustomMCP}
            onConnectIntegration={(id) => updateIntegrationStatus(id, 'connected')}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
