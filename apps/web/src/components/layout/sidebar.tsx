import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Tooltip from '@radix-ui/react-tooltip'
import {
  LayoutDashboard,
  Clock,
  FileSearch,
  GitBranch,
  Activity,
  Database,
  Plug,
  Shield,
  Settings2,
  Workflow,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Building2,
} from 'lucide-react'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'

const NAV_STRUCTURE = [
  {
    section: 'OVERVIEW',
    items: [
      {
        label: 'Dashboard',
        path: '/',
        icon: <LayoutDashboard size={14} />,
      },
      {
        label: 'Activity Log',
        path: '/activity',
        icon: <Clock size={14} />,
      },
    ],
  },
  {
    section: 'LOOPS',
    items: [
      {
        label: 'Requirements',
        path: '/requirements',
        icon: <FileSearch size={14} />,
        loopTag: 'L1',
        loopDotColor: '#c08a2c',
      },
      {
        label: 'Build',
        path: '/build',
        icon: <GitBranch size={14} />,
        loopTag: 'L2',
        loopDotColor: '#3f6db0',
      },
      {
        label: 'Production',
        path: '/monitoring',
        icon: <Activity size={14} />,
        loopTag: 'L3',
        loopDotColor: 'var(--agent-monitor)',
      },
    ],
  },
  {
    section: 'PROJECT',
    items: [
      {
        label: 'Codebase Index',
        path: '/codebase',
        icon: <Database size={14} />,
      },
      {
        label: 'Agent Flows',
        path: '/flows',
        icon: <Workflow size={14} />,
      },
      {
        label: 'Integrations',
        path: '/integrations',
        icon: <Plug size={14} />,
      },
      {
        label: 'Security',
        path: '/security',
        icon: <Shield size={14} />,
      },
    ],
  },
  {
    section: 'SETTINGS',
    items: [
      {
        label: 'Settings',
        path: '/settings/team',
        icon: <Settings2 size={14} />,
      },
    ],
  },
] as const

// Mock project list for selector dropdown
const MOCK_PROJECTS = [
  { id: 'proj_01', name: 'Platform API', repo: 'acme/platform-api' },
  { id: 'proj_02', name: 'Frontend App', repo: 'acme/frontend' },
  { id: 'proj_03', name: 'Data Pipeline', repo: 'acme/data-pipeline' },
]

interface SidebarProps {
  pendingApprovals?: number
}

export function Sidebar({ pendingApprovals = 0 }: SidebarProps) {
  const { sidebarCollapsed, toggleSidebar } = useUIStore()
  const { user, org } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const [activeProject, setActiveProject] = useState(MOCK_PROJECTS[0])

  // No loops pulsing by default until real agent status is connected
  const activeLoops: string[] = []

  function isActive(path: string): boolean {
    if (path === '/') return location.pathname === '/'
    // Treat all /settings/* as active for the single Settings item
    if (path === '/settings/team' && location.pathname.startsWith('/settings')) return true
    return location.pathname.startsWith(path)
  }

  const width = sidebarCollapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)'

  function renderNavItem(item: {
    label: string
    path: string
    icon: React.ReactNode
    loopTag?: string
    loopDotColor?: string
  }) {
    const active = isActive(item.path)

    if (sidebarCollapsed) {
      return (
        <Tooltip.Root key={item.path}>
          <Tooltip.Trigger asChild>
            <NavLink
              to={item.path}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '32px',
                margin: '1px auto',
                borderRadius: '4px',
                position: 'relative',
                textDecoration: 'none',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                background: active ? 'var(--bg-hover)' : 'transparent',
                transition: 'background 0.1s, color 0.1s',
                flexShrink: 0,
              }}
              onMouseEnter={(e) => {
                if (!active) {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'var(--bg-hover)'
                  el.style.color = 'var(--text-secondary)'
                }
              }}
              onMouseLeave={(e) => {
                if (!active) {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'transparent'
                  el.style.color = 'var(--text-muted)'
                }
              }}
            >
              {active && (
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '2px',
                    height: '18px',
                    background: 'var(--brand-primary)',
                    borderRadius: '0 2px 2px 0',
                  }}
                />
              )}
              <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                {item.icon}
              </span>
              {item.loopDotColor && (
                <span
                  className={item.loopTag && activeLoops.includes(item.loopTag) ? 'pulse-dot' : ''}
                  style={{
                    position: 'absolute',
                    top: '4px',
                    right: '4px',
                    width: '5px',
                    height: '5px',
                    borderRadius: '50%',
                    background: item.loopDotColor,
                  }}
                />
              )}
            </NavLink>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              side="right"
              sideOffset={10}
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-default)',
                borderRadius: '4px',
                padding: '5px 10px',
                fontSize: '12px',
                fontFamily: 'var(--font-ui)',
                color: 'var(--text-primary)',
                boxShadow: 'var(--shadow-modal)',
                zIndex: 200,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {item.label}
              {item.loopTag && (
                <span
                  style={{
                    fontSize: '9px',
                    fontFamily: 'var(--font-mono)',
                    color: '#60A5FA',
                    background: 'var(--brand-dark)',
                    border: '1px solid var(--brand-primary)',
                    borderRadius: '3px',
                    padding: '1px 5px',
                  }}
                >
                  {item.loopTag}
                </span>
              )}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      )
    }

    return (
      <NavLink
        key={item.path}
        to={item.path}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: active ? '6px 12px 6px 10px' : '6px 12px',
          margin: '1px 8px',
          borderRadius: '4px',
          position: 'relative',
          textDecoration: 'none',
          fontSize: '13px',
          fontFamily: 'var(--font-ui)',
          fontWeight: active ? 500 : 400,
          color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
          background: active ? 'var(--bg-hover)' : 'transparent',
          borderLeft: active ? '2px solid var(--brand-primary)' : '2px solid transparent',
          transition: 'background 0.1s, color 0.1s',
          overflow: 'hidden',
          cursor: 'pointer',
        }}
        onMouseEnter={(e) => {
          if (!active) {
            const el = e.currentTarget as HTMLElement
            el.style.background = 'var(--bg-hover)'
            el.style.color = 'var(--text-primary)'
          }
        }}
        onMouseLeave={(e) => {
          if (!active) {
            const el = e.currentTarget as HTMLElement
            el.style.background = 'transparent'
            el.style.color = 'var(--text-secondary)'
          }
        }}
      >
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', color: active ? 'var(--brand-primary)' : 'inherit' }}>
          {item.icon}
        </span>

        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {item.label}
        </span>

        {/* Loop badge */}
        {item.loopTag && (
          <span
            style={{
              flexShrink: 0,
              fontFamily: 'var(--font-mono)',
              fontSize: '9px',
              padding: '1px 5px',
              borderRadius: '3px',
              background: 'var(--brand-dark)',
              color: '#60A5FA',
              border: '1px solid var(--brand-primary)',
              lineHeight: 1.4,
            }}
          >
            {item.loopTag}
          </span>
        )}

        {/* Agent running dot */}
        {item.loopDotColor && (
          <span
            className={item.loopTag && activeLoops.includes(item.loopTag) ? 'pulse-dot' : ''}
            style={{
              flexShrink: 0,
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: item.loopDotColor,
            }}
          />
        )}

        {/* Pending approvals badge on Requirements */}
        {item.path === '/requirements' && pendingApprovals > 0 && (
          <span
            style={{
              flexShrink: 0,
              minWidth: '16px',
              height: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '8px',
              background: 'var(--brand-primary)',
              color: '#fff',
              fontSize: '9px',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              padding: '0 4px',
            }}
          >
            {pendingApprovals > 99 ? '99+' : pendingApprovals}
          </span>
        )}
      </NavLink>
    )
  }

  const userInitials = user?.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : '??'

  return (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border-subtle)',
        width,
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0,
        zIndex: 30,
        transition: 'width 0.18s ease',
        overflow: 'hidden',
      }}
    >
      {/* ── Brand Header ────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: sidebarCollapsed ? 0 : '8px',
          height: '56px',
          padding: sidebarCollapsed ? '0' : '0 14px',
          justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        {/* Logo mark */}
        <div
          style={{
            flexShrink: 0,
            width: '28px',
            height: '28px',
            background: 'var(--brand-primary)',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
            <path d="M7.5 2L14 13H1L7.5 2Z" fill="none" stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </div>

        {!sidebarCollapsed && (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '14px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-display)',
                  color: 'var(--text-primary)',
                  letterSpacing: '-0.02em',
                  lineHeight: 1,
                }}
              >
                ALDLC
              </div>
              <div
                style={{
                  fontSize: '10px',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--text-muted)',
                  lineHeight: 1,
                  marginTop: '2px',
                }}
              >
                Enterprise
              </div>
            </div>
            {/* Version badge */}
            <span
              style={{
                flexShrink: 0,
                fontSize: '9px',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '3px',
                padding: '2px 5px',
                letterSpacing: '0.02em',
              }}
            >
              v1.0
            </span>
          </>
        )}
      </div>

      {/* ── Project Selector ─────────────────────────────────── */}
      {!sidebarCollapsed && (
        <div
          style={{
            padding: '10px 12px',
            borderBottom: '1px solid var(--border-subtle)',
            flexShrink: 0,
          }}
        >
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  width: '100%',
                  padding: '6px 8px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  transition: 'border-color 0.1s, background 0.1s',
                  textAlign: 'left',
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
              >
                <span
                  style={{
                    flexShrink: 0,
                    width: '18px',
                    height: '18px',
                    borderRadius: '3px',
                    background: 'var(--brand-dark)',
                    border: '1px solid var(--brand-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '8px',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    color: '#60A5FA',
                  }}
                >
                  {activeProject.name.slice(0, 1)}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 500,
                      fontFamily: 'var(--font-ui)',
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      lineHeight: 1.2,
                    }}
                  >
                    {activeProject.name}
                  </div>
                  <div
                    style={{
                      fontSize: '10px',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      lineHeight: 1.2,
                      marginTop: '1px',
                    }}
                  >
                    {activeProject.repo}
                  </div>
                </div>
                <ChevronDown size={12} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                sideOffset={4}
                align="start"
                style={{
                  minWidth: '210px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '6px',
                  boxShadow: 'var(--shadow-modal)',
                  padding: '4px 0',
                  zIndex: 100,
                }}
              >
                <div
                  style={{
                    padding: '6px 10px 4px',
                    fontSize: '10px',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-muted)',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                  }}
                >
                  Projects
                </div>
                {MOCK_PROJECTS.map((proj) => (
                  <DropdownMenu.Item
                    key={proj.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '7px 10px',
                      cursor: 'pointer',
                      outline: 'none',
                      background: proj.id === activeProject.id ? 'var(--bg-hover)' : 'transparent',
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
                    onMouseLeave={(e) => {
                      const el = e.currentTarget as HTMLElement
                      el.style.background = proj.id === activeProject.id ? 'var(--bg-hover)' : 'transparent'
                    }}
                    onSelect={() => setActiveProject(proj)}
                  >
                    <span
                      style={{
                        flexShrink: 0,
                        width: '18px',
                        height: '18px',
                        borderRadius: '3px',
                        background: proj.id === activeProject.id ? 'var(--brand-dark)' : 'var(--bg-hover)',
                        border: `1px solid ${proj.id === activeProject.id ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '8px',
                        fontWeight: 700,
                        fontFamily: 'var(--font-mono)',
                        color: proj.id === activeProject.id ? '#60A5FA' : 'var(--text-muted)',
                      }}
                    >
                      {proj.name.slice(0, 1)}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', fontFamily: 'var(--font-ui)' }}>
                        {proj.name}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '1px' }}>
                        {proj.repo}
                      </div>
                    </div>
                  </DropdownMenu.Item>
                ))}
                <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '3px 0' }} />
                <DropdownMenu.Item
                  style={{
                    padding: '7px 10px',
                    fontSize: '12px',
                    fontFamily: 'var(--font-ui)',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.background = 'var(--bg-hover)'
                    el.style.color = 'var(--text-secondary)'
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget as HTMLElement
                    el.style.background = 'transparent'
                    el.style.color = 'var(--text-muted)'
                  }}
                  onSelect={() => navigate('/projects/new')}
                >
                  + New Project
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Workspace / Org label */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '8px',
              padding: '0 2px',
            }}
          >
            <Building2 size={10} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <span
              style={{
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {org?.name ?? 'Workspace'}
            </span>
          </div>
        </div>
      )}

      {/* ── Navigation ───────────────────────────────────────── */}
      <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '8px 0' }}>
        <Tooltip.Provider delayDuration={80}>
          {NAV_STRUCTURE.map((group, groupIdx) => (
            <div key={group.section}>
              {/* Separator before each group (except first) */}
              {groupIdx > 0 && (
                <div
                  style={{
                    height: '1px',
                    background: 'var(--border-subtle)',
                    margin: '6px 0',
                  }}
                />
              )}

              {/* Section label */}
              {!sidebarCollapsed && (
                <div
                  style={{
                    fontSize: '10px',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                    padding: '8px 16px 4px',
                    userSelect: 'none',
                  }}
                >
                  {group.section}
                </div>
              )}

              {group.items.map((item) => renderNavItem(item))}
            </div>
          ))}
        </Tooltip.Provider>
      </nav>

      {/* ── Bottom: User + Controls ──────────────────────────── */}
      <div
        style={{
          borderTop: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        {/* Collapse toggle */}
        <button
          onClick={toggleSidebar}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            width: '100%',
            padding: sidebarCollapsed ? '8px 0' : '8px 14px',
            justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid var(--border-subtle)',
            cursor: 'pointer',
            color: 'var(--text-muted)',
            fontSize: '11px',
            fontFamily: 'var(--font-ui)',
            transition: 'color 0.1s',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)' }}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <ChevronRight size={13} style={{ flexShrink: 0 }} />
          ) : (
            <>
              <ChevronLeft size={13} style={{ flexShrink: 0 }} />
              <span>Collapse</span>
            </>
          )}
        </button>

        {/* User row */}
        {!sidebarCollapsed ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
            }}
          >
            {/* Avatar */}
            <div
              style={{
                flexShrink: 0,
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: 'var(--brand-dark)',
                border: '1px solid rgba(37,99,235,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                fontWeight: 600,
                color: '#60A5FA',
              }}
            >
              {userInitials}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-ui)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  lineHeight: 1.2,
                }}
              >
                {user?.name ?? 'User'}
              </div>
              <div
                style={{
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                  lineHeight: 1.2,
                  marginTop: '1px',
                  textTransform: 'capitalize',
                }}
              >
                {user?.role ?? 'member'}
              </div>
            </div>

            {/* ⌘K hint */}
            <kbd
              style={{
                flexShrink: 0,
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '3px',
                padding: '2px 5px',
              }}
            >
              ⌘K
            </kbd>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '10px 0',
            }}
          >
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: 'var(--brand-dark)',
                border: '1px solid rgba(37,99,235,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                fontWeight: 600,
                color: '#60A5FA',
              }}
            >
              {userInitials}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
