import { useState } from 'react'
import { useParams, useNavigate } from 'react-router'
import { CheckIcon, Cross2Icon, ChevronLeftIcon } from '@radix-ui/react-icons'
import { useSpec, useApproveSpec, useRejectSpec } from '@/hooks/use-specs'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatDateTime, formatRelativeTime } from '@/lib/format'
import type { RequirementSpec } from '@/types/api'
import clsx from 'clsx'

export default function SpecDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: spec } = useSpec(id ?? '')
  const approveSpec = useApproveSpec()
  const rejectSpec = useRejectSpec()
  const [showRejectInput, setShowRejectInput] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  const mockSpec: RequirementSpec = spec ?? {
    id: id ?? 'spec_01',
    projectId: 'proj_01',
    title: 'Add rate limiting to all public API endpoints',
    content: `## Overview
Implement rate limiting on all public-facing API endpoints to prevent abuse, ensure fair usage, and protect backend services from DDoS attacks.

## Background
Currently, there are no rate limits on the API. A recent security audit flagged this as a medium-high risk vulnerability. Competitors have been scraping our endpoints.

## Requirements

### Functional Requirements
1. Rate limit all \`/api/v1/public/*\` endpoints
2. Allow configuration of limits per endpoint group
3. Return RFC-compliant rate limit headers:
   - \`X-RateLimit-Limit\`
   - \`X-RateLimit-Remaining\`
   - \`X-RateLimit-Reset\`
4. Return HTTP 429 with \`Retry-After\` header when limit exceeded
5. Rate limit by IP address for unauthenticated requests
6. Rate limit by API key for authenticated requests

### Non-Functional Requirements
- Limits must be stored in Redis (not in-memory) for horizontal scaling
- Latency overhead must be < 2ms p99
- Configuration changes must not require restart

## Acceptance Criteria
- [ ] All public endpoints return rate limit headers
- [ ] Exceeding limit returns 429 with Retry-After
- [ ] Redis stores rate limit state
- [ ] Unit tests cover limit logic
- [ ] Integration tests verify 429 behavior
- [ ] Load test shows < 2ms overhead

## Out of Scope
- Rate limiting for internal service-to-service calls
- Per-user rate limits (API key limits are sufficient for now)`,
    status: 'pending_review',
    source: 'slack',
    priority: 'critical',
    createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
  }

  async function handleApprove() {
    await approveSpec.mutateAsync(mockSpec.id)
    navigate('/requirements')
  }

  async function handleReject() {
    if (!rejectReason.trim()) return
    await rejectSpec.mutateAsync({ id: mockSpec.id, reason: rejectReason })
    navigate('/requirements')
  }

  const priorityColors: Record<string, string> = {
    critical: 'text-red-400',
    high: 'text-orange-400',
    medium: 'text-amber-400',
    low: 'text-slate-400',
  }

  const sourceLabels: Record<string, string> = {
    jira: 'Jira',
    slack: 'Slack',
    notion: 'Notion',
    github_issue: 'GitHub Issue',
    manual: 'Manual',
  }

  return (
    <div className="p-6 max-w-3xl space-y-4">
      {/* Back */}
      <button
        onClick={() => navigate('/requirements')}
        className="flex items-center gap-1.5 text-xs font-ui text-slate-500 hover:text-slate-300 transition-colors"
      >
        <ChevronLeftIcon className="w-4 h-4" />
        Requirements
      </button>

      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)] leading-snug">
              {mockSpec.title}
            </h1>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <StatusBadge status={mockSpec.status} dot />
              <span className={clsx('text-xs font-mono', priorityColors[mockSpec.priority])}>
                {mockSpec.priority} priority
              </span>
              <span className="text-xs font-mono text-slate-500">
                {sourceLabels[mockSpec.source] ?? mockSpec.source}
                {mockSpec.sourceRef && ` · ${mockSpec.sourceRef}`}
              </span>
              <span className="text-xs font-mono text-slate-500">
                Updated {formatRelativeTime(mockSpec.updatedAt)}
              </span>
            </div>
          </div>
        </div>

        {/* Metadata */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Project', value: mockSpec.projectId },
            { label: 'Source', value: sourceLabels[mockSpec.source] },
            { label: 'Created', value: formatDateTime(mockSpec.createdAt) },
            { label: 'Updated', value: formatDateTime(mockSpec.updatedAt) },
          ].map((item) => (
            <div key={item.label} className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded p-2">
              <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-0.5">
                {item.label}
              </p>
              <p className="text-xs font-mono text-[var(--color-text-primary)] truncate">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Spec content */}
      <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)]">
        <div className="px-4 py-2.5 border-b border-[var(--color-border)]">
          <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider">
            Specification Content
          </p>
        </div>
        <div className="p-4">
          <pre className="font-ui text-sm text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap break-words">
            {mockSpec.content}
          </pre>
        </div>
      </div>

      {/* Provenance */}
      <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
        <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
          Provenance
        </p>
        <div className="space-y-2 text-xs font-ui">
          <div className="flex items-start gap-2">
            <span className="text-slate-500 w-20 flex-shrink-0">Source</span>
            <span className="text-[var(--color-text-primary)]">
              {sourceLabels[mockSpec.source]}
              {mockSpec.sourceRef && ` — ${mockSpec.sourceRef}`}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-slate-500 w-20 flex-shrink-0">Imported</span>
            <span className="text-[var(--color-text-primary)]">{formatDateTime(mockSpec.createdAt)}</span>
          </div>
          {mockSpec.approvedBy && (
            <div className="flex items-start gap-2">
              <span className="text-slate-500 w-20 flex-shrink-0">Approved by</span>
              <span className="text-[var(--color-text-primary)]">{mockSpec.approvedBy}</span>
            </div>
          )}
        </div>
      </div>

      {/* Rejection reason */}
      {mockSpec.status === 'rejected' && mockSpec.rejectedReason && (
        <div className="border border-red-500/30 bg-red-500/5 rounded p-4">
          <p className="text-[10px] font-mono text-red-400 uppercase tracking-wider mb-1">
            Rejection Reason
          </p>
          <p className="text-xs font-ui text-red-300">{mockSpec.rejectedReason}</p>
        </div>
      )}

      {/* Actions */}
      {mockSpec.status === 'pending_review' && (
        <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
          <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Review Decision
          </p>

          {!showRejectInput ? (
            <div className="flex items-center gap-3">
              <button
                onClick={handleApprove}
                disabled={approveSpec.isPending}
                className="flex items-center gap-2 px-4 py-2 text-sm font-ui font-medium text-white bg-[var(--color-accent)] rounded hover:bg-blue-500 disabled:opacity-50 transition-colors"
              >
                <CheckIcon className="w-4 h-4" />
                {approveSpec.isPending ? 'Approving...' : 'Approve & Queue'}
              </button>
              <button
                onClick={() => setShowRejectInput(true)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
              >
                <Cross2Icon className="w-4 h-4" />
                Reject
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this spec is being rejected..."
                rows={3}
                className={clsx(
                  'w-full bg-[var(--color-bg-dark)] border border-[var(--color-border)] rounded px-3 py-2',
                  'text-sm font-ui text-[var(--color-text-primary)] resize-none',
                  'placeholder:text-slate-600 focus:outline-none focus:border-[var(--color-accent)]',
                )}
                autoFocus
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={handleReject}
                  disabled={!rejectReason.trim() || rejectSpec.isPending}
                  className="px-4 py-2 text-sm font-ui font-medium text-white bg-red-600 rounded hover:bg-red-500 disabled:opacity-50 transition-colors"
                >
                  {rejectSpec.isPending ? 'Rejecting...' : 'Confirm Reject'}
                </button>
                <button
                  onClick={() => { setShowRejectInput(false); setRejectReason('') }}
                  className="px-4 py-2 text-sm font-ui text-slate-400 border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
