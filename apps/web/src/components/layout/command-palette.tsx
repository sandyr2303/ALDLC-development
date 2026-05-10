import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Search,
  CheckCircle,
  AlertTriangle,
  GitBranch,
  LayoutDashboard,
  Activity,
  Clock,
} from 'lucide-react'
import { useUIStore } from '@/stores/ui'
import { formatKeybinding } from '@/lib/keyboard'

interface CommandItem {
  id: string
  label: string
  description?: string
  icon: React.ReactNode
  iconColor?: string
  action: () => void
  group: 'QUICK ACTIONS' | 'NAVIGATE'
  keywords?: string[]
  keybinding?: { key: string; modifiers?: Array<'ctrl' | 'meta' | 'alt' | 'shift'> }
}

export function CommandPalette() {
  const { commandPaletteOpen, closeCommandPalette } = useUIStore()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const execute = useCallback(
    (item: CommandItem) => {
      item.action()
      closeCommandPalette()
    },
    [closeCommandPalette],
  )

  const commands: CommandItem[] = useMemo(
    () => [
      // ── QUICK ACTIONS ──────────────────────────────────────
      {
        id: 'action-req-scan',
        label: 'Start Requirements Scan',
        description: 'Run the L1 agent on connected sources',
        icon: <Search size={14} />,
        iconColor: 'var(--agent-req)',
        action: () => navigate('/requirements'),
        group: 'QUICK ACTIONS',
        keywords: ['scan', 'l1', 'loop1', 'jira', 'notion'],
      },
      {
        id: 'action-approvals',
        label: 'View Pending Approvals',
        description: 'Review items awaiting your sign-off',
        icon: <CheckCircle size={14} />,
        iconColor: 'var(--success)',
        action: () => navigate('/requirements'),
        group: 'QUICK ACTIONS',
        keywords: ['approve', 'review', 'pending'],
      },
      {
        id: 'action-incident',
        label: 'Open Active Incident',
        description: 'Jump to the current production incident',
        icon: <AlertTriangle size={14} />,
        iconColor: 'var(--error)',
        action: () => navigate('/monitoring'),
        group: 'QUICK ACTIONS',
        keywords: ['incident', 'production', 'alert', 'fire'],
      },
      {
        id: 'action-build',
        label: 'Trigger Build',
        description: 'Manually trigger the L2 build agent',
        icon: <GitBranch size={14} />,
        iconColor: 'var(--agent-build)',
        action: () => navigate('/build'),
        group: 'QUICK ACTIONS',
        keywords: ['build', 'deploy', 'ci', 'l2', 'loop2'],
      },

      // ── NAVIGATE ───────────────────────────────────────────
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        description: 'Overview of active agents, approvals, and costs',
        icon: <LayoutDashboard size={14} />,
        iconColor: 'var(--text-secondary)',
        action: () => navigate('/'),
        group: 'NAVIGATE',
        keywords: ['home', 'overview', 'main'],
        keybinding: { key: 'g', modifiers: ['meta'] },
      },
      {
        id: 'nav-build',
        label: 'Build Loop',
        description: 'PR queue and active build tasks',
        icon: <GitBranch size={14} />,
        iconColor: 'var(--agent-build)',
        action: () => navigate('/build'),
        group: 'NAVIGATE',
        keywords: ['build', 'pr', 'tasks', 'code', 'loop2'],
      },
      {
        id: 'nav-monitoring',
        label: 'Production Monitoring',
        description: 'L3: Production incidents and automated fixes',
        icon: <Activity size={14} />,
        iconColor: 'var(--agent-monitor)',
        action: () => navigate('/monitoring'),
        group: 'NAVIGATE',
        keywords: ['incidents', 'production', 'loop3', 'monitoring'],
      },
      {
        id: 'nav-activity',
        label: 'Activity Log',
        description: 'Full audit log of all agent actions',
        icon: <Clock size={14} />,
        iconColor: 'var(--text-secondary)',
        action: () => navigate('/activity'),
        group: 'NAVIGATE',
        keywords: ['log', 'audit', 'history', 'timeline'],
      },
    ],
    [navigate],
  )

  const filtered = useMemo(() => {
    if (!query.trim()) return commands
    const q = query.toLowerCase()
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.description?.toLowerCase().includes(q) ||
        cmd.keywords?.some((k) => k.toLowerCase().includes(q)),
    )
  }, [commands, query])

  const groups = useMemo(() => {
    const map = new Map<string, CommandItem[]>()
    for (const cmd of filtered) {
      if (!map.has(cmd.group)) map.set(cmd.group, [])
      map.get(cmd.group)!.push(cmd)
    }
    return map
  }, [filtered])

  // Reset selection when filter changes
  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  // Focus input on open; reset on close
  useEffect(() => {
    if (commandPaletteOpen) {
      setTimeout(() => inputRef.current?.focus(), 40)
    } else {
      setQuery('')
      setSelectedIndex(0)
    }
  }, [commandPaletteOpen])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = filtered[selectedIndex]
      if (item) execute(item)
    } else if (e.key === 'Escape') {
      closeCommandPalette()
    }
  }

  // Build flat item list before render so we can compute stable indices without mutation
  const flatItems = Array.from(groups.values()).flat()

  return (
    <Dialog.Root open={commandPaletteOpen} onOpenChange={(open) => !open && closeCommandPalette()}>
      <Dialog.Portal>
        {/* Backdrop */}
        <Dialog.Overlay
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(3px)',
            zIndex: 500,
          }}
        />

        {/* Modal */}
        <Dialog.Content
          onKeyDown={handleKeyDown}
          style={{
            position: 'fixed',
            left: '50%',
            top: '20%',
            transform: 'translateX(-50%)',
            zIndex: 510,
            width: '560px',
            maxWidth: 'calc(100vw - 32px)',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            boxShadow: 'var(--shadow-modal)',
            overflow: 'hidden',
            outline: 'none',
          }}
        >
          <Dialog.Title style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>
            Command Palette
          </Dialog.Title>

          {/* ── Search Input ───────────────────────────────────── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '0 16px',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <Search size={15} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type a command or search..."
              style={{
                flex: 1,
                height: '50px',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                fontSize: '14px',
                fontFamily: 'var(--font-ui)',
                color: 'var(--text-primary)',
                caretColor: 'var(--brand-primary)',
              }}
            />
            <kbd
              style={{
                flexShrink: 0,
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)',
                background: 'var(--bg-hover)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '3px',
                padding: '2px 6px',
              }}
            >
              ESC
            </kbd>
          </div>

          {/* ── Results ───────────────────────────────────────── */}
          <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '6px 0' }}>
            {filtered.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '32px 16px',
                  fontSize: '13px',
                  fontFamily: 'var(--font-ui)',
                  color: 'var(--text-muted)',
                }}
              >
                No results for &ldquo;{query}&rdquo;
              </div>
            ) : (
              Array.from(groups.entries()).map(([groupName, items]) => (
                <div key={groupName}>
                  {/* Section header */}
                  <div
                    style={{
                      padding: '6px 16px 3px',
                      fontSize: '10px',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      userSelect: 'none',
                    }}
                  >
                    {groupName}
                  </div>

                  {items.map((item) => {
                    const idx = flatItems.indexOf(item)
                    const isSelected = idx === selectedIndex

                    return (
                      <button
                        key={item.id}
                        onClick={() => execute(item)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 16px',
                          width: '100%',
                          background: isSelected ? 'var(--bg-hover)' : 'transparent',
                          borderLeft: isSelected ? '2px solid var(--brand-primary)' : '2px solid transparent',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'background 0.08s',
                          fontSize: '13px',
                          fontFamily: 'var(--font-ui)',
                          outline: 'none',
                        }}
                      >
                        {/* Icon */}
                        <span
                          style={{
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            color: isSelected ? (item.iconColor ?? 'var(--brand-primary)') : 'var(--text-muted)',
                            transition: 'color 0.08s',
                          }}
                        >
                          {item.icon}
                        </span>

                        {/* Label + description */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '13px',
                              fontWeight: 500,
                              color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              transition: 'color 0.08s',
                            }}
                          >
                            {item.label}
                          </div>
                          {item.description && (
                            <div
                              style={{
                                fontSize: '11px',
                                color: 'var(--text-muted)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                marginTop: '1px',
                              }}
                            >
                              {item.description}
                            </div>
                          )}
                        </div>

                        {/* Keybinding or arrow */}
                        {item.keybinding ? (
                          <kbd
                            style={{
                              flexShrink: 0,
                              fontSize: '10px',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)',
                              background: 'var(--bg-hover)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '3px',
                              padding: '2px 6px',
                            }}
                          >
                            {formatKeybinding(item.keybinding.key, item.keybinding.modifiers)}
                          </kbd>
                        ) : isSelected ? (
                          <span
                            style={{
                              flexShrink: 0,
                              fontSize: '10px',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            ↵
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>

          {/* ── Footer ────────────────────────────────────────── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              padding: '8px 16px',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '10px',
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <kbd
                style={{
                  background: 'var(--bg-hover)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '3px',
                  padding: '1px 5px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                }}
              >
                ↑↓
              </kbd>
              Navigate
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <kbd
                style={{
                  background: 'var(--bg-hover)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '3px',
                  padding: '1px 5px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                }}
              >
                ↵
              </kbd>
              Select
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <kbd
                style={{
                  background: 'var(--bg-hover)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '3px',
                  padding: '1px 5px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                }}
              >
                ESC
              </kbd>
              Close
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
