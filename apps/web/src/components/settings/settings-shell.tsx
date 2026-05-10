import { type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Users, Coins, Key, Settings2 } from 'lucide-react'

const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const B1      = 'var(--border-subtle)'
const T1      = 'var(--text-primary)'
const T2      = 'var(--text-secondary)'
const T3      = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const SANS    = 'var(--font-ui)'
const HAND    = 'var(--font-display)'

const NAV = [
  { path: '/settings/team',        label: 'Team',        Icon: Users,    desc: 'Members & roles' },
  { path: '/settings/billing',     label: 'Credits',     Icon: Coins,    desc: 'Usage & top-up' },
  { path: '/settings/api',         label: 'API Keys',    Icon: Key,      desc: 'Keys & scopes' },
  { path: '/settings/preferences', label: 'Preferences', Icon: Settings2, desc: 'Extensions & MCP' },
]

interface Props {
  children: ReactNode
  title: string
  subtitle?: string
}

export function SettingsShell({ children, title, subtitle }: Props) {
  const { pathname } = useLocation()

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - var(--topbar-height))', background: BG, fontFamily: SANS }}>
      {/* Sidebar */}
      <nav style={{
        width: 220, flexShrink: 0,
        background: SURFACE,
        borderRight: `1px solid ${B1}`,
        display: 'flex', flexDirection: 'column',
        padding: '20px 0',
        overflowY: 'auto',
      }}>
        <div style={{ padding: '0 16px 16px', borderBottom: `1px solid ${B1}`, marginBottom: 8 }}>
          <div style={{ fontFamily: HAND, fontSize: 11, fontWeight: 700, color: T3, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Settings
          </div>
        </div>

        {NAV.map(({ path, label, Icon, desc }) => {
          const active = pathname === path || (path !== '/settings' && pathname.startsWith(path))
          return (
            <Link
              key={path}
              to={path}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 16px',
                textDecoration: 'none',
                background: active ? `${BLUE}18` : 'transparent',
                borderLeft: active ? `2px solid ${BLUE}` : '2px solid transparent',
                color: active ? BLUE : T2,
                transition: 'background 0.12s, color 0.12s',
              }}
            >
              <Icon size={14} strokeWidth={active ? 2.2 : 1.8} />
              <div>
                <div style={{ fontSize: 13, fontWeight: active ? 600 : 400, lineHeight: 1.3 }}>{label}</div>
                <div style={{ fontSize: 11, color: T3, lineHeight: 1.2 }}>{desc}</div>
              </div>
            </Link>
          )
        })}
      </nav>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
        <div style={{ maxWidth: 900, padding: '32px 40px' }}>
          <div style={{ marginBottom: 28 }}>
            <h1 style={{ fontFamily: HAND, fontSize: 22, fontWeight: 700, color: T1, margin: 0 }}>{title}</h1>
            {subtitle && <p style={{ fontSize: 13, color: T3, marginTop: 4 }}>{subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
