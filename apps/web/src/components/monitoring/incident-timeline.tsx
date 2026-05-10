import { formatDateTime, formatRelativeTime } from '@/lib/format'
import type { IncidentEvent, Incident } from '@/types/api'
import { StatusBadge } from '@/components/ui/status-badge'
import clsx from 'clsx'

interface IncidentTimelineProps {
  incident: Incident
  events: IncidentEvent[]
  loading?: boolean
  className?: string
}

const EVENT_CONFIG: Record<
  IncidentEvent['type'],
  { label: string; color: string; dotColor: string }
> = {
  detected: { label: 'Incident Detected', color: 'text-red-400', dotColor: 'bg-red-500' },
  investigating: { label: 'Investigation Started', color: 'text-orange-400', dotColor: 'bg-orange-500' },
  root_cause_found: { label: 'Root Cause Identified', color: 'text-amber-400', dotColor: 'bg-amber-500' },
  fix_generated: { label: 'Fix Generated', color: 'text-blue-400', dotColor: 'bg-blue-500' },
  fix_approved: { label: 'Fix Approved', color: 'text-emerald-400', dotColor: 'bg-emerald-500' },
  pr_created: { label: 'PR Created', color: 'text-cyan-400', dotColor: 'bg-cyan-500' },
  deployed: { label: 'Deployed to Production', color: 'text-purple-400', dotColor: 'bg-purple-500' },
  resolved: { label: 'Incident Resolved', color: 'text-emerald-400', dotColor: 'bg-emerald-500' },
}

export function IncidentTimeline({
  incident,
  events,
  loading = false,
  className,
}: IncidentTimelineProps) {
  if (loading) {
    return (
      <div className={clsx('space-y-4', className)}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div className="w-3 h-3 rounded-full bg-slate-700 animate-pulse" />
              {i < 3 && <div className="w-px flex-1 bg-slate-700 mt-1" />}
            </div>
            <div className="flex-1 pb-4 space-y-1">
              <div className="h-3 bg-slate-700 rounded animate-pulse w-1/3" />
              <div className="h-2 bg-slate-800 rounded animate-pulse w-1/2" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  const sortedEvents = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  )

  return (
    <div className={clsx('space-y-0', className)}>
      {/* Incident header */}
      <div className="flex items-start gap-3 mb-4 p-3 bg-[var(--color-bg-dark)] border border-[var(--color-border)] rounded">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={incident.severity} />
            <StatusBadge status={incident.status} dot />
            <span className="text-[11px] font-mono text-slate-500">{incident.service}</span>
          </div>
          <p className="mt-1 text-sm font-ui font-medium text-[var(--color-text-primary)]">
            {incident.title}
          </p>
          <p className="mt-0.5 text-xs font-mono text-slate-500">
            Detected {formatRelativeTime(incident.detectedAt)}
          </p>
        </div>
      </div>

      {/* Error details */}
      {incident.errorMessage && (
        <div className="mb-4 p-3 bg-red-950/20 border border-red-900/30 rounded">
          <p className="text-[11px] font-mono text-slate-500 mb-1 uppercase tracking-wider">
            Error
          </p>
          <p className="text-xs font-mono text-red-300 break-all">{incident.errorMessage}</p>
          {incident.stackTrace && (
            <details className="mt-2">
              <summary className="text-[10px] font-mono text-slate-500 cursor-pointer hover:text-slate-300">
                Stack trace
              </summary>
              <pre className="mt-2 text-[10px] font-mono text-slate-400 overflow-x-auto whitespace-pre-wrap">
                {incident.stackTrace}
              </pre>
            </details>
          )}
        </div>
      )}

      {/* Timeline events */}
      <div className="relative">
        {sortedEvents.map((event, idx) => {
          const config = EVENT_CONFIG[event.type] ?? {
            label: event.type,
            color: 'text-slate-400',
            dotColor: 'bg-slate-500',
          }
          const isLast = idx === sortedEvents.length - 1

          return (
            <div key={event.id} className="flex gap-4">
              <div className="flex flex-col items-center flex-shrink-0 w-4">
                <div
                  className={clsx(
                    'w-3 h-3 rounded-full flex-shrink-0 border-2 border-[var(--color-bg-dark)]',
                    config.dotColor,
                    event.type === 'detected' && 'ring-2 ring-red-500/30',
                  )}
                />
                {!isLast && <div className="w-px flex-1 bg-slate-700/50 mt-1 min-h-[24px]" />}
              </div>

              <div className={clsx('flex-1 pb-5', isLast && 'pb-0')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className={clsx('text-xs font-ui font-medium', config.color)}>
                      {config.label}
                    </p>
                    <p className="text-xs text-[var(--color-text-primary)] mt-0.5 font-ui">
                      {event.description}
                    </p>
                    {event.agentId && (
                      <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                        Agent: {event.agentId}
                      </p>
                    )}
                  </div>
                  <span className="flex-shrink-0 text-[10px] font-mono text-slate-500 text-right">
                    {formatDateTime(event.timestamp)}
                  </span>
                </div>

                {/* Metadata for specific event types */}
                {event.type === 'root_cause_found' && incident.rootCause && (
                  <div className="mt-2 p-2 bg-amber-950/20 border border-amber-900/20 rounded text-xs font-ui text-amber-200">
                    {incident.rootCause}
                  </div>
                )}
                {event.type === 'fix_generated' && incident.fixDescription && (
                  <div className="mt-2 p-2 bg-blue-950/20 border border-blue-900/20 rounded text-xs font-ui text-blue-200">
                    {incident.fixDescription}
                  </div>
                )}
                {event.type === 'pr_created' && incident.fixPrUrl && (
                  <a
                    href={incident.fixPrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-[11px] font-mono text-[var(--color-accent)] hover:underline"
                  >
                    PR #{incident.fixPrNumber} →
                  </a>
                )}
              </div>
            </div>
          )
        })}

        {sortedEvents.length === 0 && (
          <div className="text-center py-8 text-xs text-slate-500 font-mono">
            No timeline events yet
          </div>
        )}
      </div>
    </div>
  )
}
