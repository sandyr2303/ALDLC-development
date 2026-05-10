import { useParams, useNavigate } from 'react-router'
import { UpdateIcon, ExternalLinkIcon, FileTextIcon } from '@radix-ui/react-icons'
import { useProject } from '@/hooks/use-projects'
import { StatusBadge } from '@/components/ui/status-badge'
import { AgentCard } from '@/components/ui/agent-card'
import { formatRelativeTime, formatNumber, formatPercent } from '@/lib/format'
import clsx from 'clsx'

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: project, isLoading } = useProject(id ?? '')

  const mockProject = project ?? {
    id: id ?? 'proj_01',
    name: 'Core API',
    slug: 'core-api',
    description: 'Main REST API backend — Node.js + PostgreSQL',
    repoUrl: 'https://github.com/acme/core-api',
    repoProvider: 'github' as const,
    status: 'active' as const,
    language: 'TypeScript',
    framework: 'Fastify',
    filesIndexed: 2840,
    totalFiles: 2840,
    lastIndexedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    activeAgents: 2,
    pendingApprovals: 1,
    openPRs: 3,
    createdAt: '2025-01-15T08:00:00Z',
    updatedAt: new Date(Date.now() - 30 * 60000).toISOString(),
  }

  const mockRuns = [
    { runId: 'run_01', agentId: 'coder-agent-01', taskId: 'task_01', status: 'running' as const, currentStep: 'coding', stepIndex: 3, totalSteps: 6, totalCostUsd: 0.0821, totalTokens: 54800, model: 'claude-opus-4', startedAt: new Date(Date.now() - 14 * 60000).toISOString(), estimatedCompletionAt: new Date(Date.now() + 6 * 60000).toISOString() },
    { runId: 'run_02', agentId: 'architect-agent-01', taskId: 'task_02', status: 'waiting_approval' as const, currentStep: 'architecture', stepIndex: 2, totalSteps: 6, totalCostUsd: 0.0412, totalTokens: 27500, model: 'claude-opus-4', startedAt: new Date(Date.now() - 28 * 60000).toISOString() },
  ]

  const archSections = [
    { label: 'Entry Points', items: ['src/index.ts', 'src/server.ts'] },
    { label: 'Core Modules', items: ['src/api/', 'src/services/', 'src/models/'] },
    { label: 'Infrastructure', items: ['src/db/', 'src/cache/', 'src/queue/'] },
    { label: 'Tests', items: ['test/unit/', 'test/integration/', 'test/e2e/'] },
  ]

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-24 bg-[var(--color-surface)] border border-[var(--color-border)] rounded animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)]">
              {mockProject.name}
            </h1>
            <StatusBadge status={mockProject.status} dot />
            <span className="font-mono text-xs text-slate-500">{mockProject.language}</span>
            {mockProject.framework && (
              <span className="font-mono text-xs text-slate-600">/ {mockProject.framework}</span>
            )}
          </div>
          <p className="text-xs font-ui text-slate-500 mt-1">{mockProject.description}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => navigate(`/projects/${id}/knowledge`)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
          >
            <FileTextIcon className="w-3.5 h-3.5" />
            Knowledge
          </button>
          <a
            href={mockProject.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
          >
            <ExternalLinkIcon className="w-3.5 h-3.5" />
            Repository
          </a>
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors">
            <UpdateIcon className="w-3.5 h-3.5" />
            Re-index
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Files Indexed', value: formatNumber(mockProject.filesIndexed), sub: formatPercent(mockProject.filesIndexed, mockProject.totalFiles) + ' complete' },
          { label: 'Active Agents', value: mockProject.activeAgents, sub: 'running now' },
          { label: 'Pending Approvals', value: mockProject.pendingApprovals, sub: mockProject.pendingApprovals > 0 ? 'action needed' : 'all clear', alert: mockProject.pendingApprovals > 0 },
          { label: 'Last Indexed', value: formatRelativeTime(mockProject.lastIndexedAt), sub: 'auto-updated', mono: false },
        ].map((stat) => (
          <div
            key={stat.label}
            className={clsx(
              'border rounded p-3 bg-[var(--color-surface)]',
              stat.alert ? 'border-orange-500/30 bg-orange-500/5' : 'border-[var(--color-border)]',
            )}
          >
            <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
              {stat.label}
            </p>
            <p className={clsx(
              'text-lg font-mono font-semibold tabular-nums',
              stat.alert ? 'text-orange-400' : 'text-[var(--color-text-primary)]',
            )}>
              {stat.value}
            </p>
            <p className="text-[10px] font-mono text-slate-500">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Architecture map */}
        <div className="lg:col-span-2 border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
          <h2 className="text-xs font-mono font-medium text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
            Architecture Map
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {archSections.map((section) => (
              <div key={section.label} className="border border-slate-700/50 rounded p-3">
                <p className="text-[10px] font-mono text-[var(--color-accent)] uppercase tracking-wider mb-2">
                  {section.label}
                </p>
                <ul className="space-y-1">
                  {section.items.map((item) => (
                    <li key={item} className="text-xs font-mono text-[var(--color-text-secondary)] flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-slate-600 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
            <p className="text-[10px] font-mono text-slate-500">
              Index updated {formatRelativeTime(mockProject.lastIndexedAt)} · {formatNumber(mockProject.filesIndexed)} files · {mockProject.language}
            </p>
          </div>
        </div>

        {/* Active agents */}
        <div className="flex flex-col gap-3">
          <h2 className="text-xs font-mono font-medium text-[var(--color-text-secondary)] uppercase tracking-wider">
            Active Loops
          </h2>
          {mockRuns.map((run) => (
            <AgentCard
              key={run.runId}
              run={run}
              taskTitle={run.taskId}
              onClick={() => navigate(`/build/${run.taskId}`)}
            />
          ))}
          {mockRuns.length === 0 && (
            <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-6 text-center text-xs text-slate-500 font-mono">
              No active agents
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
