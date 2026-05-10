import React from 'react'

// ── Types ──────────────────────────────────────────────────────────────────────

type IntegrationStatus = 'connected' | 'needs-auth' | 'not-connected'

interface Integration {
  name: string
  status: IntegrationStatus
  metric?: string
}

// ── Data ───────────────────────────────────────────────────────────────────────

const REQUIREMENTS_SOURCES: Integration[] = [
  { name: 'Jira',          status: 'connected',     metric: '34 issues / day' },
  { name: 'Slack',         status: 'connected',     metric: '247 msgs / day' },
  { name: 'Notion',        status: 'connected',     metric: '12 pages' },
  { name: 'GitHub Issues', status: 'connected',     metric: '8 issues / day' },
  { name: 'Gmail',         status: 'connected',     metric: '23 threads' },
  { name: 'Gong',          status: 'not-connected' },
]

const MONITORING_OBSERVABILITY: Integration[] = [
  { name: 'CloudWatch', status: 'connected',  metric: '5 alarms watched' },
  { name: 'Datadog',    status: 'connected',  metric: '42 monitors' },
  { name: 'Sentry',     status: 'connected',  metric: '3 projects' },
  { name: 'New Relic',  status: 'connected',  metric: '12 services' },
  { name: 'PagerDuty',  status: 'needs-auth', metric: 'auth needed' },
  { name: 'Grafana',    status: 'not-connected' },
]

const SECURITY: Integration[] = [
  { name: 'Snyk',       status: 'connected',     metric: 'auto-scan PRs' },
  { name: 'SonarQube',  status: 'connected',     metric: 'gate · cov 80%' },
  { name: 'Semgrep',    status: 'connected',     metric: '2 rule packs' },
  { name: 'Veracode',   status: 'not-connected' },
  { name: 'CodeQL',     status: 'not-connected' },
]

// ── Compact Card ───────────────────────────────────────────────────────────────

function CompactCard({ integration }: { integration: Integration }) {
  const { name, status, metric } = integration
  const connected = status === 'connected'
  const needsAuth = status === 'needs-auth'

  const cardStyle: React.CSSProperties = {
    background: connected ? '#111320' : '#0D0F1A',
    border: connected
      ? '1px solid #1C1E30'
      : needsAuth
      ? '1px solid #F59E0B'
      : '1px dashed #1C1E30',
    borderRadius: 6,
    padding: '8px 10px',
  }

  const dotColor = connected ? '#22C55E' : needsAuth ? '#F59E0B' : '#2A2D40'

  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: dotColor,
            display: 'inline-block',
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: 11, fontWeight: 600, color: '#E2E8F0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name}
        </span>
      </div>
      <div
        style={{
          fontSize: '9.5px',
          color: '#5A6080',
          fontFamily: "'IBM Plex Mono', monospace",
          minHeight: 14,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {metric || 'not connected'}
      </div>
      <div style={{ marginTop: 6 }}>
        {connected ? (
          <span
            style={{
              fontSize: 9,
              color: '#3B82F6',
              fontFamily: "'IBM Plex Mono', monospace",
              cursor: 'pointer',
            }}
          >
            configure →
          </span>
        ) : needsAuth ? (
          <button
            style={{
              fontSize: 9,
              padding: '2px 8px',
              background: 'transparent',
              border: '1px solid #F59E0B',
              color: '#F59E0B',
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            fix auth
          </button>
        ) : (
          <button
            style={{
              fontSize: 9,
              padding: '2px 8px',
              background: 'transparent',
              border: '1px solid #252840',
              color: '#5A6080',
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

// ── Section ───────────────────────────────────────────────────────────────────

function Section({ title, integrations }: { title: string; integrations: Integration[] }) {
  return (
    <div>
      <div
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 10,
          letterSpacing: '0.1em',
          color: '#5A6080',
          textTransform: 'uppercase',
          marginBottom: 8,
          marginTop: 20,
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 1fr)',
          gap: 8,
        }}
      >
        {integrations.map((integration) => (
          <CompactCard key={integration.name} integration={integration} />
        ))}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function IntegrationsPage() {
  const allIntegrations = [...REQUIREMENTS_SOURCES, ...MONITORING_OBSERVABILITY, ...SECURITY]
  const connectedCount = allIntegrations.filter((i) => i.status === 'connected').length
  const needsAuthCount = allIntegrations.filter((i) => i.status === 'needs-auth').length
  const notConnectedCount = allIntegrations.filter((i) => i.status === 'not-connected').length
  const totalCount = allIntegrations.length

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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h1
            style={{
              fontFamily: "'Syne', sans-serif",
              fontSize: 26,
              fontWeight: 800,
              color: '#E2E8F0',
              margin: 0,
              marginBottom: 4,
            }}
          >
            Integrations
          </h1>
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: 11,
              color: '#5A6080',
            }}
          >
            {connectedCount} connected · {needsAuthCount} need auth · {notConnectedCount} available
          </span>
        </div>
        <button
          style={{
            background: '#3B82F6',
            border: 'none',
            borderRadius: 5,
            padding: '8px 16px',
            color: '#fff',
            fontSize: 13,
            fontFamily: "'Inter', sans-serif",
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Add Integration
        </button>
      </div>

      {/* Status Summary Pills */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#111320', border: '1px solid #1C1E30', borderRadius: 6, padding: '6px 12px' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22C55E', display: 'inline-block' }} />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: '#E2E8F0' }}>
            {connectedCount} connected
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#111320', border: '1px solid #1C1E30', borderRadius: 6, padding: '6px 12px' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#F59E0B', display: 'inline-block' }} />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: '#E2E8F0' }}>
            {needsAuthCount} needs auth
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#111320', border: '1px solid #1C1E30', borderRadius: 6, padding: '6px 12px' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#5A6080', display: 'inline-block' }} />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: '#E2E8F0' }}>
            {notConnectedCount} not connected
          </span>
        </div>
      </div>

      {/* Sections */}
      <Section title="Requirements Sources" integrations={REQUIREMENTS_SOURCES} />
      <Section title="Monitoring & Observability" integrations={MONITORING_OBSERVABILITY} />
      <Section title="Security" integrations={SECURITY} />
    </div>
  )
}
