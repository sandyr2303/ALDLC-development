import { useState } from 'react'
import { useParams } from 'react-router'
import * as Tabs from '@radix-ui/react-tabs'
import { useProjectKnowledge, useProjectRules } from '@/hooks/use-projects'
import { DataTable, type ColumnDef } from '@/components/ui/data-table'
import { formatBytes, formatRelativeTime, formatNumber } from '@/lib/format'
import type { KnowledgeFile, ProjectRule } from '@/types/api'
import clsx from 'clsx'

const LANG_COLORS: Record<string, string> = {
  TypeScript: 'text-blue-400',
  JavaScript: 'text-yellow-400',
  Python: 'text-green-400',
  Go: 'text-cyan-400',
  Rust: 'text-orange-400',
  Java: 'text-red-400',
  default: 'text-slate-400',
}

export default function ProjectKnowledgePage() {
  const { id } = useParams<{ id: string }>()
  const { data: knowledgeData, isLoading: filesLoading } = useProjectKnowledge(id ?? '')
  const { data: rulesData, isLoading: rulesLoading } = useProjectRules(id ?? '')
  const [enabledFilter, setEnabledFilter] = useState<'all' | 'enabled' | 'disabled'>('all')

  const mockFiles: KnowledgeFile[] = knowledgeData?.items ?? [
    { id: 'f1', projectId: id ?? '', path: 'src/api/routes/users.ts', language: 'TypeScript', sizeBytes: 14200, tokens: 3800, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'f2', projectId: id ?? '', path: 'src/services/payment.service.ts', language: 'TypeScript', sizeBytes: 28400, tokens: 7200, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'f3', projectId: id ?? '', path: 'src/models/user.model.ts', language: 'TypeScript', sizeBytes: 8100, tokens: 2100, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'f4', projectId: id ?? '', path: 'src/db/migrations/001_init.sql', language: 'SQL', sizeBytes: 4200, tokens: 980, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'f5', projectId: id ?? '', path: 'test/unit/payment.test.ts', language: 'TypeScript', sizeBytes: 18900, tokens: 4900, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    { id: 'f6', projectId: id ?? '', path: 'docs/api.md', language: 'Markdown', sizeBytes: 6800, tokens: 1600, indexed: true, indexedAt: new Date(Date.now() - 2 * 3600000).toISOString() },
  ]

  const mockRules: ProjectRule[] = rulesData ?? [
    { id: 'r1', projectId: id ?? '', title: 'No direct database queries in controllers', description: 'All database access must go through the service layer', category: 'architecture', enabled: true, source: 'auto_detected', createdAt: '2025-01-15T08:00:00Z' },
    { id: 'r2', projectId: id ?? '', title: 'All API endpoints must have input validation', description: 'Use Zod or similar schema validation on all request inputs', category: 'security', enabled: true, source: 'auto_detected', createdAt: '2025-01-15T08:00:00Z' },
    { id: 'r3', projectId: id ?? '', title: 'Functions must not exceed 50 lines', description: 'Split large functions into smaller, testable units', category: 'coding_style', enabled: true, source: 'auto_detected', createdAt: '2025-01-15T08:00:00Z' },
    { id: 'r4', projectId: id ?? '', title: 'Prefer async/await over promise chains', description: 'Use async/await syntax for asynchronous code', category: 'coding_style', enabled: true, source: 'auto_detected', createdAt: '2025-01-15T08:00:00Z' },
    { id: 'r5', projectId: id ?? '', title: 'All public functions must have JSDoc', description: 'Document all exported functions with JSDoc comments', category: 'coding_style', enabled: false, source: 'manual', createdAt: '2025-02-01T08:00:00Z' },
    { id: 'r6', projectId: id ?? '', title: 'Test coverage >= 80%', description: 'Minimum code coverage threshold for all modules', category: 'testing', enabled: true, source: 'auto_detected', createdAt: '2025-01-15T08:00:00Z' },
  ]

  const fileColumns: ColumnDef<KnowledgeFile>[] = [
    {
      key: 'path',
      header: 'File Path',
      sortValue: (r) => r.path,
      accessor: (r) => (
        <span className="font-mono text-xs text-[var(--color-text-primary)] break-all">
          {r.path}
        </span>
      ),
    },
    {
      key: 'language',
      header: 'Language',
      sortValue: (r) => r.language,
      accessor: (r) => (
        <span className={clsx('font-mono text-xs', LANG_COLORS[r.language] ?? LANG_COLORS.default)}>
          {r.language}
        </span>
      ),
      width: 'w-28',
    },
    {
      key: 'size',
      header: 'Size',
      sortValue: (r) => r.sizeBytes,
      accessor: (r) => (
        <span className="font-mono text-xs text-[var(--color-text-secondary)]">
          {formatBytes(r.sizeBytes)}
        </span>
      ),
      width: 'w-24',
      align: 'right',
    },
    {
      key: 'tokens',
      header: 'Tokens',
      sortValue: (r) => r.tokens,
      accessor: (r) => (
        <span className="font-mono text-xs text-[var(--color-text-secondary)] tabular-nums">
          {formatNumber(r.tokens)}
        </span>
      ),
      width: 'w-24',
      align: 'right',
    },
    {
      key: 'indexed',
      header: 'Indexed',
      sortValue: (r) => r.indexedAt ?? '',
      accessor: (r) => (
        <span className="font-mono text-xs text-slate-500">
          {r.indexedAt ? formatRelativeTime(r.indexedAt) : 'Never'}
        </span>
      ),
      width: 'w-32',
    },
  ]

  const categoryColors: Record<string, string> = {
    architecture: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
    security: 'text-red-400 bg-red-400/10 border-red-400/20',
    coding_style: 'text-purple-400 bg-purple-400/10 border-purple-400/20',
    testing: 'text-green-400 bg-green-400/10 border-green-400/20',
    custom: 'text-slate-400 bg-slate-400/10 border-slate-400/20',
  }

  const filteredRules = mockRules.filter((r) => {
    if (enabledFilter === 'enabled') return r.enabled
    if (enabledFilter === 'disabled') return !r.enabled
    return true
  })

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)]">
          Knowledge Store
        </h1>
        <p className="text-xs font-mono text-slate-500 mt-0.5">
          Indexed files, coding rules, and architectural decisions
        </p>
      </div>

      <Tabs.Root defaultValue="files">
        <Tabs.List className="flex items-center border-b border-[var(--color-border)] mb-4">
          {[
            { value: 'files', label: `Files (${mockFiles.length})` },
            { value: 'rules', label: `Rules (${mockRules.length})` },
          ].map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className={clsx(
                'px-4 py-2 text-xs font-ui border-b-2 -mb-px transition-colors',
                'data-[state=active]:border-[var(--color-accent)] data-[state=active]:text-[var(--color-text-primary)]',
                'data-[state=inactive]:border-transparent data-[state=inactive]:text-[var(--color-text-secondary)]',
                'hover:text-[var(--color-text-primary)]',
              )}
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="files">
          <DataTable
            columns={fileColumns}
            data={mockFiles}
            rowKey={(r) => r.id}
            loading={filesLoading}
            exportFilename="knowledge-files"
            exportData={(rows) =>
              rows.map((r) => ({
                Path: r.path,
                Language: r.language,
                'Size (bytes)': r.sizeBytes,
                Tokens: r.tokens,
                Indexed: r.indexedAt ?? 'Never',
              }))
            }
            compact
          />
        </Tabs.Content>

        <Tabs.Content value="rules">
          <div className="flex items-center gap-2 mb-4">
            {(['all', 'enabled', 'disabled'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setEnabledFilter(filter)}
                className={clsx(
                  'px-3 py-1 text-xs font-ui rounded border transition-colors capitalize',
                  enabledFilter === filter
                    ? 'border-[var(--color-accent)] bg-blue-500/10 text-[var(--color-accent)]'
                    : 'border-[var(--color-border)] text-slate-400 hover:border-slate-500',
                )}
              >
                {filter}
              </button>
            ))}
          </div>

          {rulesLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 bg-[var(--color-surface)] border border-[var(--color-border)] rounded animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-start gap-3 p-3 border border-[var(--color-border)] rounded bg-[var(--color-surface)]"
                >
                  <input
                    type="checkbox"
                    defaultChecked={rule.enabled}
                    className="mt-0.5 w-3.5 h-3.5 rounded border-slate-600 accent-[var(--color-accent)]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-ui font-medium text-[var(--color-text-primary)]">
                      {rule.title}
                    </p>
                    <p className="text-[11px] font-ui text-slate-500 mt-0.5">{rule.description}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={clsx(
                        'text-[9px] font-mono border rounded px-1.5 py-0.5',
                        categoryColors[rule.category] ?? categoryColors.custom,
                      )}
                    >
                      {rule.category}
                    </span>
                    <span className="text-[9px] font-mono text-slate-600 border border-slate-700 rounded px-1 py-0.5">
                      {rule.source === 'auto_detected' ? 'auto' : 'manual'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
