import { useState } from 'react'
import { Bell } from 'lucide-react'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useLocation } from 'react-router'

interface TopbarProps {
  pendingApprovals?: number
  agentCount?: number
}

// Derive a human-readable label from a URL path segment
function segmentLabel(seg: string): string {
  const map: Record<string, string> = {
    projects: 'Projects',
    requirements: 'Requirements',
    build: 'Build',
    monitoring: 'Production',
    activity: 'Activity Log',
    admin: 'Admin',
    codebase: 'Codebase Index',
    integrations: 'Integrations',
    security: 'Security',
    settings: 'Settings',
    team: 'Team',
    billing: 'Billing',
    api: 'API Keys',
    costs: 'Costs',
    usage: 'Usage',
  }
  return map[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1)
}

function AgentStatusPill({ agentCount }: { agentCount: number }) {
  // Show incident banner when monitoring page has open incidents
  // For now use a simple state — wire to incident store when backend is live
  const [hasIncident] = useState(false)

  if (hasIncident) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '4px',
          background: 'rgba(239,68,68,0.10)',
          border: '1px solid #b84a3a',
          flexShrink: 0,
        }}
      >
        <span
          className="pulse-dot"
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: '#b84a3a',
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono)',
            color: '#FCA5A5',
            whiteSpace: 'nowrap',
          }}
        >
          1 incident active
        </span>
      </div>
    )
  }

  if (agentCount > 0) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '4px',
          background: 'rgba(99,102,241,0.15)',
          border: '1px solid #8050a8',
          flexShrink: 0,
        }}
      >
        <span
          className="pulse-dot"
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: '#8050a8',
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono)',
            color: '#A5B4FC',
            whiteSpace: 'nowrap',
          }}
        >
          {agentCount} agent{agentCount !== 1 ? 's' : ''} running
        </span>
      </div>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 10px',
        borderRadius: '4px',
        background: 'transparent',
        border: '1px solid var(--border-subtle)',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: 'var(--text-muted)',
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-muted)',
          whiteSpace: 'nowrap',
        }}
      >
        All idle
      </span>
    </div>
  )
}

export function Topbar({ pendingApprovals = 0, agentCount = 0 }: TopbarProps) {
  const { openCommandPalette } = useUIStore()
  const { org } = useAuthStore()
  const location = useLocation()

  // Build breadcrumb from pathname
  const segments = location.pathname.split('/').filter(Boolean)

  return (
    <header
      style={{
        height: 'var(--topbar-height)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '0 16px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-subtle)',
        position: 'sticky',
        top: 0,
        zIndex: 20,
        flexShrink: 0,
      }}
    >
      {/* ── Breadcrumb ──────────────────────────────────────── */}
      <nav
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '12px',
          fontFamily: 'var(--font-ui)',
          color: 'var(--text-muted)',
          minWidth: 0,
          overflow: 'hidden',
        }}
        aria-label="Breadcrumb"
      >
        <span
          style={{
            color: 'var(--text-secondary)',
            fontWeight: 500,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {org?.name ?? 'ALDLC'}
        </span>

        {segments.length === 0 ? (
          <>
            <span style={{ color: 'var(--border-default)' }}>/</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Dashboard</span>
          </>
        ) : (
          segments.map((seg, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
              <span style={{ color: 'var(--border-default)', flexShrink: 0 }}>/</span>
              <span
                style={{
                  color: i === segments.length - 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: i === segments.length - 1 ? 600 : 400,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {segmentLabel(seg)}
              </span>
            </span>
          ))
        )}
      </nav>

      {/* ── Spacer ──────────────────────────────────────────── */}
      <div style={{ flex: 1 }} />

      {/* ── ⌘K Search Button ────────────────────────────────── */}
      <button
        onClick={openCommandPalette}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '4px',
          cursor: 'pointer',
          transition: 'border-color 0.1s, background 0.1s',
          flexShrink: 0,
          maxWidth: '220px',
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.borderColor = 'var(--border-default)'
          el.style.background = 'var(--bg-hover)'
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.borderColor = 'var(--border-subtle)'
          el.style.background = 'var(--bg-elevated)'
        }}
        title="Open command palette (⌘K)"
      >
        <span
          style={{
            fontSize: '12px',
            fontFamily: 'var(--font-ui)',
            color: 'var(--text-muted)',
            whiteSpace: 'nowrap',
          }}
        >
          Search or jump to...
        </span>
        <kbd
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            padding: '1px 5px',
            fontSize: '10px',
            fontFamily: 'var(--font-ui)',
            color: 'var(--text-muted)',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '3px',
          }}
        >
          ⌘K
        </kbd>
      </button>

      {/* ── Notification Bell ───────────────────────────────── */}
      <button
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '32px',
          height: '32px',
          borderRadius: '4px',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          color: 'var(--text-muted)',
          transition: 'background 0.1s, color 0.1s',
          flexShrink: 0,
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.background = 'var(--bg-elevated)'
          el.style.color = 'var(--text-secondary)'
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.background = 'transparent'
          el.style.color = 'var(--text-muted)'
        }}
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell size={15} />
        {pendingApprovals > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              minWidth: '14px',
              height: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '7px',
              background: 'var(--brand-primary)',
              color: '#fff',
              fontSize: '8px',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              padding: '0 3px',
              lineHeight: 1,
            }}
          >
            {pendingApprovals > 9 ? '9+' : pendingApprovals}
          </span>
        )}
      </button>

      {/* ── Agent Status Pill ────────────────────────────────── */}
      <AgentStatusPill agentCount={agentCount} />
    </header>
  )
}
