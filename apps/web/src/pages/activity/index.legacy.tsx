import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import * as Select from '@radix-ui/react-select'
import {
  ChevronDown,
  Code2,
  DollarSign,
  Download,
  FileText,
  GitPullRequest,
  Search,
  Shield,
  TestTube2,
  X,
  Zap,
} from 'lucide-react'
import { DataTable } from '@/components/shared/DataTable'
import { StatusBadge } from '@/components/shared/StatusBadge'
import type { ColumnDef } from '@tanstack/react-table'

// ── Types ──────────────────────────────────────────────────────────────────────

type Loop = 'BUILD' | 'REQS' | 'PROD' | 'SEC'
type ActivityStatus = 'done' | 'review' | 'retry' | 'running'

interface ActivityEntry {
  id: string
  time: string
  loop: Loop
  agent: string
  action: string
  status: ActivityStatus
  cost: string
  duration: string
  // Drawer detail fields
  reasoning: string
  filesRead: string[]
  filesWritten: string[]
  model: string
  inputTokens: number
  outputTokens: number
  prLink?: string
  specLink?: string
}

// ── Mock Data ─────────────────────────────────────────────────────────────────

const ACTIVITY_DATA: ActivityEntry[] = [
  {
    id: 'act-01',
    time: '2026-05-10 14:23:01',
    loop: 'BUILD',
    agent: 'Code Agent',
    action: 'Wrote RetryService.rb (+89 lines)',
    status: 'done',
    cost: '$0.12',
    duration: '1m 42s',
    reasoning: 'Spec SPEC-0041 required exponential backoff retry logic for the payments webhook consumer. Reviewed existing HttpClient usage patterns across codebase, matched coding conventions, generated RetryService with configurable max_attempts and jitter.',
    filesRead: ['app/services/http_client.rb', 'spec/services/payment_webhook_spec.rb'],
    filesWritten: ['app/services/retry_service.rb', 'spec/services/retry_service_spec.rb'],
    model: 'claude-opus-4',
    inputTokens: 14820,
    outputTokens: 3240,
    prLink: '#pr-249',
  },
  {
    id: 'act-02',
    time: '2026-05-10 14:21:19',
    loop: 'BUILD',
    agent: 'Security Agent',
    action: 'Snyk scan — no CVEs found',
    status: 'done',
    cost: '$0.02',
    duration: '23s',
    reasoning: 'Automated Snyk scan triggered after Code Agent completed RetryService implementation. Scanned all transitive dependencies. Zero critical or high vulnerabilities detected. SonarQube quality gate passed.',
    filesRead: ['Gemfile.lock', 'package-lock.json'],
    filesWritten: [],
    model: 'claude-haiku-4',
    inputTokens: 2100,
    outputTokens: 420,
  },
  {
    id: 'act-03',
    time: '2026-05-10 14:20:54',
    loop: 'BUILD',
    agent: 'Test Agent',
    action: 'Generated 14 unit tests, all pass',
    status: 'done',
    cost: '$0.09',
    duration: '1m 5s',
    reasoning: 'After code generation, Test Agent analyzed RetryService public interface and generated 14 RSpec unit tests covering: happy path, max retry exhaustion, jitter distribution, error type filtering, and concurrent call safety.',
    filesRead: ['app/services/retry_service.rb'],
    filesWritten: ['spec/services/retry_service_spec.rb'],
    model: 'claude-sonnet-4-5',
    inputTokens: 8900,
    outputTokens: 2800,
  },
  {
    id: 'act-04',
    time: '2026-05-10 14:18:12',
    loop: 'REQS',
    agent: 'Req. Agent',
    action: 'Clustered 18 signals → 1 spec',
    status: 'review',
    cost: '$0.04',
    duration: '2m 31s',
    reasoning: 'Ingested 18 signals from Jira, Slack, and GitHub Issues. Applied semantic clustering to identify common theme: payment retry reliability. Drafted SPEC-0042 covering retry policy, backoff strategy, and observability requirements. Awaiting human approval.',
    filesRead: [],
    filesWritten: ['specs/SPEC-0042-retry-reliability.md'],
    model: 'claude-sonnet-4-5',
    inputTokens: 11200,
    outputTokens: 3100,
    specLink: '#spec-0042',
  },
  {
    id: 'act-05',
    time: '2026-05-10 14:06:44',
    loop: 'PROD',
    agent: 'Monitor Agent',
    action: 'Investigated CloudWatch alarm #47',
    status: 'done',
    cost: '$0.22',
    duration: '4m 12s',
    reasoning: 'CloudWatch alarm PaymentsAPI-ErrorRate breached 5% threshold. Agent pulled 100 error traces from Datadog, correlated with recent deploys, identified NPE in PaymentService.java:147 as root cause. Proposed fix with 94% confidence. PR #248 created.',
    filesRead: ['src/main/java/com/payments/PaymentService.java', 'logs/error-traces-2026-05-10.json'],
    filesWritten: ['src/main/java/com/payments/PaymentService.java'],
    model: 'claude-opus-4',
    inputTokens: 28400,
    outputTokens: 6200,
    prLink: '#pr-248',
  },
  {
    id: 'act-06',
    time: '2026-05-10 13:54:21',
    loop: 'PROD',
    agent: 'Monitor Agent',
    action: 'Deployed fix for incident #46',
    status: 'done',
    cost: '$0.08',
    duration: '45s',
    reasoning: 'PR #247 passed all CI checks and security scans. Monitor Agent triggered blue-green deployment, monitored error rate for 30s, confirmed drop from 8.3% to 0.12%. Incident #46 marked resolved.',
    filesRead: [],
    filesWritten: [],
    model: 'claude-haiku-4',
    inputTokens: 4200,
    outputTokens: 880,
    prLink: '#pr-247',
  },
  {
    id: 'act-07',
    time: '2026-05-10 13:52:08',
    loop: 'PROD',
    agent: 'Security Agent',
    action: 'Snyk scan on incident fix — passed',
    status: 'done',
    cost: '$0.02',
    duration: '18s',
    reasoning: 'Pre-deploy security gate on PR #247. Snyk found zero new CVEs. SonarQube code smell delta: 0. OWASP dependency check passed. Approved for deployment.',
    filesRead: ['pom.xml'],
    filesWritten: [],
    model: 'claude-haiku-4',
    inputTokens: 1800,
    outputTokens: 320,
  },
  {
    id: 'act-08',
    time: '2026-05-10 13:47:33',
    loop: 'BUILD',
    agent: 'Code Agent',
    action: 'Fix attempt 1 of 3 — Snyk failed',
    status: 'retry',
    cost: '$0.09',
    duration: '1m 22s',
    reasoning: 'First attempt at implementing webhook payload validation introduced a dependency on `jsonschema 4.21` which has a known CVE-2024-11219. Snyk blocked the PR. Code Agent retrying with a patched version.',
    filesRead: ['app/controllers/webhooks_controller.rb'],
    filesWritten: ['app/controllers/webhooks_controller.rb', 'Gemfile'],
    model: 'claude-sonnet-4-5',
    inputTokens: 9400,
    outputTokens: 2600,
  },
  {
    id: 'act-09',
    time: '2026-05-10 13:45:11',
    loop: 'BUILD',
    agent: 'Arch. Agent',
    action: 'Architecture plan: PaymentService',
    status: 'done',
    cost: '$0.14',
    duration: '3m 8s',
    reasoning: 'SPEC-0041 approved. Arch Agent reviewed existing PaymentService design, identified coupling between retry logic and HTTP client. Proposed extraction of RetryService as a standalone injectable dependency. ADR-0018 created.',
    filesRead: ['app/services/payment_service.rb', 'docs/architecture/decisions/', 'PLATFORM.md'],
    filesWritten: ['docs/architecture/decisions/ADR-0018-retry-service.md'],
    model: 'claude-opus-4',
    inputTokens: 18600,
    outputTokens: 4800,
    specLink: '#spec-0041',
  },
  {
    id: 'act-10',
    time: '2026-05-10 13:22:45',
    loop: 'REQS',
    agent: 'Req. Agent',
    action: 'Ingested 34 Jira issues, 12 clusters',
    status: 'done',
    cost: '$0.06',
    duration: '1m 45s',
    reasoning: 'Scheduled ingestion run at 13:00 UTC. Pulled 34 Jira issues from PAYMENTS board and INFRA board. Applied embedding-based clustering — identified 12 distinct feature clusters. 2 clusters exceeded signal threshold and were promoted to spec drafts.',
    filesRead: [],
    filesWritten: ['specs/drafts/cluster-summary-2026-05-10-1300.json'],
    model: 'claude-sonnet-4-5',
    inputTokens: 7200,
    outputTokens: 1900,
  },
  {
    id: 'act-11',
    time: '2026-05-10 12:58:03',
    loop: 'SEC',
    agent: 'Security Agent',
    action: 'Weekly SAST scan — 2 medium findings',
    status: 'review',
    cost: '$0.18',
    duration: '6m 22s',
    reasoning: 'Scheduled weekly SAST run across all 23 services. CodeQL identified 2 medium-severity findings: (1) SQL injection risk in legacy ReportController, (2) insecure deserialization in EventConsumer. Tickets created, awaiting triage.',
    filesRead: ['app/controllers/report_controller.rb', 'app/consumers/event_consumer.rb'],
    filesWritten: ['reports/sast-2026-05-10.json'],
    model: 'claude-opus-4',
    inputTokens: 34200,
    outputTokens: 8100,
  },
  {
    id: 'act-12',
    time: '2026-05-10 12:30:00',
    loop: 'REQS',
    agent: 'Req. Agent',
    action: 'Ingested 8 Gong call transcripts',
    status: 'done',
    cost: '$0.11',
    duration: '3m 45s',
    reasoning: 'Processed 8 customer calls from Gong for the week. Extracted 22 pain-point signals related to payment reliability and reporting. 4 signals merged into existing open specs. 3 new signals queued for next clustering cycle.',
    filesRead: [],
    filesWritten: ['specs/signals/gong-2026-05-10.json'],
    model: 'claude-sonnet-4-5',
    inputTokens: 16400,
    outputTokens: 3900,
  },
  {
    id: 'act-13',
    time: '2026-05-10 11:44:17',
    loop: 'BUILD',
    agent: 'Code Agent',
    action: 'Refactored EventConsumer (+120, -34 lines)',
    status: 'done',
    cost: '$0.16',
    duration: '2m 58s',
    reasoning: 'SPEC-0039 implementation. Rewrote EventConsumer to use structured deserialization with explicit type guards, eliminating insecure Java deserialization pattern flagged in last security scan. All 22 existing tests pass.',
    filesRead: ['app/consumers/event_consumer.rb', 'spec/consumers/event_consumer_spec.rb'],
    filesWritten: ['app/consumers/event_consumer.rb'],
    model: 'claude-opus-4',
    inputTokens: 16800,
    outputTokens: 4200,
    prLink: '#pr-246',
  },
  {
    id: 'act-14',
    time: '2026-05-10 11:12:00',
    loop: 'BUILD',
    agent: 'Test Agent',
    action: 'Added 9 integration tests for EventConsumer',
    status: 'done',
    cost: '$0.07',
    duration: '1m 18s',
    reasoning: 'Post-refactor test coverage for EventConsumer dropped from 91% to 88% due to new code paths. Test Agent generated 9 new integration tests covering malformed payload handling and retry edge cases. Coverage restored to 94%.',
    filesRead: ['app/consumers/event_consumer.rb'],
    filesWritten: ['spec/consumers/event_consumer_integration_spec.rb'],
    model: 'claude-sonnet-4-5',
    inputTokens: 7600,
    outputTokens: 2100,
  },
  {
    id: 'act-15',
    time: '2026-05-10 10:30:44',
    loop: 'PROD',
    agent: 'Monitor Agent',
    action: 'Auto-resolved SendGrid rate limit (#49)',
    status: 'done',
    cost: '$0.05',
    duration: '52s',
    reasoning: 'Notification service hit SendGrid 100 req/s limit. Monitor Agent applied exponential backoff to the email queue processor and temporarily switched to secondary SendGrid sub-account. Error rate recovered to 0 within 90s.',
    filesRead: ['notification-svc/workers/email_worker.py'],
    filesWritten: ['notification-svc/workers/email_worker.py'],
    model: 'claude-haiku-4',
    inputTokens: 5200,
    outputTokens: 1100,
    prLink: '#pr-250',
  },
]

// ── Loop Config ───────────────────────────────────────────────────────────────

const LOOP_CONFIG: Record<Loop, { color: string; bg: string; border: string }> = {
  BUILD: { color: '#3B82F6', bg: '#0D1F3C', border: '#1E3A5F' },
  REQS: { color: '#F59E0B', bg: '#1C1105', border: '#78350F' },
  PROD: { color: '#10B981', bg: '#052E16', border: '#166534' },
  SEC: { color: '#A855F7', bg: '#120D1F', border: '#3B1D6B' },
}

const STATUS_MAP: Record<ActivityStatus, 'passed' | 'reviewing' | 'failed' | 'running'> = {
  done: 'passed',
  review: 'reviewing',
  retry: 'failed',
  running: 'running',
}

const AGENT_ICONS: Record<string, React.ReactNode> = {
  'Code Agent': <Code2 size={12} />,
  'Security Agent': <Shield size={12} />,
  'Test Agent': <TestTube2 size={12} />,
  'Req. Agent': <FileText size={12} />,
  'Monitor Agent': <Zap size={12} />,
  'Arch. Agent': <GitPullRequest size={12} />,
}

// ── Radix Select ──────────────────────────────────────────────────────────────

function FilterSelect({
  options,
  placeholder,
}: {
  options: string[]
  placeholder: string
}) {
  const [value, setValue] = useState('')
  return (
    <Select.Root value={value} onValueChange={setValue}>
      <Select.Trigger
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: '#111320',
          border: '1px solid #1C1E30',
          borderRadius: '6px',
          padding: '7px 12px',
          color: value ? '#E2E8F0' : '#5A6080',
          fontSize: '13px',
          fontFamily: "'Inter', sans-serif",
          cursor: 'pointer',
          outline: 'none',
          minWidth: '140px',
        }}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon style={{ marginLeft: 'auto' }}>
          <ChevronDown size={13} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          style={{
            background: '#0D0F1A',
            border: '1px solid #252840',
            borderRadius: '6px',
            padding: '4px',
            zIndex: 100,
            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
          }}
        >
          <Select.Viewport>
            {options.map((opt) => (
              <Select.Item
                key={opt}
                value={opt}
                style={{
                  padding: '7px 12px',
                  fontSize: '13px',
                  color: '#E2E8F0',
                  cursor: 'pointer',
                  borderRadius: '4px',
                  outline: 'none',
                }}
              >
                <Select.ItemText>{opt}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

// ── Activity Drawer ───────────────────────────────────────────────────────────

function ActivityDrawer({
  entry,
  onClose,
}: {
  entry: ActivityEntry | null
  onClose: () => void
}) {
  return (
    <AnimatePresence>
      {entry && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          style={{
            position: 'fixed',
            right: 0,
            top: 0,
            bottom: 0,
            width: '580px',
            background: '#0D0F1A',
            borderLeft: '1px solid #252840',
            boxShadow: '-20px 0 60px rgba(0,0,0,0.6)',
            zIndex: 50,
            overflowY: 'auto',
            padding: '24px',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <LoopBadge loop={entry.loop} />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#5A6080' }}>
                  {entry.time}
                </span>
              </div>
              <h2 style={{ fontFamily: "'Syne', sans-serif", fontSize: '16px', fontWeight: 700, color: '#E2E8F0', margin: 0 }}>
                {entry.action}
              </h2>
              <div style={{ fontSize: '13px', color: '#5A6080', marginTop: '4px' }}>{entry.agent}</div>
            </div>
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: '1px solid #1C1E30',
                borderRadius: '4px',
                color: '#5A6080',
                cursor: 'pointer',
                padding: '6px',
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
                marginLeft: '12px',
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Reasoning */}
          <DSection title="Agent Reasoning">
            <p style={{ fontSize: '13px', color: '#94A3B8', lineHeight: 1.7, margin: 0 }}>
              {entry.reasoning}
            </p>
          </DSection>

          {/* Files */}
          <DSection title="Files Read">
            {entry.filesRead.length === 0 ? (
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>—</span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {entry.filesRead.map((f) => (
                  <span key={f} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
                    {f}
                  </span>
                ))}
              </div>
            )}
          </DSection>

          <DSection title="Files Written">
            {entry.filesWritten.length === 0 ? (
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>—</span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {entry.filesWritten.map((f) => (
                  <span key={f} style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#22C55E' }}>
                    {f}
                  </span>
                ))}
              </div>
            )}
          </DSection>

          {/* Model + Tokens */}
          <DSection title="Model & Tokens">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
              {[
                { label: 'Model', value: entry.model },
                { label: 'Input Tokens', value: entry.inputTokens.toLocaleString() },
                { label: 'Output Tokens', value: entry.outputTokens.toLocaleString() },
              ].map(({ label, value }) => (
                <div key={label} style={{ background: '#111320', border: '1px solid #1C1E30', borderRadius: '4px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '10px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace", marginBottom: '3px' }}>{label}</div>
                  <div style={{ fontSize: '12px', color: '#E2E8F0', fontFamily: "'IBM Plex Mono', monospace" }}>{value}</div>
                </div>
              ))}
            </div>
          </DSection>

          {/* Cost */}
          <DSection title="Cost Breakdown">
            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{ background: '#111320', border: '1px solid #1C1E30', borderRadius: '4px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <DollarSign size={13} color="#22C55E" />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '18px', color: '#E2E8F0', fontWeight: 600 }}>
                  {entry.cost}
                </span>
              </div>
              <div style={{ background: '#111320', border: '1px solid #1C1E30', borderRadius: '4px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', color: '#5A6080' }}>Duration:</span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', color: '#E2E8F0' }}>{entry.duration}</span>
              </div>
            </div>
          </DSection>

          {/* Links */}
          {(entry.prLink || entry.specLink) && (
            <DSection title="Links">
              <div style={{ display: 'flex', gap: '10px' }}>
                {entry.prLink && (
                  <a
                    href={entry.prLink}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: '#0D1F3C',
                      border: '1px solid #1E3A5F',
                      borderRadius: '5px',
                      padding: '7px 14px',
                      color: '#3B82F6',
                      fontSize: '12px',
                      fontFamily: "'IBM Plex Mono', monospace",
                      textDecoration: 'none',
                    }}
                  >
                    <GitPullRequest size={12} />
                    View Pull Request
                  </a>
                )}
                {entry.specLink && (
                  <a
                    href={entry.specLink}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: '#1C1105',
                      border: '1px solid #78350F',
                      borderRadius: '5px',
                      padding: '7px 14px',
                      color: '#F59E0B',
                      fontSize: '12px',
                      fontFamily: "'IBM Plex Mono', monospace",
                      textDecoration: 'none',
                    }}
                  >
                    <FileText size={12} />
                    View Spec
                  </a>
                )}
              </div>
            </DSection>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function DSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '10px', letterSpacing: '0.14em', color: '#5A6080', textTransform: 'uppercase', marginBottom: '10px' }}>
        {title}
      </div>
      {children}
    </div>
  )
}

// ── Loop Badge ────────────────────────────────────────────────────────────────

function LoopBadge({ loop }: { loop: Loop }) {
  const cfg = LOOP_CONFIG[loop]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: '11px',
        fontWeight: 600,
        color: cfg.color,
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: '3px',
        padding: '2px 8px',
        letterSpacing: '0.06em',
      }}
    >
      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: cfg.color, display: 'inline-block' }} />
      {loop}
    </span>
  )
}

// ── Table Columns ─────────────────────────────────────────────────────────────

const COLUMNS: ColumnDef<ActivityEntry>[] = [
  {
    id: 'time',
    accessorKey: 'time',
    header: 'Time',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#5A6080', whiteSpace: 'nowrap' }}>
        {row.original.time}
      </span>
    ),
  },
  {
    id: 'loop',
    header: 'Loop',
    cell: ({ row }) => <LoopBadge loop={row.original.loop} />,
  },
  {
    id: 'agent',
    accessorKey: 'agent',
    header: 'Agent',
    cell: ({ row }) => (
      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#94A3B8', whiteSpace: 'nowrap' }}>
        <span style={{ color: '#5A6080' }}>{AGENT_ICONS[row.original.agent]}</span>
        {row.original.agent}
      </span>
    ),
  },
  {
    id: 'action',
    accessorKey: 'action',
    header: 'Action',
    cell: ({ row }) => (
      <span style={{ fontSize: '13px', color: '#E2E8F0' }}>{row.original.action}</span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge
        status={STATUS_MAP[row.original.status]}
        label={row.original.status === 'done' ? 'Done' : row.original.status === 'review' ? 'Review' : row.original.status === 'retry' ? 'Retry' : 'Running'}
      />
    ),
  },
  {
    id: 'cost',
    accessorKey: 'cost',
    header: 'Cost',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.cost}
      </span>
    ),
  },
  {
    id: 'duration',
    accessorKey: 'duration',
    header: 'Duration',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.duration}
      </span>
    ),
  },
]

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ActivityPage() {
  const [selected, setSelected] = useState<ActivityEntry | null>(null)
  const [search, setSearch] = useState('')

  const filtered = ACTIVITY_DATA.filter((row) =>
    search === '' || row.action.toLowerCase().includes(search.toLowerCase()) || row.agent.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#07080F',
        color: '#E2E8F0',
        fontFamily: "'Inter', sans-serif",
        padding: '32px 32px 80px',
      }}
    >
      {/* Header */}
      <h1
        style={{
          fontFamily: "'Syne', sans-serif",
          fontSize: '26px',
          fontWeight: 800,
          color: '#E2E8F0',
          margin: 0,
          marginBottom: '24px',
        }}
      >
        Activity Log
      </h1>

      {/* Filter Bar */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
        <FilterSelect options={['BUILD', 'REQS', 'PROD', 'SEC']} placeholder="All Loops ▾" />
        <FilterSelect options={['Code Agent', 'Security Agent', 'Test Agent', 'Req. Agent', 'Monitor Agent', 'Arch. Agent']} placeholder="All Agents ▾" />
        <FilterSelect options={['Done', 'Review', 'Retry', 'Running']} placeholder="All Statuses ▾" />
        <FilterSelect options={['Last 24 hours', 'Last 7 days', 'Last 30 days']} placeholder="Last 24 hours ▾" />

        {/* Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#5A6080' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            style={{
              width: '100%',
              background: '#111320',
              border: '1px solid #1C1E30',
              borderRadius: '6px',
              padding: '7px 12px 7px 32px',
              color: '#E2E8F0',
              fontSize: '13px',
              fontFamily: "'Inter', sans-serif",
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Export */}
        <button
          style={{
            background: 'transparent',
            border: '1px solid #252840',
            borderRadius: '6px',
            padding: '7px 14px',
            color: '#94A3B8',
            fontSize: '13px',
            fontFamily: "'Inter', sans-serif",
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
          }}
        >
          <Download size={13} />
          Export CSV
        </button>
      </div>

      {/* Table */}
      <div
        style={{
          background: '#0D0F1A',
          border: '1px solid #1C1E30',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      >
        <DataTable
          data={filtered}
          columns={COLUMNS}
          onRowClick={(row) => setSelected(row)}
          showSearch={false}
        />
      </div>

      {/* Backdrop */}
      <AnimatePresence>
        {selected && (
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 49 }}
          />
        )}
      </AnimatePresence>

      <ActivityDrawer entry={selected} onClose={() => setSelected(null)} />

      {/* Bottom Summary Bar */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: '#0D0F1A',
          borderTop: '1px solid #1C1E30',
          padding: '10px 32px',
          display: 'flex',
          alignItems: 'center',
          gap: '24px',
          zIndex: 10,
          flexWrap: 'wrap',
        }}
      >
        {[
          { label: 'Today:', value: '47 tasks' },
          { label: 'Total cost:', value: '$4.82' },
          { label: 'Success rate:', value: '94%' },
          { label: 'Pending approvals:', value: '2' },
        ].map(({ label, value }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace" }}>
              {label}
            </span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: 600, color: '#E2E8F0' }}>
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
