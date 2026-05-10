import React, { useState, useCallback, useRef, useEffect } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { Code2, RefreshCw, Settings, Shield, Plus, Trash2, Edit2, X, Check, Download, Lock, Braces, Upload, AlertCircle } from 'lucide-react'

// ── Service map data ──────────────────────────────────────────────────────────

interface ServiceDef {
  id: string
  x: number
  y: number
  name: string
  lang: string
  color: string
  frozen: boolean
  recent: boolean
  owner: string
  lines: number
  lastModified: string
  agentAccess: string
}

const SERVICES_MAP: ServiceDef[] = [
  { id: 'gateway',   x: 15, y: 25, name: 'api-gateway',  lang: 'TypeScript', color: 'var(--agent-build)', frozen: false, recent: false, owner: '@platform-team',  lines: 12480, lastModified: '2h ago',  agentAccess: 'Full Access'  },
  { id: 'auth',      x: 15, y: 55, name: 'auth-service', lang: 'Go',         color: 'var(--agent-monitor)', frozen: true,  recent: false, owner: '@security-team', lines: 8924,  lastModified: '1d ago',  agentAccess: 'Frozen'       },
  { id: 'payments',  x: 40, y: 20, name: 'payments-api', lang: 'Java',       color: '#9050b0', frozen: false, recent: true,  owner: '@payments-team', lines: 22341, lastModified: '3h ago',  agentAccess: 'Full Access'  },
  { id: 'orders',    x: 40, y: 50, name: 'orders-svc',   lang: 'Ruby',       color: 'var(--error)', frozen: false, recent: false, owner: '@orders-team',   lines: 18200, lastModified: '5h ago',  agentAccess: 'Full Access'  },
  { id: 'email',     x: 40, y: 80, name: 'email-svc',    lang: 'TypeScript', color: 'var(--agent-build)', frozen: false, recent: true,  owner: '@comms-team',    lines: 5102,  lastModified: '1h ago',  agentAccess: 'Full Access'  },
  { id: 'fraud',     x: 65, y: 30, name: 'fraud-svc',    lang: 'Python',     color: 'var(--warning)', frozen: false, recent: false, owner: '@risk-team',     lines: 9800,  lastModified: '4h ago',  agentAccess: 'Read-Only'    },
  { id: 'analytics', x: 65, y: 65, name: 'analytics',    lang: 'Python',     color: 'var(--warning)', frozen: false, recent: false, owner: '@data-team',     lines: 14300, lastModified: '6h ago',  agentAccess: 'Read-Only'    },
  { id: 'ordersdb',  x: 88, y: 50, name: 'orders-db',    lang: 'Postgres',   color: 'var(--text-muted)', frozen: false, recent: false, owner: '@data-team',     lines: 4412,  lastModified: '1d ago',  agentAccess: 'Read-Only'    },
]

const CONNECTIONS: [number, number, number, number][] = [
  [15, 25, 40, 20],
  [15, 25, 40, 50],
  [15, 55, 40, 50],
  [40, 20, 65, 30],
  [40, 50, 65, 30],
  [40, 50, 88, 50],
  [40, 80, 40, 50],
  [40, 50, 65, 65],
]

const LANG_LEGEND: { lang: string; color: string }[] = [
  { lang: 'TypeScript', color: 'var(--agent-build)' },
  { lang: 'Python',     color: 'var(--warning)' },
  { lang: 'Go',         color: 'var(--agent-monitor)' },
  { lang: 'Ruby',       color: 'var(--error)' },
  { lang: 'Java',       color: '#9050b0' },
  { lang: 'Postgres',   color: 'var(--text-muted)' },
]

// ── Project Rules data ────────────────────────────────────────────────────────

interface RuleItem {
  id: string
  text: string
  source: string
  enabled: boolean
}

interface RuleSection {
  id: string
  title: string
  accent: string
  locked: boolean
  auto: boolean
  rules: RuleItem[]
}

const INITIAL_RULE_SECTIONS: RuleSection[] = [
  {
    id: 'architecture',
    title: 'ARCHITECTURE',
    accent: '#8050a8',
    locked: false,
    auto: false,
    rules: [
      { id: 'a1', text: 'Orchestration: LangGraph only. No CrewAI.', source: 'PLATFORM.md:12', enabled: true },
      { id: 'a2', text: 'Sandboxing: E2B Firecracker for all agent code execution.', source: 'PLATFORM.md:18', enabled: true },
      { id: 'a3', text: 'Memory: Mem0 for agent memory. Vector store: pgvector.', source: 'PLATFORM.md:24', enabled: true },
      { id: 'a4', text: 'Customer data must not leave customer VPC.', source: 'PLATFORM.md:31', enabled: true },
    ],
  },
  {
    id: 'forbidden',
    title: 'FORBIDDEN ZONES',
    accent: 'var(--error)',
    locked: true,
    auto: false,
    rules: [
      { id: 'f1', text: '/core/auth/** — Frozen. Changes require security review.', source: 'PLATFORM.md:40', enabled: true },
      { id: 'f2', text: '/db/migrations/** — Manual only. No AI-generated migrations.', source: 'PLATFORM.md:44', enabled: true },
      { id: 'f3', text: '/config/production/ — Production config is read-only.', source: 'PLATFORM.md:48', enabled: true },
      { id: 'f4', text: '/.env* — Secrets via AWS Secrets Manager only.', source: 'PLATFORM.md:52', enabled: true },
      { id: 'f5', text: '/keys/** — Cryptographic material, never touched by agents.', source: 'PLATFORM.md:56', enabled: true },
      { id: 'f6', text: '/certs/** — TLS certificates, read-only for all agents.', source: 'PLATFORM.md:60', enabled: true },
    ],
  },
  {
    id: 'code',
    title: 'CODE STANDARDS',
    accent: 'var(--agent-monitor)',
    locked: false,
    auto: false,
    rules: [
      { id: 'c1', text: 'Test coverage minimum: 80%.', source: 'PLATFORM.md:70', enabled: true },
      { id: 'c2', text: 'Snyk + SonarQube required on all PRs.', source: 'PLATFORM.md:74', enabled: true },
      { id: 'c3', text: 'No hardcoded credentials.', source: 'PLATFORM.md:78', enabled: true },
      { id: 'c4', text: 'All errors in RFC 7807 Problem Detail format.', source: 'PLATFORM.md:82', enabled: true },
      { id: 'c5', text: 'TypeScript strict mode enabled.', source: 'PLATFORM.md:86', enabled: true },
      { id: 'c6', text: 'No console.log in production code.', source: 'PLATFORM.md:90', enabled: true },
      { id: 'c7', text: 'Prefer named exports over default exports.', source: 'PLATFORM.md:94', enabled: true },
      { id: 'c8', text: 'Max function length: 50 lines.', source: 'PLATFORM.md:98', enabled: false },
    ],
  },
  {
    id: 'testing',
    title: 'TESTING',
    accent: 'var(--agent-build)',
    locked: false,
    auto: false,
    rules: [
      { id: 't1', text: 'Unit tests required for all utility functions.', source: 'PLATFORM.md:110', enabled: true },
      { id: 't2', text: 'Integration tests must hit a real database, not mocks.', source: 'PLATFORM.md:114', enabled: true },
      { id: 't3', text: 'E2E tests required for all API endpoints.', source: 'PLATFORM.md:118', enabled: true },
      { id: 't4', text: 'No test.only or test.skip in merged code.', source: 'PLATFORM.md:122', enabled: true },
      { id: 't5', text: 'Snapshot tests must be reviewed, not auto-accepted.', source: 'PLATFORM.md:126', enabled: true },
    ],
  },
  {
    id: 'security',
    title: 'SECURITY',
    accent: 'var(--warning)',
    locked: false,
    auto: false,
    rules: [
      { id: 's1', text: 'All secrets via AWS Secrets Manager.', source: 'PLATFORM.md:140', enabled: true },
      { id: 's2', text: 'JWT expiry: 15 minutes for access tokens.', source: 'PLATFORM.md:144', enabled: true },
      { id: 's3', text: 'MFA required for admin endpoints.', source: 'PLATFORM.md:148', enabled: true },
      { id: 's4', text: 'CVE retry: up to 3 retries, then escalate.', source: 'PLATFORM.md:152', enabled: true },
      { id: 's5', text: 'Agent failures logged: task_id, agent_id, model, tokens, error, timestamp.', source: 'PLATFORM.md:156', enabled: true },
      { id: 's6', text: 'NEVER autonomous deploy to production.', source: 'PLATFORM.md:160', enabled: true },
      { id: 's7', text: 'Rate limiting on all public endpoints.', source: 'PLATFORM.md:164', enabled: true },
    ],
  },
  {
    id: 'data',
    title: 'DATA RESIDENCY',
    accent: 'var(--agent-monitor)',
    locked: false,
    auto: false,
    rules: [
      { id: 'd1', text: 'Customer code never leaves customer VPC.', source: 'PLATFORM.md:180', enabled: true },
      { id: 'd2', text: 'Embeddings stored in pgvector inside customer VPC.', source: 'PLATFORM.md:184', enabled: true },
      { id: 'd3', text: 'Audit logs retained for 90 days minimum.', source: 'PLATFORM.md:188', enabled: true },
    ],
  },
  {
    id: 'cost',
    title: 'COST CAPS',
    accent: 'var(--warning)',
    locked: false,
    auto: false,
    rules: [
      { id: 'cost1', text: 'Opus 4.7: architecture and root-cause only (~15% of calls).', source: 'PLATFORM.md:200', enabled: true },
      { id: 'cost2', text: 'Bulk tasks (tests, docs) routed to Qwen/DeepSeek (~50%).', source: 'PLATFORM.md:204', enabled: true },
      { id: 'cost3', text: 'Target gross margin: 60–70%.', source: 'PLATFORM.md:208', enabled: true },
      { id: 'cost4', text: 'Max $0.50 per agent task. Escalate if exceeded.', source: 'PLATFORM.md:212', enabled: true },
    ],
  },
  {
    id: 'detected',
    title: 'DETECTED CONVENTIONS',
    accent: 'var(--text-muted)',
    locked: false,
    auto: true,
    rules: [
      { id: 'det1', text: 'Ruby services use sidekiq for async jobs (97% of PRs).', source: 'auto-detected', enabled: true },
      { id: 'det2', text: 'API responses always wrapped in { data: ... } envelope.', source: 'auto-detected', enabled: true },
      { id: 'det3', text: 'Database queries use ActiveRecord, never raw SQL.', source: 'auto-detected', enabled: true },
      { id: 'det4', text: 'Python services use poetry for dependency management.', source: 'auto-detected', enabled: true },
      { id: 'det5', text: 'All services expose /health and /metrics endpoints.', source: 'auto-detected', enabled: true },
      { id: 'det6', text: 'Go services follow standard project layout (cmd/pkg/internal).', source: 'auto-detected', enabled: true },
      { id: 'det7', text: 'TypeScript services use Zod for runtime validation.', source: 'auto-detected', enabled: true },
      { id: 'det8', text: 'Feature flags via LaunchDarkly SDK (seen in 89% of service PRs).', source: 'auto-detected', enabled: false },
      { id: 'det9', text: 'Logging via structured JSON to stdout (all 23 services).', source: 'auto-detected', enabled: true },
      { id: 'det10', text: 'Services expose OpenAPI 3.1 spec at /openapi.json.', source: 'auto-detected', enabled: true },
    ],
  },
]

// ── Index log data ────────────────────────────────────────────────────────────

interface LogRow {
  id: string
  when: string
  file: string
  trigger: string
  status: 'indexed' | 'skipped' | 'failed'
  size: string
}

const INITIAL_LOG: LogRow[] = [
  { id: 'l1', when: '14:23:01', file: 'payments-api/PaymentService.java',  trigger: 'PR #248 merge',   status: 'indexed', size: '22.3k' },
  { id: 'l2', when: '13:47:12', file: 'auth-service/jwt/validator.go',     trigger: 'PR #246 merge',   status: 'indexed', size: '8.9k'  },
  { id: 'l3', when: '12:30:00', file: 'Full re-index (all services)',       trigger: 'Scheduled',        status: 'indexed', size: '847k' },
  { id: 'l4', when: '11:18:44', file: 'notification-svc/sendgrid.py',      trigger: 'PR #244 merge',   status: 'indexed', size: '5.1k'  },
  { id: 'l5', when: '09:55:21', file: 'api-gateway/middleware/auth.ts',     trigger: 'PR #243 merge',   status: 'indexed', size: '12.4k' },
  { id: 'l6', when: 'Yesterday', file: 'orders-db/schema/orders.sql',      trigger: 'PR #241 merge',   status: 'skipped', size: '4.4k'  },
  { id: 'l7', when: 'Yesterday', file: 'user-db/models/user.go',           trigger: 'Manual trigger',  status: 'indexed', size: '3.8k'  },
  { id: 'l8', when: 'Yesterday', file: 'Full re-index (all services)',      trigger: 'Scheduled',        status: 'indexed', size: '831k' },
]

// ── Forbidden zones display type ──────────────────────────────────────────────

interface ForbiddenZone {
  id: string
  path: string
  reason: string
}

// ── Status color helpers ──────────────────────────────────────────────────────

function statusColor(s: string) {
  return s === 'indexed' ? 'var(--success)' : s === 'skipped' ? 'var(--warning)' : 'var(--error)'
}
function statusBg(s: string) {
  return s === 'indexed' ? '#e8f5ea' : s === 'skipped' ? '#fef3e2' : '#fde8e8'
}
function statusBorder(s: string) {
  return s === 'indexed' ? '#b6ddb8' : s === 'skipped' ? '#f5d9a0' : '#f5b8b0'
}

// ── Tab trigger style ─────────────────────────────────────────────────────────

function tabStyle(active: boolean): React.CSSProperties {
  return {
    background: 'transparent',
    border: 'none',
    borderBottom: active ? '2px solid var(--agent-build)' : '2px solid transparent',
    padding: '10px 18px',
    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
    fontFamily: 'var(--font-ui)',
    fontSize: '13px',
    fontWeight: active ? 600 : 400,
    cursor: 'pointer',
    outline: 'none',
    transition: 'all 0.15s',
    whiteSpace: 'nowrap',
  }
}

// ── Small button helper ───────────────────────────────────────────────────────

function SmBtn({
  children,
  onClick,
  danger = false,
  primary = false,
  disabled = false,
}: {
  children: React.ReactNode
  onClick?: () => void
  danger?: boolean
  primary?: boolean
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: primary ? 'var(--agent-build)' : danger ? '#fde8e8' : 'transparent',
        border: `1px solid ${primary ? 'var(--agent-build)' : danger ? 'var(--error)' : 'var(--border-default)'}`,
        borderRadius: 4,
        padding: '3px 8px',
        color: primary ? '#fff' : danger ? 'var(--error)' : 'var(--text-secondary)',
        fontFamily: 'var(--font-mono)',
        fontSize: 10,
        fontWeight: 500,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
      }}
    >
      {children}
    </button>
  )
}

// ── Architecture Map tab ──────────────────────────────────────────────────────

function ArchitectureMapTab() {
  const [selected, setSelected] = useState<ServiceDef | null>(null)

  return (
    <div style={{ display: 'flex', gap: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            minHeight: 380,
            position: 'relative',
          }}
        >
          <svg
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              opacity: 0.4,
            }}
          >
            {CONNECTIONS.map(([x1, y1, x2, y2], i) => (
              <line
                key={i}
                x1={`${x1}%`}
                y1={`${y1}%`}
                x2={`${x2}%`}
                y2={`${y2}%`}
                stroke="var(--border-default)"
                strokeWidth="1.5"
              />
            ))}
          </svg>

          {SERVICES_MAP.map((svc) => (
            <div
              key={svc.id}
              onClick={() => setSelected(selected?.id === svc.id ? null : svc)}
              style={{
                position: 'absolute',
                left: `${svc.x}%`,
                top: `${svc.y}%`,
                transform: 'translate(-50%, -50%)',
                background: selected?.id === svc.id ? 'var(--bg-hover)' : 'var(--bg-elevated)',
                border: `1.5px solid ${svc.color}`,
                borderRadius: 6,
                padding: '5px 10px',
                minWidth: 90,
                textAlign: 'center',
                cursor: 'pointer',
                boxShadow: selected?.id === svc.id ? `0 0 0 2px ${svc.color}44` : 'none',
                transition: 'all 0.15s',
              }}
            >
              {svc.frozen && (
                <span style={{ position: 'absolute', top: 2, right: 4, fontSize: 9, lineHeight: 1 }}>🔒</span>
              )}
              {svc.recent && (
                <span
                  style={{
                    position: 'absolute',
                    top: 4,
                    left: 4,
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: 'var(--success)',
                    display: 'block',
                  }}
                />
              )}
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--text-primary)',
                  marginTop: svc.frozen || svc.recent ? 4 : 0,
                }}
              >
                {svc.name}
              </div>
              <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                {svc.lang}
              </div>
            </div>
          ))}

          <div
            style={{
              position: 'absolute',
              bottom: 10,
              right: 12,
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-muted)',
            }}
          >
            click node → inspect
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {LANG_LEGEND.map(({ lang, color }) => (
            <span
              key={lang}
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color, fontFamily: 'var(--font-mono)' }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
              {lang}
            </span>
          ))}
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            🔒 frozen
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--success)', fontFamily: 'var(--font-mono)' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', display: 'inline-block', flexShrink: 0 }} />
            recent change
          </span>
        </div>
      </div>

      {selected && (
        <div
          style={{
            width: 260,
            flexShrink: 0,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            padding: 20,
            height: 'fit-content',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: 16,
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: 12,
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 18,
                fontWeight: 700,
                color: 'var(--text-primary)',
              }}
            >
              {selected.name}
            </div>
            <button
              onClick={() => setSelected(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0 }}
            >
              <X size={14} />
            </button>
          </div>
          {[
            { label: 'LANGUAGE',      value: selected.lang },
            { label: 'OWNER',         value: selected.owner },
            { label: 'LINES',         value: selected.lines.toLocaleString() },
            { label: 'LAST MODIFIED', value: selected.lastModified },
          ].map(({ label, value }) => (
            <div key={label} style={{ marginBottom: 14 }}>
              <div
                style={{
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                  letterSpacing: '0.08em',
                  marginBottom: 3,
                }}
              >
                {label}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                {value}
              </div>
            </div>
          ))}
          <div>
            <div
              style={{
                fontSize: 10,
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.08em',
                marginBottom: 6,
              }}
            >
              AGENT ACCESS
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: selected.frozen ? 'var(--error)' : selected.agentAccess === 'Full Access' ? 'var(--success)' : 'var(--warning)',
                background: 'var(--bg-secondary)',
                border: `1px solid ${selected.frozen ? '#f5b8b0' : selected.agentAccess === 'Full Access' ? '#b6ddb8' : '#f5d9a0'}`,
                borderRadius: 4,
                padding: '4px 10px',
              }}
            >
              {selected.frozen && '🔒 '}
              {selected.agentAccess}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

// ── JSON serialisation helpers ────────────────────────────────────────────────

function sectionsToJson(sections: RuleSection[]): string {
  return JSON.stringify(
    {
      version: '1.0',
      project: 'payments-platform',
      sections: sections.map(s => ({
        id: s.id,
        title: s.title,
        accent: s.accent,
        locked: s.locked,
        auto: s.auto,
        rules: s.rules.map(r => ({
          id: r.id,
          text: r.text,
          source: r.source,
          enabled: r.enabled,
        })),
      })),
    },
    null,
    2,
  )
}

function jsonToSections(text: string): { sections: RuleSection[]; error: string | null } {
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return { sections: [], error: `Invalid JSON — ${(e as Error).message}` }
  }

  if (!parsed.sections || !Array.isArray(parsed.sections)) {
    return { sections: [], error: 'Root object must have a "sections" array.' }
  }

  const sections: RuleSection[] = []
  for (const s of parsed.sections as Record<string, unknown>[]) {
    if (!s.id || !s.title || !Array.isArray(s.rules)) {
      return { sections: [], error: `Section "${s.title ?? s.id}" must have "id", "title", and "rules" array.` }
    }
    const rules: RuleItem[] = []
    for (const r of s.rules as Record<string, unknown>[]) {
      if (typeof r.text !== 'string' || !r.text.trim()) {
        return { sections: [], error: `A rule in section "${s.title}" is missing a "text" string.` }
      }
      rules.push({
        id: (r.id as string) || `r-${Date.now()}-${Math.random()}`,
        text: r.text as string,
        source: (r.source as string) || 'manual',
        enabled: r.enabled !== false,
      })
    }
    sections.push({
      id: s.id as string,
      title: s.title as string,
      accent: (s.accent as string) || 'var(--text-muted)',
      locked: Boolean(s.locked),
      auto: Boolean(s.auto),
      rules,
    })
  }
  return { sections, error: null }
}

// ── Project Rules tab ─────────────────────────────────────────────────────────

function ProjectRulesTab({
  sections,
  setSections,
}: {
  sections: RuleSection[]
  setSections: React.Dispatch<React.SetStateAction<RuleSection[]>>
}) {
  const [selectedSection, setSelectedSection] = useState('architecture')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [addingRule, setAddingRule] = useState(false)
  const [newRuleText, setNewRuleText] = useState('')
  const [suggestedDismissed, setSuggestedDismissed] = useState(false)

  // JSON drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [jsonApplied, setJsonApplied] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const applyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (applyTimeoutRef.current) clearTimeout(applyTimeoutRef.current)
    }
  }, [])

  const currentSection = sections.find(s => s.id === selectedSection)

  const toggleRule = useCallback((sectionId: string, ruleId: string) => {
    setSections(prev => prev.map(s =>
      s.id === sectionId
        ? { ...s, rules: s.rules.map(r => r.id === ruleId ? { ...r, enabled: !r.enabled } : r) }
        : s
    ))
  }, [])

  const deleteRule = useCallback((sectionId: string, ruleId: string) => {
    setSections(prev => prev.map(s =>
      s.id === sectionId
        ? { ...s, rules: s.rules.filter(r => r.id !== ruleId) }
        : s
    ))
  }, [])

  const saveEdit = useCallback((sectionId: string, ruleId: string) => {
    setSections(prev => prev.map(s =>
      s.id === sectionId
        ? { ...s, rules: s.rules.map(r => r.id === ruleId ? { ...r, text: editingText } : r) }
        : s
    ))
    setEditingId(null)
    setEditingText('')
  }, [editingText])

  const addRule = useCallback((sectionId: string) => {
    if (!newRuleText.trim()) return
    const newRule: RuleItem = {
      id: `custom-${Date.now()}`,
      text: newRuleText.trim(),
      source: 'manual',
      enabled: true,
    }
    setSections(prev => prev.map(s =>
      s.id === sectionId ? { ...s, rules: [...s.rules, newRule] } : s
    ))
    setNewRuleText('')
    setAddingRule(false)
  }, [newRuleText])

  const addSuggestedRule = useCallback(() => {
    const newRule: RuleItem = {
      id: `suggested-${Date.now()}`,
      text: 'All Ruby services use Puma as the web server (100% consistency across 6 Ruby services).',
      source: 'auto-detected',
      enabled: true,
    }
    setSections(prev => prev.map(s =>
      s.id === 'detected' ? { ...s, rules: [...s.rules, newRule] } : s
    ))
    setSuggestedDismissed(true)
  }, [])

  // JSON drawer handlers
  const openDrawer = useCallback(() => {
    setJsonText(sectionsToJson(sections))
    setJsonError(null)
    setJsonApplied(false)
    setDrawerOpen(true)
  }, [sections])

  const applyJson = useCallback(() => {
    const { sections: next, error } = jsonToSections(jsonText)
    if (error) {
      setJsonError(error)
      return
    }
    const existingCount = sections.flatMap(s => s.rules || []).length
    const newCount = next.flatMap(s => s.rules || []).length
    const confirmed = window.confirm(
      `This will replace all current rules.\n\n` +
      `Current: ${existingCount} rules\n` +
      `Import: ${newCount} rules\n\n` +
      `Proceed?`
    )
    if (!confirmed) return
    setSections(next)
    setJsonError(null)
    setJsonApplied(true)
    applyTimeoutRef.current = setTimeout(() => {
      setDrawerOpen(false)
      setJsonApplied(false)
    }, 800)
  }, [jsonText, sections])

  const exportJson = useCallback(() => {
    const blob = new Blob([jsonText], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'platform-rules.json'
    a.click()
    URL.revokeObjectURL(url)
  }, [jsonText])

  const handleFileImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      setJsonText(ev.target?.result as string)
      setJsonError(null)
    }
    reader.readAsText(file)
    e.target.value = ''
  }, [])

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '210px 1fr', gap: 16, minHeight: 460 }}>
        {/* Left: section list */}
        <div
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          {sections.map(s => (
            <div
              key={s.id}
              onClick={() => setSelectedSection(s.id)}
              style={{
                padding: '9px 14px',
                background: selectedSection === s.id ? 'var(--bg-hover)' : 'transparent',
                borderLeft: `3px solid ${selectedSection === s.id ? s.accent : 'transparent'}`,
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                transition: 'background 0.1s',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  fontWeight: selectedSection === s.id ? 700 : 500,
                  color: selectedSection === s.id ? s.accent : 'var(--text-secondary)',
                  letterSpacing: '0.06em',
                }}
              >
                {s.locked && '🔒 '}{s.auto && '◐ '}{s.title}
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 3,
                  padding: '1px 5px',
                }}
              >
                {s.rules.length}
              </span>
            </div>
          ))}
        </div>

        {/* Right: rules for selected section */}
        {currentSection && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 20,
                  fontWeight: 700,
                  color: currentSection.accent,
                }}
              >
                {currentSection.title.charAt(0) + currentSection.title.slice(1).toLowerCase()} rules
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <SmBtn onClick={openDrawer}>
                  <Braces size={10} /> JSON
                </SmBtn>
                {!currentSection.locked && (
                  <SmBtn primary onClick={() => setAddingRule(true)}>
                    <Plus size={10} /> add rule
                  </SmBtn>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {currentSection.rules.map(rule => (
                <div
                  key={rule.id}
                  style={{
                    background: rule.enabled ? 'var(--bg-elevated)' : 'var(--bg-secondary)',
                    border: `1px solid ${rule.enabled ? 'var(--border-subtle)' : '#dbd7ce'}`,
                    borderLeft: `3px solid ${rule.enabled ? currentSection.accent : 'var(--border-subtle)'}`,
                    borderRadius: 6,
                    padding: '10px 14px',
                    opacity: rule.enabled ? 1 : 0.6,
                  }}
                >
                  {editingId === rule.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <input
                        value={editingText}
                        onChange={e => setEditingText(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') saveEdit(currentSection.id, rule.id)
                          if (e.key === 'Escape') { setEditingId(null); setEditingText('') }
                        }}
                        autoFocus
                        style={{
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--agent-build)',
                          borderRadius: 4,
                          padding: '6px 10px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          color: 'var(--text-primary)',
                          outline: 'none',
                          width: '100%',
                        }}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <SmBtn primary onClick={() => saveEdit(currentSection.id, rule.id)}>
                          <Check size={10} /> save
                        </SmBtn>
                        <SmBtn onClick={() => { setEditingId(null); setEditingText('') }}>cancel</SmBtn>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1 }}>
                          <span
                            style={{
                              color: rule.enabled ? (currentSection.locked ? 'var(--error)' : 'var(--success)') : 'var(--text-muted)',
                              fontSize: 13,
                              lineHeight: '18px',
                              flexShrink: 0,
                            }}
                          >
                            {currentSection.locked ? '✗' : rule.enabled ? '✓' : '○'}
                          </span>
                          <span
                            style={{
                              fontFamily: 'var(--font-ui)',
                              fontSize: 13,
                              color: rule.enabled ? 'var(--text-secondary)' : 'var(--text-muted)',
                              lineHeight: 1.5,
                            }}
                          >
                            {rule.text}
                          </span>
                        </div>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 9,
                            color: 'var(--text-muted)',
                            flexShrink: 0,
                            marginLeft: 12,
                          }}
                        >
                          {rule.source}
                        </span>
                      </div>
                      {!currentSection.locked && (
                        <div style={{ display: 'flex', gap: 5, marginLeft: 21 }}>
                          <SmBtn onClick={() => { setEditingId(rule.id); setEditingText(rule.text) }}>
                            <Edit2 size={9} /> edit
                          </SmBtn>
                          <SmBtn onClick={() => toggleRule(currentSection.id, rule.id)}>
                            {rule.enabled ? 'disable' : 'enable'}
                          </SmBtn>
                          <SmBtn danger onClick={() => deleteRule(currentSection.id, rule.id)}>
                            <Trash2 size={9} /> delete
                          </SmBtn>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}

              {/* Add rule form */}
              {addingRule && !currentSection.locked && (
                <div
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px dashed var(--border-default)',
                    borderRadius: 6,
                    padding: '10px 14px',
                  }}
                >
                  <input
                    value={newRuleText}
                    onChange={e => setNewRuleText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') addRule(currentSection.id)
                      if (e.key === 'Escape') { setAddingRule(false); setNewRuleText('') }
                    }}
                    placeholder="Describe the rule…"
                    autoFocus
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--agent-build)',
                      borderRadius: 4,
                      padding: '6px 10px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                      outline: 'none',
                      width: '100%',
                      marginBottom: 8,
                    }}
                  />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <SmBtn primary onClick={() => addRule(currentSection.id)}>
                      <Check size={10} /> add
                    </SmBtn>
                    <SmBtn onClick={() => { setAddingRule(false); setNewRuleText('') }}>cancel</SmBtn>
                  </div>
                </div>
              )}

              {/* AI suggested rule */}
              {currentSection.id === 'detected' && !suggestedDismissed && (
                <div
                  style={{
                    background: '#fef3e2',
                    border: '1px dashed #f5d9a0',
                    borderLeft: '3px solid var(--warning)',
                    borderRadius: 6,
                    padding: '10px 14px',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'var(--warning)',
                      letterSpacing: '0.08em',
                      marginBottom: 4,
                    }}
                  >
                    SUGGESTED · detected from recent PRs
                  </div>
                  <div style={{ fontFamily: 'var(--font-ui)', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                    "All Ruby services use Puma as the web server (100% consistency across 6 Ruby services)."
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <SmBtn primary onClick={addSuggestedRule}>
                      <Check size={10} /> add as rule
                    </SmBtn>
                    <SmBtn onClick={() => setSuggestedDismissed(true)}>not now</SmBtn>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── JSON Drawer ─────────────────────────────────────────────────────── */}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleFileImport}
      />

      {drawerOpen && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setDrawerOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(22,22,26,0.25)',
              zIndex: 200,
              animation: 'fadeIn 0.18s ease',
            }}
          />

          {/* Drawer panel */}
          <div
            style={{
              position: 'fixed',
              top: 0,
              right: 0,
              bottom: 0,
              width: 520,
              background: 'var(--bg-primary)',
              borderLeft: '1px solid var(--border-subtle)',
              zIndex: 201,
              display: 'flex',
              flexDirection: 'column',
              animation: 'drawerIn 0.22s cubic-bezier(0.22,1,0.36,1)',
              boxShadow: '-8px 0 32px rgba(22,22,26,0.12)',
            }}
          >
            {/* Drawer header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-elevated)',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Braces size={16} color="var(--agent-build)" />
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 18,
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      lineHeight: 1.1,
                    }}
                  >
                    Rules as JSON
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    Edit, import, or export all rule sections at once
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Schema hint */}
            <div
              style={{
                padding: '10px 20px',
                background: 'var(--bg-secondary)',
                borderBottom: '1px solid var(--border-subtle)',
                flexShrink: 0,
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.7 }}>
                <span style={{ color: 'var(--agent-build)' }}>Schema:</span>{' '}
                {'{ version, project, sections: [ { id, title, accent, locked, auto, rules: [ { id, text, source, enabled } ] } ] }'}
              </div>
            </div>

            {/* JSON textarea */}
            <textarea
              value={jsonText}
              onChange={e => { setJsonText(e.target.value); setJsonError(null) }}
              spellCheck={false}
              style={{
                flex: 1,
                resize: 'none',
                border: 'none',
                outline: 'none',
                padding: '16px 20px',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                lineHeight: 1.7,
                color: 'var(--text-primary)',
                background: 'var(--bg-primary)',
                overflowY: 'auto',
              }}
            />

            {/* Error banner */}
            {jsonError && (
              <div
                style={{
                  padding: '10px 20px',
                  background: '#fde8e8',
                  borderTop: '1px solid #f5b8b0',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  flexShrink: 0,
                }}
              >
                <AlertCircle size={14} color="var(--error)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--error)', lineHeight: 1.5 }}>
                  {jsonError}
                </span>
              </div>
            )}

            {/* Drawer footer */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-elevated)',
                flexShrink: 0,
                gap: 8,
              }}
            >
              {/* Left: import / export */}
              <div style={{ display: 'flex', gap: 6 }}>
                <SmBtn onClick={() => fileInputRef.current?.click()}>
                  <Upload size={10} /> import file
                </SmBtn>
                <SmBtn onClick={exportJson}>
                  <Download size={10} /> export
                </SmBtn>
              </div>

              {/* Right: cancel / apply */}
              <div style={{ display: 'flex', gap: 6 }}>
                <SmBtn onClick={() => setDrawerOpen(false)}>cancel</SmBtn>
                <button
                  onClick={applyJson}
                  style={{
                    background: jsonApplied ? 'var(--success)' : 'var(--agent-build)',
                    border: 'none',
                    borderRadius: 4,
                    padding: '5px 14px',
                    color: '#fff',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    transition: 'background 0.2s',
                  }}
                >
                  {jsonApplied ? <><Check size={11} /> Applied</> : <><Check size={11} /> Apply</>}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}

// ── Index Activity Log tab ────────────────────────────────────────────────────

function IndexActivityLogTab({ onTriggerReindex }: { onTriggerReindex: () => void }) {
  const [log, setLog] = useState<LogRow[]>(INITIAL_LOG)
  const [triggering, setTriggering] = useState<string | null>(null)
  const triggerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (triggerTimeoutRef.current) clearTimeout(triggerTimeoutRef.current)
    }
  }, [])

  const triggerReindex = useCallback((row: LogRow) => {
    setTriggering(row.id)
    triggerTimeoutRef.current = setTimeout(() => {
      const newRow: LogRow = {
        id: `manual-${Date.now()}`,
        when: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
        file: row.file,
        trigger: 'Manual trigger',
        status: 'indexed',
        size: row.size,
      }
      setLog(prev => [newRow, ...prev])
      setTriggering(null)
      onTriggerReindex()
    }, 1500)
  }, [onTriggerReindex])

  const exportLog = useCallback(() => {
    const csv = [
      'WHEN,FILE,TRIGGER,STATUS,SIZE',
      ...log.map(r => `"${r.when}","${r.file}","${r.trigger}","${r.status}","${r.size}"`),
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'index-activity-log.csv'
    a.click()
    URL.revokeObjectURL(url)
  }, [log])

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12, gap: 8 }}>
        <SmBtn onClick={exportLog}>
          <Download size={10} /> export CSV
        </SmBtn>
      </div>
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 8,
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '100px 1fr 160px 90px 60px 80px',
            gap: 8,
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
          }}
        >
          {['WHEN', 'FILE / SCOPE', 'TRIGGER', 'STATUS', 'SIZE', ''].map((h, i) => (
            <span
              key={i}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'var(--text-muted)',
                letterSpacing: '0.08em',
                fontWeight: 600,
              }}
            >
              {h}
            </span>
          ))}
        </div>

        {log.map((row, i) => (
          <div
            key={row.id}
            style={{
              display: 'grid',
              gridTemplateColumns: '100px 1fr 160px 90px 60px 80px',
              gap: 8,
              padding: '10px 16px',
              borderBottom: i < log.length - 1 ? '1px solid rgba(200,194,180,0.27)' : 'none',
              alignItems: 'center',
            }}
          >
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
              {row.when}
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {row.file}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
              {row.trigger}
            </span>
            <span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  fontWeight: 600,
                  color: statusColor(row.status),
                  background: statusBg(row.status),
                  border: `1px solid ${statusBorder(row.status)}`,
                  borderRadius: 4,
                  padding: '2px 8px',
                }}
              >
                {row.status}
              </span>
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
              {row.size}
            </span>
            <SmBtn
              onClick={() => triggerReindex(row)}
              disabled={triggering === row.id}
            >
              {triggering === row.id ? '…' : 're-index'}
            </SmBtn>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            padding: '12px 16px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.08em', marginBottom: 4 }}>
            NEXT INCREMENTAL INDEX
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-primary)' }}>
            On next PR merge
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            Full re-index scheduled: daily at 00:00 UTC
          </div>
        </div>
        <div
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            padding: '12px 16px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.08em', marginBottom: 4 }}>
            EMBEDDINGS · PGVECTOR
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-primary)' }}>
            847k / 861k vectors stored
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--success)', marginTop: 4 }}>
            98.4% coverage · voyage-code-3
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Forbidden Zones tab ───────────────────────────────────────────────────────

function ForbiddenZonesTab({
  sections,
  setSections,
}: {
  sections: RuleSection[]
  setSections: React.Dispatch<React.SetStateAction<RuleSection[]>>
}) {
  const [adding, setAdding] = useState(false)
  const [newPath, setNewPath] = useState('')
  const [newReason, setNewReason] = useState('')

  const forbiddenSection = sections.find(s => s.id === 'forbidden' || s.title?.toLowerCase().includes('forbidden'))

  // Map RuleItem.text → ForbiddenZone-like display object
  const zones: ForbiddenZone[] = (forbiddenSection?.rules ?? []).map(r => ({
    id: r.id,
    path: r.text.split(' — ')[0].split(' — ')[0].split(' —')[0].trim(),
    reason: r.text.includes(' — ') ? r.text.split(' — ').slice(1).join(' — ').trim() : r.text,
  }))

  const removeZone = useCallback((id: string) => {
    if (!forbiddenSection) return
    setSections(prev => prev.map(s =>
      s.id === forbiddenSection.id
        ? { ...s, rules: s.rules.filter(r => r.id !== id) }
        : s
    ))
  }, [forbiddenSection, setSections])

  const addZone = useCallback(() => {
    if (!newPath.trim() || !newReason.trim() || !forbiddenSection) return
    const newRule: RuleItem = {
      id: `fz-${Date.now()}`,
      text: `${newPath.trim()} — ${newReason.trim()}`,
      source: 'manual',
      enabled: true,
    }
    setSections(prev => prev.map(s =>
      s.id === forbiddenSection.id
        ? { ...s, rules: [...s.rules, newRule] }
        : s
    ))
    setNewPath('')
    setNewReason('')
    setAdding(false)
  }, [newPath, newReason, forbiddenSection, setSections])

  return (
    <div style={{ maxWidth: 740 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
          These paths are read-only for all agents. Write attempts are blocked at the gateway.
        </div>
        <SmBtn primary onClick={() => setAdding(true)}>
          <Plus size={10} /> add zone
        </SmBtn>
      </div>

      {zones.map((zone) => (
        <div
          key={zone.id}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            background: '#fde8e8',
            border: '1px solid #f5b8b0',
            borderLeft: '3px solid var(--error)',
            borderRadius: 6,
            padding: '12px 16px',
            marginBottom: 10,
          }}
        >
          <Lock size={14} color="var(--error)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--error)',
                marginBottom: 4,
              }}
            >
              {zone.path}
            </div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {zone.reason}
            </div>
          </div>
          <button
            onClick={() => {
              if (window.confirm(
                `Remove "${zone.path}"?\n\nThis will allow agents to write to this path.`
              )) {
                removeZone(zone.id)
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--error)',
              opacity: 0.5,
              padding: 2,
              flexShrink: 0,
            }}
            title="Remove zone"
          >
            <X size={13} />
          </button>
        </div>
      ))}

      {adding && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px dashed var(--border-default)',
            borderRadius: 6,
            padding: '14px 16px',
            marginBottom: 10,
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
            NEW FORBIDDEN ZONE
          </div>
          <input
            value={newPath}
            onChange={e => setNewPath(e.target.value)}
            placeholder="/path/or/glob/**"
            style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--agent-build)',
              borderRadius: 4,
              padding: '6px 10px',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              color: 'var(--text-primary)',
              outline: 'none',
              width: '100%',
              marginBottom: 8,
            }}
          />
          <textarea
            value={newReason}
            onChange={e => setNewReason(e.target.value)}
            placeholder="Reason agents must not write here…"
            rows={2}
            style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 4,
              padding: '6px 10px',
              fontFamily: 'var(--font-ui)',
              fontSize: 13,
              color: 'var(--text-primary)',
              outline: 'none',
              width: '100%',
              resize: 'none',
              marginBottom: 10,
            }}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <SmBtn primary onClick={addZone}>
              <Lock size={10} /> lock path
            </SmBtn>
            <SmBtn onClick={() => { setAdding(false); setNewPath(''); setNewReason('') }}>cancel</SmBtn>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

type ReindexState = 'idle' | 'running' | 'done'

export default function CodebasePage() {
  const [activeTab, setActiveTab] = useState('architecture')
  const [reindexState, setReindexState] = useState<ReindexState>('idle')
  const [reindexProgress, setReindexProgress] = useState(0)
  const [lastIndexed, setLastIndexed] = useState('4h ago')
  const [sections, setSections] = useState<RuleSection[]>(INITIAL_RULE_SECTIONS)

  const reindexIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const reindexDoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (reindexIntervalRef.current) clearInterval(reindexIntervalRef.current)
      if (reindexDoneTimeoutRef.current) clearTimeout(reindexDoneTimeoutRef.current)
    }
  }, [])

  const activeRuleCount = sections.flatMap(s => s.rules || []).filter(r => r.enabled !== false).length

  const handleReindex = useCallback(() => {
    if (reindexState === 'running') return
    setReindexState('running')
    setReindexProgress(0)

    const start = Date.now()
    const duration = 2400
    reindexIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, (elapsed / duration) * 100)
      setReindexProgress(pct)
      if (pct >= 100) {
        if (reindexIntervalRef.current) clearInterval(reindexIntervalRef.current)
        setReindexState('done')
        setLastIndexed('just now')
        reindexDoneTimeoutRef.current = setTimeout(() => setReindexState('idle'), 3000)
      }
    }, 50)
  }, [reindexState])

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        fontFamily: 'var(--font-ui)',
        padding: 32,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 30,
              fontWeight: 700,
              color: 'var(--text-primary)',
              margin: 0,
              marginBottom: 4,
              lineHeight: 1.1,
            }}
          >
            Project Memory
          </h1>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-muted)' }}>
            payments-platform · indexed {lastIndexed}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Re-index Now */}
          <button
            onClick={handleReindex}
            disabled={reindexState === 'running'}
            style={{
              background: reindexState === 'done' ? 'var(--success)' : 'var(--agent-build)',
              border: 'none',
              borderRadius: 6,
              padding: '8px 16px',
              color: '#fff',
              fontFamily: 'var(--font-ui)',
              fontSize: 13,
              fontWeight: 600,
              cursor: reindexState === 'running' ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              transition: 'background 0.2s',
              minWidth: 140,
              justifyContent: 'center',
              opacity: reindexState === 'running' ? 0.85 : 1,
            }}
          >
            <RefreshCw
              size={13}
              style={{
                animation: reindexState === 'running' ? 'spin 0.8s linear infinite' : 'none',
              }}
            />
            {reindexState === 'running' ? 'Indexing…' : reindexState === 'done' ? 'Indexed ✓' : 'Re-index Now'}
          </button>

          {/* Configure Rules */}
          <button
            onClick={() => setActiveTab('rules')}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-default)',
              borderRadius: 6,
              padding: '8px 16px',
              color: 'var(--text-secondary)',
              fontFamily: 'var(--font-ui)',
              fontSize: 13,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Settings size={13} />
            Configure Rules
          </button>
        </div>
      </div>

      {/* Re-index progress bar */}
      {reindexState === 'running' && (
        <div
          style={{
            height: 3,
            background: 'var(--border-subtle)',
            borderRadius: 2,
            overflow: 'hidden',
            marginBottom: 16,
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${reindexProgress}%`,
              background: 'linear-gradient(90deg, var(--agent-build), var(--success))',
              borderRadius: 2,
              transition: 'width 0.05s linear',
            }}
          />
        </div>
      )}

      {/* Metric cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
          marginBottom: 32,
        }}
      >
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Code2 size={14} color="var(--info)" />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>
              CODEBASE SIZE
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
            847,234 lines
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            23 services · 4 languages
          </div>
        </div>

        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid var(--success)', display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>
              INDEX COVERAGE
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
            98.4%
          </div>
          <div style={{ height: 4, background: 'var(--border-subtle)', borderRadius: 2, overflow: 'hidden', marginBottom: 6 }}>
            <div style={{ height: '100%', width: '98.4%', background: 'linear-gradient(90deg, var(--success), var(--agent-monitor))', borderRadius: 2 }} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            847k / 861k indexed
          </div>
        </div>

        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Shield size={14} color="var(--warning)" />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>
              PROJECT RULES
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
            {activeRuleCount} rules active
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            from PLATFORM.md + detected
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-subtle)',
            marginBottom: 24,
            overflowX: 'auto',
          }}
        >
          {[
            { value: 'architecture', label: 'Architecture Map' },
            { value: 'rules',        label: 'Project Rules' },
            { value: 'log',          label: 'Index Activity Log' },
            { value: 'forbidden',    label: 'Forbidden Zones' },
          ].map(({ value, label }) => (
            <Tabs.Trigger key={value} value={value} style={tabStyle(activeTab === value)}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="architecture">
          <ArchitectureMapTab />
        </Tabs.Content>

        <Tabs.Content value="rules">
          <ProjectRulesTab sections={sections} setSections={setSections} />
        </Tabs.Content>

        <Tabs.Content value="log">
          <IndexActivityLogTab onTriggerReindex={handleReindex} />
        </Tabs.Content>

        <Tabs.Content value="forbidden">
          <ForbiddenZonesTab sections={sections} setSections={setSections} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
