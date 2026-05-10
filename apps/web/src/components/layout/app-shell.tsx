import { useEffect, type ReactNode } from 'react'
import { Sidebar } from './sidebar'
import { Topbar } from './topbar'
import { CommandPalette } from './command-palette'
import { useUIStore } from '@/stores/ui'
import { keyboard } from '@/lib/keyboard'

interface AppShellProps {
  children: ReactNode
  pendingApprovals?: number
  agentCount?: number
}

export function AppShell({ children, pendingApprovals = 0, agentCount = 0 }: AppShellProps) {
  const { toggleCommandPalette } = useUIStore()

  useEffect(() => {
    keyboard.mount()

    const unregisterCmdK = keyboard.register({
      key: 'k',
      modifiers: ['meta'],
      description: 'Open command palette',
      group: 'Global',
      handler: () => toggleCommandPalette(),
    })

    const unregisterCtrlK = keyboard.register({
      key: 'k',
      modifiers: ['ctrl'],
      description: 'Open command palette',
      group: 'Global',
      handler: () => toggleCommandPalette(),
    })

    return () => {
      unregisterCmdK()
      unregisterCtrlK()
      keyboard.unmount()
    }
  }, [toggleCommandPalette])

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        overflow: 'hidden',
        background: 'var(--bg-primary)',
        fontFamily: 'var(--font-ui)',
      }}
    >
      {/* Sidebar */}
      <Sidebar pendingApprovals={pendingApprovals} />

      {/* Main content column */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          background: 'var(--bg-primary)',
        }}
      >
        {/* Topbar */}
        <Topbar
          pendingApprovals={pendingApprovals}
          agentCount={agentCount}
        />

        {/* Page content — scrollable */}
        <main
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            background: 'var(--bg-primary)',
          }}
        >
          <div style={{ maxWidth: 'var(--content-max-width)', margin: '0 auto' }}>
            {children}
          </div>
        </main>
      </div>

      {/* Command Palette (portal-rendered) */}
      <CommandPalette />
    </div>
  )
}
