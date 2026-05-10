import React, { useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import {
  Activity,
  BookOpen,
  Clock,
  Code2,
  GitMerge,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  XCircle,
} from 'lucide-react'
import { DataTable } from '@/components/shared/DataTable'
import { StatusBadge } from '@/components/shared/StatusBadge'
import type { ColumnDef } from '@tanstack/react-table'

// ── Types ──────────────────────────────────────────────────────────────────────

interface ServiceNode {
  id: string
  name: string
  language: 'TypeScript' | 'Python' | 'Go' | 'Ruby' | 'Java'
  owner: string
  lines: number
  lastModified: string
  agentAccess: 'full' | 'read-only' | 'frozen'
  deps: string[]
  col: number
  row: number
}

interface ProjectRule {
  id: string
  text: string
  status: 'active' | 'frozen'
}

interface IndexLogEntry {
  id: string
  timestamp: string
  file: string
  trigger: string
  status: 'indexed' | 'skipped' | 'error'
}

// ── Mock Data ─────────────────────────────────────────────────────────────────

const SERVICES: ServiceNode[] = [
  {
    id: 'api-gateway',
    name: 'api-gateway',
    language: 'TypeScript',
    owner: '@platform-team',
    lines: 12480,
    lastModified: '2h ago',
    agentAccess: 'full',
    deps: ['auth-service', 'payments-api'],
    col: 0,
    row: 0,
  },
  {
    id: 'auth-service',
    name: 'auth-service',
    language: 'Go',
    owner: '@security-team',
    lines: 8924,
    lastModified: '1d ago',
    agentAccess: 'read-only',
    deps: ['user-db'],
    col: 1,
    row: 0,
  },
  {
    id: 'payments-api',
    name: 'payments-api',
    language: 'Java',
    owner: '@payments-team',
    lines: 22341,
    lastModified: '3h ago',
    agentAccess: 'full',
    deps: ['orders-db'],
    col: 2,
    row: 0,
  },
  {
    id: 'notification',
    name: 'notification-svc',
    language: 'Python',
    owner: '@comms-team',
    lines: 5102,
    lastModified: '5h ago',
    agentAccess: 'full',
    deps: [],
    col: 0,
    row: 1,
  },
  {
    id: 'user-db',
    name: 'user-db',
    language: 'Go',
    owner: '@data-team',
    lines: 3801,
    lastModified: '2d ago',
    agentAccess: 'frozen',
    deps: [],
    col: 1,
    row: 1,
  },
  {
    id: 'orders-db',
    name: 'orders-db',
    language: 'Python',
    owner: '@data-team',
    lines: 4412,
    lastModified: '1d ago',
    agentAccess: 'read-only',
    deps: [],
    col: 2,
    row: 1,
  },
]

const LANG_COLOR: Record<string, { bg: string; border: string; color: string }> = {
  TypeScript: { bg: '#0D1F3C', border: '#1E3A5F', color: '#3B82F6' },
  Python: { bg: '#1C1105', border: '#78350F', color: '#F59E0B' },
  Go: { bg: '#0D1F1F', border: '#134E4A', color: '#10B981' },
  Ruby: { bg: '#1C0505', border: '#7F1D1D', color: '#EF4444' },
  Java: { bg: '#120D1F', border: '#3B1D6B', color: '#A855F7' },
}

const ACCESS_LABELS: Record<string, { label: string; color: string }> = {
  full: { label: 'Full Access', color: '#22C55E' },
  'read-only': { label: 'Read-Only', color: '#F59E0B' },
  frozen: { label: 'Frozen', color: '#EF4444' },
}

const ARCH_RULES: ProjectRule[] = [
  { id: 'r1', text: 'Orchestration: LangGraph only. No CrewAI.', status: 'active' },
  { id: 'r2', text: 'Sandboxing: E2B Firecracker for all agent code execution.', status: 'active' },
  { id: 'r3', text: 'Memory: Mem0 for agent memory.', status: 'active' },
  { id: 'r4', text: 'Customer data must not leave customer VPC.', status: 'active' },
]

const FROZEN_ZONES: ProjectRule[] = [
  { id: 'f1', text: '/core/auth/** — Frozen. Changes require security review.', status: 'frozen' },
  { id: 'f2', text: '/db/migrations/** — Manual only. No AI-generated migrations.', status: 'frozen' },
  { id: 'f3', text: '/config/production/ — Production config is read-only.', status: 'frozen' },
]

const CODE_STANDARDS: ProjectRule[] = [
  { id: 'c1', text: 'Test coverage minimum: 80%', status: 'active' },
  { id: 'c2', text: 'Snyk + SonarQube required on all PRs.', status: 'active' },
  { id: 'c3', text: 'No hardcoded credentials.', status: 'active' },
]

const INDEX_LOG: IndexLogEntry[] = [
  { id: 'l1', timestamp: '2026-05-10 14:23:01', file: 'payments-api/PaymentService.java', trigger: 'PR #248 merge', status: 'indexed' },
  { id: 'l2', timestamp: '2026-05-10 13:47:12', file: 'auth-service/jwt/validator.go', trigger: 'PR #246 merge', status: 'indexed' },
  { id: 'l3', timestamp: '2026-05-10 12:30:00', file: 'Full re-index (all services)', trigger: 'Scheduled', status: 'indexed' },
  { id: 'l4', timestamp: '2026-05-10 11:18:44', file: 'notification-svc/sendgrid.py', trigger: 'PR #244 merge', status: 'indexed' },
  { id: 'l5', timestamp: '2026-05-10 09:55:21', file: 'api-gateway/middleware/auth.ts', trigger: 'PR #243 merge', status: 'indexed' },
  { id: 'l6', timestamp: '2026-05-09 18:22:08', file: 'orders-db/schema/orders.py', trigger: 'PR #241 merge', status: 'skipped' },
  { id: 'l7', timestamp: '2026-05-09 15:10:33', file: 'user-db/models/user.go', trigger: 'Manual trigger', status: 'indexed' },
  { id: 'l8', timestamp: '2026-05-09 10:00:00', file: 'Full re-index (all services)', trigger: 'Scheduled', status: 'indexed' },
]

// ── Architecture Map ───────────────────────────────────────────────────────────

function ServiceCard({
  service,
  selected,
  onClick,
}: {
  service: ServiceNode
  selected: boolean
  onClick: () => void
}) {
  const langCfg = LANG_COLOR[service.language] ?? LANG_COLOR.TypeScript
  return (
    <button
      onClick={onClick}
      style={{
        background: selected ? '#161928' : '#111320',
        border: `1px solid ${selected ? '#363B5C' : '#1C1E30'}`,
        borderRadius: '8px',
        padding: '14px 16px',
        cursor: 'pointer',
        textAlign: 'left',
        width: '200px',
        transition: 'all 0.15s ease',
        outline: 'none',
        boxShadow: selected ? '0 0 0 1px #2563EB' : 'none',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '12px',
            fontWeight: 600,
            color: '#E2E8F0',
          }}
        >
          {service.name}
        </span>
        {service.agentAccess === 'frozen' && <Lock size={11} color="#EF4444" />}
      </div>
      <span
        style={{
          display: 'inline-block',
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '10px',
          color: langCfg.color,
          background: langCfg.bg,
          border: `1px solid ${langCfg.border}`,
          borderRadius: '3px',
          padding: '1px 7px',
          marginBottom: '6px',
        }}
      >
        {service.language}
      </span>
      <div style={{ fontSize: '11px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace" }}>
        {service.owner}
      </div>
    </button>
  )
}

function ArchitectureMap() {
  const [selected, setSelected] = useState<ServiceNode | null>(null)

  const row0 = SERVICES.filter((s) => s.row === 0)
  const row1 = SERVICES.filter((s) => s.row === 1)

  return (
    <div style={{ display: 'flex', gap: '24px' }}>
      {/* Graph */}
      <div style={{ flex: 1 }}>
        <div style={{ marginBottom: '8px', fontSize: '11px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace" }}>
          Click a service to inspect
        </div>
        <div
          style={{
            background: '#0D0F1A',
            border: '1px solid #1C1E30',
            borderRadius: '8px',
            padding: '32px',
          }}
        >
          {/* Row 0 */}
          <div style={{ display: 'flex', gap: '24px', justifyContent: 'center', marginBottom: '40px' }}>
            {row0.map((s) => (
              <ServiceCard
                key={s.id}
                service={s}
                selected={selected?.id === s.id}
                onClick={() => setSelected(selected?.id === s.id ? null : s)}
              />
            ))}
          </div>

          {/* Connecting lines */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', marginBottom: '0' }}>
            {row0.map((s) => {
              const below = row1.find((r) => s.deps.includes(r.id) || r.name === 'user-db' && s.id === 'auth-service' || r.name === 'orders-db' && s.id === 'payments-api')
              return (
                <div key={s.id} style={{ width: '200px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  {below && (
                    <div
                      style={{
                        width: '2px',
                        height: '40px',
                        background: 'linear-gradient(to bottom, #252840, #1C1E30)',
                        marginBottom: '-1px',
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>

          {/* Row 1 */}
          <div style={{ display: 'flex', gap: '24px', justifyContent: 'center' }}>
            {row1.map((s) => (
              <ServiceCard
                key={s.id}
                service={s}
                selected={selected?.id === s.id}
                onClick={() => setSelected(selected?.id === s.id ? null : s)}
              />
            ))}
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', gap: '16px', marginTop: '12px', flexWrap: 'wrap' }}>
          {Object.entries(LANG_COLOR).map(([lang, cfg]) => (
            <span
              key={lang}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                color: cfg.color,
                fontFamily: "'IBM Plex Mono', monospace",
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '2px',
                  background: cfg.color,
                  display: 'inline-block',
                }}
              />
              {lang}
            </span>
          ))}
        </div>
      </div>

      {/* Inspector panel */}
      {selected && (
        <div
          style={{
            width: '260px',
            background: '#111320',
            border: '1px solid #1C1E30',
            borderRadius: '8px',
            padding: '20px',
            flexShrink: 0,
            height: 'fit-content',
          }}
        >
          <div
            style={{
              fontFamily: "'Syne', sans-serif",
              fontSize: '15px',
              fontWeight: 700,
              color: '#E2E8F0',
              marginBottom: '16px',
            }}
          >
            {selected.name}
          </div>
          {[
            { label: 'Owner', value: selected.owner },
            { label: 'Language', value: selected.language },
            { label: 'Lines', value: selected.lines.toLocaleString() },
            { label: 'Last Modified', value: selected.lastModified },
          ].map(({ label, value }) => (
            <div key={label} style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '10px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace", marginBottom: '2px' }}>
                {label.toUpperCase()}
              </div>
              <div style={{ fontSize: '13px', color: '#E2E8F0', fontFamily: "'IBM Plex Mono', monospace" }}>
                {value}
              </div>
            </div>
          ))}
          <div>
            <div style={{ fontSize: '10px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace", marginBottom: '6px' }}>
              AGENT ACCESS
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '12px',
                color: ACCESS_LABELS[selected.agentAccess].color,
                background: '#0D0F1A',
                border: `1px solid ${ACCESS_LABELS[selected.agentAccess].color}33`,
                borderRadius: '4px',
                padding: '4px 10px',
              }}
            >
              {selected.agentAccess === 'frozen' && <Lock size={11} />}
              {ACCESS_LABELS[selected.agentAccess].label}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Project Rules Tab ─────────────────────────────────────────────────────────

function RuleRow({ rule, isFrozen }: { rule: ProjectRule; isFrozen?: boolean }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 14px',
        borderRadius: '4px',
        background: hovered ? '#161928' : 'transparent',
        transition: 'background 0.1s ease',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
        <span style={{ marginTop: '2px', flexShrink: 0 }}>
          {isFrozen ? (
            <XCircle size={14} color="#EF4444" />
          ) : (
            <span
              style={{
                display: 'inline-block',
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                background: '#22C55E',
                flexShrink: 0,
              }}
            />
          )}
        </span>
        <span style={{ fontSize: '13px', color: isFrozen ? '#F87171' : '#94A3B8', lineHeight: 1.5 }}>
          {rule.text}
        </span>
      </div>
      {hovered && (
        <button
          style={{
            background: 'transparent',
            border: '1px solid #252840',
            borderRadius: '4px',
            padding: '3px 10px',
            color: '#94A3B8',
            fontSize: '11px',
            fontFamily: "'IBM Plex Mono', monospace",
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          Edit
        </button>
      )}
    </div>
  )
}

interface RuleSectionProps {
  title: string
  rules: ProjectRule[]
  isFrozen?: boolean
  accent?: string
}

function RuleSection({ title, rules, isFrozen, accent }: RuleSectionProps) {
  return (
    <div
      style={{
        background: isFrozen ? '#0E0A0A' : '#111320',
        border: `1px solid ${isFrozen ? '#3D1A1A' : '#1C1E30'}`,
        borderRadius: '8px',
        marginBottom: '16px',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: `1px solid ${isFrozen ? '#3D1A1A' : '#1C1E30'}`,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        {isFrozen ? (
          <Shield size={13} color="#EF4444" />
        ) : (
          <BookOpen size={13} color={accent ?? '#6366F1'} />
        )}
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.1em',
            color: isFrozen ? '#EF4444' : '#94A3B8',
            textTransform: 'uppercase',
          }}
        >
          {title}
        </span>
      </div>
      <div style={{ padding: '6px 0' }}>
        {rules.map((r) => (
          <RuleRow key={r.id} rule={r} isFrozen={isFrozen} />
        ))}
      </div>
      <div
        style={{
          padding: '8px 14px',
          borderTop: `1px solid ${isFrozen ? '#3D1A1A' : '#1C1E30'}`,
        }}
      >
        <button
          style={{
            background: 'transparent',
            border: '1px dashed #252840',
            borderRadius: '4px',
            padding: '5px 12px',
            color: '#5A6080',
            fontSize: '12px',
            fontFamily: "'IBM Plex Mono', monospace",
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <Plus size={11} />
          Add Rule
        </button>
      </div>
    </div>
  )
}

function ProjectRulesTab() {
  return (
    <div style={{ maxWidth: '720px' }}>
      <RuleSection title="Architecture Rules" rules={ARCH_RULES} accent="#6366F1" />
      <RuleSection title="Frozen Zones" rules={FROZEN_ZONES} isFrozen />
      <RuleSection title="Code Standards" rules={CODE_STANDARDS} accent="#10B981" />
    </div>
  )
}

// ── Index Activity Log ─────────────────────────────────────────────────────────

const LOG_STATUS_MAP: Record<string, 'passed' | 'skipped' | 'failed'> = {
  indexed: 'passed',
  skipped: 'skipped',
  error: 'failed',
}

const LOG_COLUMNS: ColumnDef<IndexLogEntry>[] = [
  {
    id: 'timestamp',
    accessorKey: 'timestamp',
    header: 'Timestamp',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>
        {row.original.timestamp}
      </span>
    ),
  },
  {
    id: 'file',
    accessorKey: 'file',
    header: 'File / Scope',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#E2E8F0' }}>
        {row.original.file}
      </span>
    ),
  },
  {
    id: 'trigger',
    accessorKey: 'trigger',
    header: 'Trigger',
    cell: ({ row }) => (
      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#94A3B8' }}>
        {row.original.trigger.startsWith('PR') ? (
          <GitMerge size={12} color="#6366F1" />
        ) : (
          <Clock size={12} color="#5A6080" />
        )}
        {row.original.trigger}
      </span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={LOG_STATUS_MAP[row.original.status]} />
    ),
  },
]

// ── Metric Cards ──────────────────────────────────────────────────────────────

function MetricCard({
  icon,
  label,
  value,
  sub,
  progress,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub?: string
  progress?: number
}) {
  return (
    <div
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderRadius: '8px',
        padding: '18px 20px',
        flex: 1,
        minWidth: '200px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
        {icon}
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '11px',
            color: '#5A6080',
            letterSpacing: '0.06em',
          }}
        >
          {label}
        </span>
      </div>
      <div
        style={{
          fontFamily: "'Syne', sans-serif",
          fontSize: '20px',
          fontWeight: 700,
          color: '#E2E8F0',
          marginBottom: sub || progress !== undefined ? '8px' : '0',
        }}
      >
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: '12px', color: '#5A6080', fontFamily: "'IBM Plex Mono', monospace" }}>
          {sub}
        </div>
      )}
      {progress !== undefined && (
        <div>
          <div
            style={{
              height: '4px',
              background: '#1C1E30',
              borderRadius: '2px',
              overflow: 'hidden',
              marginTop: '8px',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #2563EB, #6366F1)',
                borderRadius: '2px',
              }}
            />
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#5A6080',
              fontFamily: "'IBM Plex Mono', monospace",
              marginTop: '4px',
              textAlign: 'right',
            }}
          >
            {progress}%
          </div>
        </div>
      )}
    </div>
  )
}

// ── Tab styles ─────────────────────────────────────────────────────────────────

const tabTriggerStyle = (active: boolean): React.CSSProperties => ({
  background: 'transparent',
  border: 'none',
  borderBottom: active ? '2px solid #2563EB' : '2px solid transparent',
  padding: '10px 18px',
  color: active ? '#E2E8F0' : '#5A6080',
  fontFamily: "'Inter', sans-serif",
  fontSize: '13px',
  fontWeight: active ? 600 : 400,
  cursor: 'pointer',
  transition: 'all 0.15s ease',
  outline: 'none',
})

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CodebasePage() {
  const [activeTab, setActiveTab] = useState('architecture')

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#07080F',
        color: '#E2E8F0',
        fontFamily: "'Inter', sans-serif",
        padding: '32px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1
            style={{
              fontFamily: "'Syne', sans-serif",
              fontSize: '26px',
              fontWeight: 800,
              color: '#E2E8F0',
              margin: 0,
              marginBottom: '4px',
            }}
          >
            Project Memory
          </h1>
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '13px',
              color: '#5A6080',
            }}
          >
            payments-platform
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            style={{
              background: '#2563EB',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 16px',
              color: '#fff',
              fontFamily: "'Inter', sans-serif",
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RefreshCw size={13} />
            Re-index Now
          </button>
          <button
            style={{
              background: 'transparent',
              border: '1px solid #252840',
              borderRadius: '6px',
              padding: '8px 16px',
              color: '#94A3B8',
              fontFamily: "'Inter', sans-serif",
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Settings size={13} />
            Configure Rules
          </button>
        </div>
      </div>

      {/* Index status */}
      <div style={{ marginBottom: '24px' }}>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>
          Last indexed: 4 hours ago · Next incremental: on next merge
        </span>
      </div>

      {/* Metric Cards */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '32px', flexWrap: 'wrap' }}>
        <MetricCard
          icon={<Code2 size={14} color="#6366F1" />}
          label="Codebase Size"
          value="847,234 lines"
          sub="23 services · 4 languages"
        />
        <MetricCard
          icon={<Activity size={14} color="#10B981" />}
          label="Index Coverage"
          value="98.4%"
          progress={98.4}
        />
        <MetricCard
          icon={<BookOpen size={14} color="#F59E0B" />}
          label="Project Rules"
          value="47 rules active"
        />
      </div>

      {/* Tabs */}
      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List
          style={{
            display: 'flex',
            borderBottom: '1px solid #1C1E30',
            marginBottom: '24px',
          }}
        >
          {[
            { value: 'architecture', label: 'Architecture Map' },
            { value: 'rules', label: 'Project Rules' },
            { value: 'log', label: 'Index Activity Log' },
          ].map(({ value, label }) => (
            <Tabs.Trigger
              key={value}
              value={value}
              style={tabTriggerStyle(activeTab === value)}
            >
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="architecture">
          <ArchitectureMap />
        </Tabs.Content>

        <Tabs.Content value="rules">
          <ProjectRulesTab />
        </Tabs.Content>

        <Tabs.Content value="log">
          <div
            style={{
              background: '#0D0F1A',
              border: '1px solid #1C1E30',
              borderRadius: '8px',
              overflow: 'hidden',
            }}
          >
            <DataTable
              data={INDEX_LOG}
              columns={LOG_COLUMNS}
              showSearch={false}
              exportFilename="index-activity-log"
            />
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
