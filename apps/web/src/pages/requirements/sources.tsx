import { useState } from 'react'
import { useParams } from 'react-router'
import { UpdateIcon, PlusIcon } from '@radix-ui/react-icons'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatRelativeTime, formatNumber } from '@/lib/format'
import type { DataSource } from '@/types/api'
import clsx from 'clsx'

const SOURCE_ICONS: Record<string, React.ReactNode> = {
  jira: <span className="font-bold text-blue-400 text-xs">J</span>,
  slack: <span className="font-bold text-purple-400 text-xs">S</span>,
  notion: <span className="font-bold text-white text-xs">N</span>,
  github: <span className="font-bold text-slate-300 text-xs">GH</span>,
}

const SOURCE_DESCRIPTIONS: Record<string, string> = {
  jira: 'Import issues, epics, and acceptance criteria from Jira projects',
  slack: 'Extract feature requests and decisions from Slack channels',
  notion: 'Sync requirements from Notion databases and pages',
  github: 'Import GitHub issues and discussions as specifications',
}

export default function SourcesPage() {
  const { id: projectId } = useParams<{ id: string }>()
  const [syncing, setSyncing] = useState<string | null>(null)

  const mockSources: DataSource[] = [
    {
      id: 'src_01',
      projectId: projectId ?? 'proj_01',
      type: 'jira',
      status: 'connected',
      lastSyncAt: new Date(Date.now() - 30 * 60000).toISOString(),
      itemsImported: 84,
    },
    {
      id: 'src_02',
      projectId: projectId ?? 'proj_01',
      type: 'slack',
      status: 'connected',
      lastSyncAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      itemsImported: 23,
    },
    {
      id: 'src_03',
      projectId: projectId ?? 'proj_01',
      type: 'notion',
      status: 'error',
      lastSyncAt: new Date(Date.now() - 12 * 3600000).toISOString(),
      itemsImported: 12,
      errorMessage: 'OAuth token expired. Please reconnect.',
    },
    {
      id: 'src_04',
      projectId: projectId ?? 'proj_01',
      type: 'github',
      status: 'disconnected',
      itemsImported: 0,
    },
  ]

  async function handleSync(sourceId: string) {
    setSyncing(sourceId)
    await new Promise((r) => setTimeout(r, 2000))
    setSyncing(null)
  }

  const availableSources = ['jira', 'slack', 'notion', 'github'].filter(
    (s) => !mockSources.some((src) => src.type === s && src.status !== 'disconnected'),
  )

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)]">
          Data Sources
        </h1>
        <p className="text-xs font-mono text-slate-500 mt-0.5">
          Connected integrations for requirements discovery
        </p>
      </div>

      <div className="space-y-3">
        {mockSources.map((source) => (
          <div
            key={source.id}
            className={clsx(
              'border rounded p-4 bg-[var(--color-surface)]',
              source.status === 'error'
                ? 'border-red-500/30 bg-red-500/5'
                : source.status === 'connected'
                ? 'border-[var(--color-border)]'
                : 'border-slate-700/50 opacity-60',
            )}
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded bg-[var(--color-bg-dark)] border border-[var(--color-border)] flex items-center justify-center flex-shrink-0">
                {SOURCE_ICONS[source.type]}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-sm font-ui font-medium text-[var(--color-text-primary)] capitalize">
                    {source.type}
                  </p>
                  <StatusBadge status={source.status} dot />
                </div>
                <p className="text-xs font-ui text-slate-500">
                  {SOURCE_DESCRIPTIONS[source.type]}
                </p>

                {source.status === 'connected' && (
                  <div className="flex items-center gap-3 mt-2 text-[11px] font-mono text-slate-500">
                    <span>{formatNumber(source.itemsImported)} items imported</span>
                    {source.lastSyncAt && (
                      <span>Last synced {formatRelativeTime(source.lastSyncAt)}</span>
                    )}
                  </div>
                )}

                {source.status === 'error' && source.errorMessage && (
                  <p className="text-[11px] font-mono text-red-400 mt-1.5">
                    {source.errorMessage}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {source.status === 'connected' && (
                  <button
                    onClick={() => handleSync(source.id)}
                    disabled={syncing === source.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 disabled:opacity-50 transition-colors"
                  >
                    <UpdateIcon className={clsx('w-3 h-3', syncing === source.id && 'animate-spin')} />
                    {syncing === source.id ? 'Syncing...' : 'Sync'}
                  </button>
                )}
                {source.status === 'error' && (
                  <button className="px-2.5 py-1 text-xs font-ui text-[var(--color-accent)] border border-[var(--color-accent)]/30 rounded hover:bg-blue-500/10 transition-colors">
                    Reconnect
                  </button>
                )}
                {source.status === 'disconnected' && (
                  <button className="px-2.5 py-1 text-xs font-ui text-white bg-[var(--color-accent)] rounded hover:bg-blue-500 transition-colors">
                    Connect
                  </button>
                )}
                {source.status === 'connected' && (
                  <button className="px-2.5 py-1 text-xs font-ui text-red-400 border border-red-400/20 rounded hover:bg-red-500/10 transition-colors">
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {availableSources.length > 0 && (
        <div>
          <h2 className="text-xs font-mono font-medium text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Available Integrations
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {availableSources.map((type) => (
              <button
                key={type}
                className="flex items-center gap-2 p-3 border border-dashed border-slate-600 rounded hover:border-slate-400 hover:bg-slate-700/20 transition-colors"
              >
                <div className="w-6 h-6 rounded bg-[var(--color-bg-dark)] border border-[var(--color-border)] flex items-center justify-center">
                  {SOURCE_ICONS[type]}
                </div>
                <span className="text-xs font-ui text-slate-400 capitalize">{type}</span>
                <PlusIcon className="w-3 h-3 text-slate-600 ml-auto" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
