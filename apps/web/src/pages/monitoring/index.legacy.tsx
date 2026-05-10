import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitPullRequest,
  Loader2,
  Radio,
  Search,
  Shield,
  X,
  Zap,
} from 'lucide-react'
import { DataTable } from '@/components/shared/DataTable'
import { StatusBadge } from '@/components/shared/StatusBadge'
import type { ColumnDef } from '@tanstack/react-table'

// ── Types ──────────────────────────────────────────────────────────────────────

type Severity = 'P0' | 'P1' | 'P2' | 'P3'
type IncidentStatus = 'RESOLVED' | 'OPEN' | 'INVESTIGATING'

interface Incident {
  id: string
  severity: Severity
  service: string
  description: string
  status: IncidentStatus
  agentAction: string
  agentActionType: 'auto-fixed' | 'escalated' | 'investigating' | 'review-ready'
  prNumber?: number
  resolvedAt: string
  duration: string
}

// ── Mock Data ─────────────────────────────────────────────────────────────────

const INCIDENTS: Incident[] = [
  {
    id: 'INC-47',
    severity: 'P2',
    service: 'payments-api',
    description: 'API error rate spike 40%',
    status: 'RESOLVED',
    agentAction: 'Auto-fixed (PR #241)',
    agentActionType: 'auto-fixed',
    prNumber: 241,
    resolvedAt: '2h ago',
    duration: '4m',
  },
  {
    id: 'INC-46',
    severity: 'P3',
    service: 'auth-service',
    description: 'JWT validation timeout',
    status: 'RESOLVED',
    agentAction: 'Auto-fixed (PR #238)',
    agentActionType: 'auto-fixed',
    prNumber: 238,
    resolvedAt: '1d ago',
    duration: '7m',
  },
  {
    id: 'INC-45',
    severity: 'P1',
    service: 'orders-db',
    description: 'Connection pool exhausted',
    status: 'RESOLVED',
    agentAction: 'Escalated (manual fix)',
    agentActionType: 'escalated',
    resolvedAt: '2d ago',
    duration: '22m',
  },
  {
    id: 'INC-44',
    severity: 'P2',
    service: 'email-service',
    description: 'SMTP timeout spike',
    status: 'RESOLVED',
    agentAction: 'Auto-fixed (PR #235)',
    agentActionType: 'auto-fixed',
    prNumber: 235,
    resolvedAt: '3d ago',
    duration: '12m',
  },
  {
    id: 'INC-48',
    severity: 'P1',
    service: 'payments-api',
    description: 'NPE in PaymentService.java:147',
    status: 'OPEN',
    agentAction: 'Investigating...',
    agentActionType: 'investigating',
    resolvedAt: 'Now',
    duration: '—',
  },
  {
    id: 'INC-49',
    severity: 'P3',
    service: 'notification',
    description: 'SendGrid rate limit exceeded',
    status: 'OPEN',
    agentAction: 'Fix ready for review',
    agentActionType: 'review-ready',
    resolvedAt: 'Now',
    duration: '—',
  },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

const SEVERITY_COLORS: Record<Severity, { bg: string; color: string; border: string }> = {
  P0: { bg: '#1C0505', color: '#EF4444', border: '#7F1D1D' },
  P1: { bg: '#1C0A05', color: '#F97316', border: '#7C2D12' },
  P2: { bg: '#1C1105', color: '#F59E0B', border: '#78350F' },
  P3: { bg: '#0D0F1F', color: '#6366F1', border: '#312E81' },
}

function SeverityBadge({ severity }: { severity: Severity }) {
  const cfg = SEVERITY_COLORS[severity]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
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
      {severity}
    </span>
  )
}

function AgentActionCell({ incident }: { incident: Incident }) {
  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: '12px',
  }

  if (incident.agentActionType === 'auto-fixed') {
    return (
      <a
        href={`#pr-${incident.prNumber}`}
        onClick={(e) => e.stopPropagation()}
        style={{ ...baseStyle, color: '#3B82F6', textDecoration: 'none' }}
      >
        <GitPullRequest size={12} />
        {incident.agentAction}
      </a>
    )
  }
  if (incident.agentActionType === 'escalated') {
    return (
      <span style={{ ...baseStyle, color: '#F59E0B' }}>
        <AlertTriangle size={12} />
        {incident.agentAction}
      </span>
    )
  }
  if (incident.agentActionType === 'investigating') {
    return (
      <span style={{ ...baseStyle, color: '#6366F1' }}>
        <Loader2 size={12} className="spin-icon" />
        {incident.agentAction}
      </span>
    )
  }
  return (
    <span style={{ ...baseStyle, color: '#10B981' }}>
      <CheckCircle2 size={12} />
      {incident.agentAction}
    </span>
  )
}

function StatusCell({ status }: { status: IncidentStatus }) {
  if (status === 'RESOLVED') return <StatusBadge status="passed" label="Resolved" />
  if (status === 'OPEN') return <StatusBadge status="incident" label="Open" />
  return <StatusBadge status="running" label="Investigating" />
}

// ── Timeline ──────────────────────────────────────────────────────────────────

const INVESTIGATION_TIMELINE = [
  { time: '14:23:01', icon: 'search', text: 'CloudWatch alarm fired — error rate 40% on /v1/payments' },
  { time: '14:23:04', icon: 'agent', text: 'Monitor Agent woke up — pulling last 100 error traces from Datadog' },
  { time: '14:23:19', icon: 'code', text: 'Identified root cause: null pointer in PaymentService.java:147' },
  { time: '14:23:31', icon: 'security', text: 'Snyk scan initiated on proposed fix — no CVEs found' },
  { time: '14:23:45', icon: 'pr', text: 'PR #248 created with fix — awaiting approval' },
]

const TIMELINE_ICON_MAP: Record<string, { el: React.ReactNode; color: string }> = {
  search: { el: <Search size={11} />, color: '#6366F1' },
  agent: { el: <Zap size={11} />, color: '#3B82F6' },
  code: { el: <Clock size={11} />, color: '#10B981' },
  security: { el: <Shield size={11} />, color: '#A855F7' },
  pr: { el: <ExternalLink size={11} />, color: '#F59E0B' },
}

// ── Section helper ────────────────────────────────────────────────────────────

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '22px' }}>
      <div
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '10px',
          letterSpacing: '0.14em',
          color: '#5A6080',
          textTransform: 'uppercase',
          marginBottom: '10px',
        }}
      >
        {title}
      </div>
      {children}
    </div>
  )
}

// ── Incident Drawer ───────────────────────────────────────────────────────────

function IncidentDrawer({
  incident,
  onClose,
}: {
  incident: Incident | null
  onClose: () => void
}) {
  return (
    <AnimatePresence>
      {incident && (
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
            width: '600px',
            background: '#0D0F1A',
            borderLeft: '1px solid #252840',
            boxShadow: '-20px 0 60px rgba(0,0,0,0.6)',
            zIndex: 50,
            overflowY: 'auto',
            padding: '24px',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <SeverityBadge severity={incident.severity} />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>
                  {incident.id}
                </span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#5A6080' }}>
                  · Opened {incident.resolvedAt === 'Now' ? 'just now' : incident.resolvedAt}
                </span>
              </div>
              <h2
                style={{
                  fontFamily: "'Syne', sans-serif",
                  fontSize: '17px',
                  fontWeight: 700,
                  color: '#E2E8F0',
                  margin: 0,
                  lineHeight: 1.4,
                }}
              >
                {incident.service} — {incident.description}
              </h2>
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
                marginLeft: '12px',
                flexShrink: 0,
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Alert Summary */}
          <DrawerSection title="Alert Summary">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              {[
                { label: 'Source', value: 'CloudWatch' },
                { label: 'Alarm Name', value: 'PaymentsAPI-ErrorRate' },
                { label: 'Threshold', value: '> 5% error rate' },
                { label: 'Current Value', value: '40.3%' },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  style={{
                    background: '#111320',
                    border: '1px solid #1C1E30',
                    borderRadius: '4px',
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ fontSize: '11px', color: '#5A6080', marginBottom: '3px', fontFamily: "'IBM Plex Mono', monospace" }}>
                    {label}
                  </div>
                  <div style={{ fontSize: '13px', color: '#E2E8F0', fontFamily: "'IBM Plex Mono', monospace" }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>
          </DrawerSection>

          {/* Investigation Timeline */}
          <DrawerSection title="Agent Investigation Timeline">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {INVESTIGATION_TIMELINE.map((item, i) => {
                const icfg = TIMELINE_ICON_MAP[item.icon]
                return (
                  <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <span
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: '#111320',
                        border: '1px solid #252840',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: icfg.color,
                        flexShrink: 0,
                        marginTop: '1px',
                      }}
                    >
                      {icfg.el}
                    </span>
                    <div style={{ flex: 1 }}>
                      <span
                        style={{
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: '10px',
                          color: '#5A6080',
                          display: 'block',
                          marginBottom: '1px',
                        }}
                      >
                        {item.time}
                      </span>
                      <span style={{ fontSize: '13px', color: '#94A3B8', lineHeight: 1.5 }}>
                        {item.text}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </DrawerSection>

          {/* Root Cause */}
          <DrawerSection title="Root Cause">
            <div
              style={{
                background: '#1C1105',
                borderLeft: '4px solid #F59E0B',
                borderRadius: '0 4px 4px 0',
                padding: '12px 16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#F59E0B', fontWeight: 600 }}>
                  Root Cause Identified
                </span>
                <span
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: '10px',
                    color: '#F59E0B',
                    background: '#291A00',
                    border: '1px solid #78350F',
                    borderRadius: '3px',
                    padding: '2px 7px',
                  }}
                >
                  94% confidence
                </span>
              </div>
              <p style={{ fontSize: '13px', color: '#E2E8F0', margin: 0, lineHeight: 1.65 }}>
                Null pointer exception in{' '}
                <code style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#F59E0B', fontSize: '12px' }}>
                  PaymentService.java:147
                </code>{' '}
                — optional customer discount field not guarded before use. Triggered by 3 new
                enterprise accounts enrolled without discount entries in the database.
              </p>
            </div>
          </DrawerSection>

          {/* Proposed Fix */}
          <DrawerSection title="Proposed Fix">
            <div
              style={{
                background: '#07080F',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '12px',
                padding: '12px',
                borderRadius: '4px',
                border: '1px solid #1C1E30',
                color: '#E2E8F0',
                overflowX: 'auto',
                lineHeight: 1.7,
              }}
            >
              <pre style={{ margin: 0 }}>{`// PaymentService.java:147\n- BigDecimal discount = customer.getDiscount().getAmount();\n+ BigDecimal discount = Optional.ofNullable(customer.getDiscount())\n+   .map(Discount::getAmount)\n+   .orElse(BigDecimal.ZERO);`}</pre>
            </div>
          </DrawerSection>

          {/* Security Scans */}
          <DrawerSection title="Security Scans">
            <div style={{ display: 'flex', gap: '10px' }}>
              {['Snyk', 'SonarQube'].map((name) => (
                <div
                  key={name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: '#052E16',
                    border: '1px solid #166534',
                    borderRadius: '4px',
                    padding: '6px 14px',
                  }}
                >
                  <CheckCircle2 size={12} color="#22C55E" />
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#22C55E' }}>
                    {name} ✓
                  </span>
                </div>
              ))}
            </div>
          </DrawerSection>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              style={{
                background: '#2563EB',
                border: 'none',
                borderRadius: '6px',
                padding: '9px 20px',
                color: '#fff',
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Deploy Fix
            </button>
            <button
              style={{
                background: 'transparent',
                border: '1px solid #252840',
                borderRadius: '6px',
                padding: '9px 20px',
                color: '#E2E8F0',
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Review PR #248
            </button>
            <button
              style={{
                background: 'transparent',
                border: '1px solid #7F1D1D',
                borderRadius: '6px',
                padding: '9px 20px',
                color: '#EF4444',
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Page On-Call
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: '1px solid #1C1E30',
                borderRadius: '6px',
                padding: '9px 20px',
                color: '#5A6080',
                fontFamily: "'Inter', sans-serif",
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Dismiss
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── Source Pill ───────────────────────────────────────────────────────────────

function SourcePill({ label, status }: { label: string; status: 'connected' | 'needs-auth' }) {
  return (
    <span
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderRadius: '4px',
        padding: '3px 10px',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: '11px',
        color: '#94A3B8',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
      }}
    >
      {status === 'connected' ? (
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: '#22C55E',
            display: 'inline-block',
          }}
        />
      ) : (
        <AlertTriangle size={11} color="#F59E0B" />
      )}
      {label}
    </span>
  )
}

// ── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  dotColor,
}: {
  label: string
  value: string
  dotColor?: string
}) {
  return (
    <div
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderRadius: '8px',
        padding: '16px 20px',
        flex: 1,
        minWidth: '180px',
      }}
    >
      <div
        style={{
          fontSize: '11px',
          color: '#5A6080',
          marginBottom: '8px',
          fontFamily: "'IBM Plex Mono', monospace",
          letterSpacing: '0.06em',
        }}
      >
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {dotColor && (
          <span
            style={{
              width: '9px',
              height: '9px',
              borderRadius: '50%',
              background: dotColor,
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
        )}
        <span
          style={{
            fontSize: '15px',
            fontWeight: 600,
            color: '#E2E8F0',
            fontFamily: "'Inter', sans-serif",
          }}
        >
          {value}
        </span>
      </div>
    </div>
  )
}

// ── Table Columns ─────────────────────────────────────────────────────────────

const COLUMNS: ColumnDef<Incident>[] = [
  {
    id: 'severity',
    header: 'Severity',
    cell: ({ row }) => <SeverityBadge severity={row.original.severity} />,
  },
  {
    id: 'service',
    accessorKey: 'service',
    header: 'Service',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.service}
      </span>
    ),
  },
  {
    id: 'description',
    accessorKey: 'description',
    header: 'Description',
    cell: ({ row }) => (
      <span style={{ fontSize: '13px', color: '#E2E8F0' }}>{row.original.description}</span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusCell status={row.original.status} />,
  },
  {
    id: 'agentAction',
    header: 'Agent Action',
    cell: ({ row }) => <AgentActionCell incident={row.original} />,
  },
  {
    id: 'resolvedAt',
    header: 'Resolved',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>
        {row.original.resolvedAt}
      </span>
    ),
  },
  {
    id: 'duration',
    header: 'Duration',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#5A6080' }}>
        {row.original.duration}
      </span>
    ),
  },
]

// ── Page ──────────────────────────────────────────────────────────────────────

export default function MonitoringPage() {
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null)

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
      <style>{`
        .spin-icon { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>

      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
          <h1
            style={{
              fontFamily: "'Syne', sans-serif",
              fontSize: '26px',
              fontWeight: 800,
              color: '#E2E8F0',
              margin: 0,
            }}
          >
            Production Monitoring
          </h1>
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '13px',
              color: '#5A6080',
            }}
          >
            — Loop 3
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: '#5A6080', marginRight: '2px' }}>Connected:</span>
          {(['CloudWatch', 'Datadog', 'Sentry', 'New Relic'] as const).map((name) => (
            <SourcePill key={name} label={name} status="connected" />
          ))}
          <SourcePill label="PagerDuty auth needed" status="needs-auth" />
        </div>
      </div>

      {/* Status Overview */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '32px', flexWrap: 'wrap' }}>
        <StatCard label="System Health" value="All Operational" dotColor="#22C55E" />
        <StatCard label="Open Incidents" value="0" />
        <StatCard label="AI Investigations" value="3 today" />
        <StatCard label="Auto-Resolved" value="2 this week" />
      </div>

      {/* Incidents Table */}
      <div
        style={{
          background: '#0D0F1A',
          border: '1px solid #1C1E30',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #1C1E30',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Radio size={14} color="#6366F1" />
          <span
            style={{
              fontFamily: "'Syne', sans-serif",
              fontSize: '15px',
              fontWeight: 700,
              color: '#E2E8F0',
            }}
          >
            Incidents
          </span>
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '12px',
              color: '#5A6080',
            }}
          >
            — Last 7 Days
          </span>
        </div>
        <DataTable
          data={INCIDENTS}
          columns={COLUMNS}
          onRowClick={(row) => setSelectedIncident(row)}
          showSearch={false}
        />
      </div>

      {/* Backdrop */}
      <AnimatePresence>
        {selectedIncident && (
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedIncident(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              zIndex: 49,
            }}
          />
        )}
      </AnimatePresence>

      <IncidentDrawer incident={selectedIncident} onClose={() => setSelectedIncident(null)} />
    </div>
  )
}
