import { useNavigate } from 'react-router'
import {
  PlusIcon,
  UpdateIcon,
  ExternalLinkIcon,
  GitHubLogoIcon,
  LayersIcon,
  MagnifyingGlassIcon,
} from '@radix-ui/react-icons'
import { useProjects } from '@/hooks/use-projects'
import { DataTable, type ColumnDef } from '@/components/ui/data-table'
import { StatusBadge } from '@/components/ui/status-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { formatRelativeTime, formatNumber } from '@/lib/format'
import type { Project } from '@/types/api'
import clsx from 'clsx'

// ─── Mock Data ────────────────────────────────────────────────────────────────

const MOCK_PROJECTS: Project[] = [
  {
    id: 'proj_01',
    name: 'Core API',
    slug: 'core-api',
    description: 'Main REST API backend — Node.js + Fastify + PostgreSQL',
    repoUrl: 'https://github.com/acme/core-api',
    repoProvider: 'github',
    status: 'active',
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
  },
  {
    id: 'proj_02',
    name: 'Auth Service',
    slug: 'auth-service',
    description: 'JWT-based authentication & authorization microservice',
    repoUrl: 'https://github.com/acme/auth-service',
    repoProvider: 'github',
    status: 'active',
    language: 'Go',
    framework: undefined,
    filesIndexed: 412,
    totalFiles: 412,
    lastIndexedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    activeAgents: 1,
    pendingApprovals: 2,
    openPRs: 1,
    createdAt: '2025-02-01T08:00:00Z',
    updatedAt: new Date(Date.now() - 45 * 60000).toISOString(),
  },
  {
    id: 'proj_03',
    name: 'Frontend Dashboard',
    slug: 'frontend',
    description: 'React + TypeScript admin dashboard — ALDLC platform UI',
    repoUrl: 'https://github.com/acme/frontend',
    repoProvider: 'github',
    status: 'active',
    language: 'TypeScript',
    framework: 'React',
    filesIndexed: 1240,
    totalFiles: 1318,
    lastIndexedAt: new Date(Date.now() - 6 * 3600000).toISOString(),
    activeAgents: 1,
    pendingApprovals: 0,
    openPRs: 2,
    createdAt: '2025-02-14T08:00:00Z',
    updatedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
  {
    id: 'proj_04',
    name: 'Data Pipeline',
    slug: 'data-pipeline',
    description: 'ETL pipeline — Python + Apache Airflow + dbt',
    repoUrl: 'https://github.com/acme/data-pipeline',
    repoProvider: 'github',
    status: 'paused',
    language: 'Python',
    framework: 'Airflow',
    filesIndexed: 680,
    totalFiles: 680,
    lastIndexedAt: new Date(Date.now() - 48 * 3600000).toISOString(),
    activeAgents: 0,
    pendingApprovals: 0,
    openPRs: 0,
    createdAt: '2025-03-01T08:00:00Z',
    updatedAt: new Date(Date.now() - 48 * 3600000).toISOString(),
  },
  {
    id: 'proj_05',
    name: 'Mobile App',
    slug: 'mobile',
    description: 'React Native app for iOS & Android — customer-facing',
    repoUrl: 'https://github.com/acme/mobile',
    repoProvider: 'github',
    status: 'initializing',
    language: 'TypeScript',
    framework: 'React Native',
    filesIndexed: 284,
    totalFiles: 940,
    lastIndexedAt: new Date(Date.now() - 15 * 60000).toISOString(),
    activeAgents: 0,
    pendingApprovals: 0,
    openPRs: 0,
    createdAt: '2025-05-08T10:00:00Z',
    updatedAt: new Date(Date.now() - 15 * 60000).toISOString(),
  },
]

// Simulated lines-of-code counts per project
const LOC_MAP: Record<string, number> = {
  proj_01: 142800,
  proj_02: 28400,
  proj_03: 68200,
  proj_04: 31500,
  proj_05: 48900,
}

// ─── Stack Badge ──────────────────────────────────────────────────────────────

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3B82F6',
  Go: '#10B981',
  Python: '#F59E0B',
  Rust: '#F97316',
  Java: '#EF4444',
}

function StackBadge({ language, framework }: { language: string; framework?: string }) {
  const color = LANG_COLORS[language] ?? '#9CA3AF'
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="text-[10px] font-mono font-medium"
        style={{ color }}
      >
        {language}
      </span>
      {framework && (
        <>
          <span className="text-[#4B5563]">/</span>
          <span className="text-[10px] font-mono text-[#6B7280]">{framework}</span>
        </>
      )}
    </div>
  )
}

// ─── Index Progress ───────────────────────────────────────────────────────────

function IndexProgress({
  filesIndexed,
  totalFiles,
  status,
}: {
  filesIndexed: number
  totalFiles: number
  status: string
}) {
  const pct = totalFiles > 0 ? (filesIndexed / totalFiles) * 100 : 0
  const isIndexing = status === 'initializing'

  return (
    <div className="flex flex-col gap-1 min-w-[100px]">
      <div className="flex items-center gap-2">
        <div className="w-20 h-1 bg-[#1A2235] rounded-full overflow-hidden">
          <div
            className={clsx(
              'h-full rounded-full transition-all duration-500',
              isIndexing ? 'bg-purple-500' : 'bg-[#2563EB]',
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] text-[#9CA3AF] tabular-nums">
          {formatNumber(filesIndexed)}
        </span>
      </div>
      {isIndexing && (
        <span className="text-[9px] font-mono text-purple-400 animate-pulse">
          Indexing... {Math.round(pct)}%
        </span>
      )}
    </div>
  )
}

// ─── Projects Page ────────────────────────────────────────────────────────────

export default function ProjectsPage() {
  const navigate = useNavigate()
  const { data, isLoading } = useProjects()

  const projects: Project[] = data?.items ?? MOCK_PROJECTS

  const totalAgents = projects.reduce((s, p) => s + p.activeAgents, 0)
  const totalPRs = projects.reduce((s, p) => s + p.openPRs, 0)
  const totalApprovals = projects.reduce((s, p) => s + p.pendingApprovals, 0)

  const columns: ColumnDef<Project>[] = [
    {
      key: 'name',
      header: 'Project',
      sortValue: (r) => r.name,
      accessor: (r) => (
        <div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-[#1A2235] border border-[#374151] flex items-center justify-center flex-shrink-0">
              <GitHubLogoIcon className="w-3 h-3 text-[#6B7280]" />
            </div>
            <span className="text-[13px] font-ui font-semibold text-[#F9FAFB]">
              {r.name}
            </span>
            <StatusBadge status={r.status} />
          </div>
          <p className="text-[10px] font-mono text-[#6B7280] mt-1 ml-7 truncate max-w-xs">
            {r.description}
          </p>
          {r.status === 'initializing' && (
            <div className="ml-7 mt-1.5 h-0.5 bg-[#1A2235] rounded-full overflow-hidden w-32">
              <div
                className="h-full bg-purple-500 rounded-full animate-pulse"
                style={{
                  width: `${r.totalFiles > 0 ? (r.filesIndexed / r.totalFiles) * 100 : 30}%`,
                }}
              />
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'repo',
      header: 'Repository',
      accessor: (r) => (
        <a
          href={r.repoUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1 font-mono text-[10px] text-[#6B7280] hover:text-[#3B82F6] transition-colors"
        >
          <ExternalLinkIcon className="w-3 h-3" />
          {r.repoUrl.replace('https://github.com/', '')}
        </a>
      ),
      width: 'w-44',
    },
    {
      key: 'stack',
      header: 'Stack',
      sortValue: (r) => r.language,
      accessor: (r) => <StackBadge language={r.language} framework={r.framework} />,
      width: 'w-36',
    },
    {
      key: 'indexed',
      header: 'Files Indexed',
      sortValue: (r) => r.filesIndexed / Math.max(r.totalFiles, 1),
      accessor: (r) => (
        <IndexProgress
          filesIndexed={r.filesIndexed}
          totalFiles={r.totalFiles}
          status={r.status}
        />
      ),
      width: 'w-36',
    },
    {
      key: 'loc',
      header: 'Lines of Code',
      accessor: (r) => (
        <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
          {formatNumber(LOC_MAP[r.id] ?? 0)}
        </span>
      ),
      width: 'w-28',
      align: 'right',
    },
    {
      key: 'agents',
      header: 'Active Agents',
      sortValue: (r) => r.activeAgents,
      accessor: (r) => (
        <span
          className={clsx(
            'font-mono text-[12px] font-semibold tabular-nums',
            r.activeAgents > 0 ? 'text-[#3B82F6]' : 'text-[#4B5563]',
          )}
        >
          {r.activeAgents > 0 ? r.activeAgents : '—'}
        </span>
      ),
      align: 'center',
      width: 'w-24',
    },
    {
      key: 'approvals',
      header: 'Pending PRs',
      sortValue: (r) => r.pendingApprovals,
      accessor: (r) => (
        <span
          className={clsx(
            'font-mono text-[12px] font-semibold tabular-nums',
            r.pendingApprovals > 0 ? 'text-amber-400' : 'text-[#4B5563]',
          )}
        >
          {r.pendingApprovals > 0 ? r.pendingApprovals : '—'}
        </span>
      ),
      align: 'center',
      width: 'w-24',
    },
    {
      key: 'prs',
      header: 'Open PRs',
      sortValue: (r) => r.openPRs,
      accessor: (r) => (
        <span className="font-mono text-[12px] text-[#9CA3AF] tabular-nums">
          {r.openPRs > 0 ? r.openPRs : '—'}
        </span>
      ),
      align: 'center',
      width: 'w-20',
    },
    {
      key: 'lastIndexed',
      header: 'Last Indexed',
      sortValue: (r) => r.lastIndexedAt,
      accessor: (r) => (
        <span className="font-mono text-[10px] text-[#6B7280]">
          {formatRelativeTime(r.lastIndexedAt)}
        </span>
      ),
      width: 'w-28',
    },
    {
      key: 'actions',
      header: '',
      accessor: (r) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/projects/${r.id}`)}
            className="px-2 py-0.5 text-[10px] font-mono text-[#9CA3AF] border border-[#1F2937] rounded hover:border-[#374151] hover:text-[#F9FAFB] transition-colors"
          >
            View
          </button>
          <button
            onClick={() => navigate(`/projects/${r.id}?tab=knowledge`)}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono text-[#9CA3AF] border border-[#1F2937] rounded hover:border-[#374151] hover:text-[#F9FAFB] transition-colors"
          >
            <LayersIcon className="w-2.5 h-2.5" />
            KB
          </button>
        </div>
      ),
      width: 'w-28',
      align: 'right',
    },
  ]

  return (
    <div className="p-6 space-y-5 max-w-[1440px]">
      {/* ── Header ── */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[15px] font-ui font-semibold text-[#F9FAFB] tracking-tight">
            Projects
          </h1>
          <p className="text-[11px] font-mono text-[#6B7280] mt-0.5">
            {projects.length} repositories connected ·{' '}
            {totalAgents} active agents ·{' '}
            {totalPRs} open PRs ·{' '}
            {totalApprovals > 0 && (
              <span className="text-amber-400">{totalApprovals} pending approvals</span>
            )}
            {totalApprovals === 0 && 'no pending approvals'}
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono text-[#9CA3AF] border border-[#1F2937] rounded hover:border-[#374151] transition-colors">
            <UpdateIcon className="w-3 h-3" />
            Re-index All
          </button>
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono text-[#9CA3AF] border border-[#1F2937] rounded hover:border-[#374151] transition-colors">
            <MagnifyingGlassIcon className="w-3 h-3" />
            Search Code
          </button>
          <button
            onClick={() => navigate('/projects/new')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-ui font-medium text-white bg-[#2563EB] rounded hover:bg-[#3B82F6] transition-colors"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            Connect Repository
          </button>
        </div>
      </div>

      {/* ── Projects Table ── */}
      <DataTable
        columns={columns}
        data={projects}
        rowKey={(r) => r.id}
        onRowClick={(r) => navigate(`/projects/${r.id}`)}
        loading={isLoading}
        exportFilename="projects"
        exportData={(rows) =>
          rows.map((r) => ({
            Name: r.name,
            Status: r.status,
            Language: r.language,
            Framework: r.framework ?? '',
            'Files Indexed': r.filesIndexed,
            'Lines of Code': LOC_MAP[r.id] ?? 0,
            'Active Agents': r.activeAgents,
            'Pending Approvals': r.pendingApprovals,
            'Open PRs': r.openPRs,
            'Last Indexed': r.lastIndexedAt,
          }))
        }
        emptyState={
          <EmptyState
            title="No projects connected"
            description="Connect your first repository to start the autonomous development loop"
            action={
              <button
                onClick={() => navigate('/projects/new')}
                className="flex items-center gap-1.5 px-4 py-2 text-[12px] font-ui font-medium text-white bg-[#2563EB] rounded hover:bg-[#3B82F6] transition-colors"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                Connect Repository
              </button>
            }
          />
        }
      />

      {/* ── Knowledge Store Info ── */}
      <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
        <div className="flex items-start gap-3">
          <LayersIcon className="w-4 h-4 text-[#6B7280] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-mono font-semibold text-[#9CA3AF] uppercase tracking-wider mb-1.5">
              Knowledge Store — Data Isolation Guarantee
            </p>
            <p className="text-[11px] font-ui text-[#6B7280] leading-relaxed max-w-3xl">
              Each project maintains a fully isolated knowledge store. Agents operating on{' '}
              <span className="text-[#9CA3AF]">proj_01</span> cannot access vectors, embeddings, or
              code context from <span className="text-[#9CA3AF]">proj_02</span>. Cross-project
              contamination is architecturally impossible — separate namespaces in the vector DB,
              separate agent execution environments, and audit-logged access controls.
            </p>
            <div className="flex items-center gap-4 mt-3">
              {[
                { label: 'Vector namespaces', value: projects.length.toString() },
                {
                  label: 'Total indexed files',
                  value: formatNumber(
                    projects.reduce((s, p) => s + p.filesIndexed, 0),
                  ),
                },
                {
                  label: 'Embeddings model',
                  value: 'text-embedding-3-large',
                },
                { label: 'Isolation level', value: 'Namespace + RBAC' },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-[9px] font-mono text-[#6B7280] uppercase tracking-wider">
                    {label}
                  </span>
                  <span className="text-[11px] font-mono text-[#9CA3AF]">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
