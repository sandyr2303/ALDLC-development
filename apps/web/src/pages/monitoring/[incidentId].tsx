import { useParams, useNavigate } from 'react-router'
import {
  ChevronLeftIcon,
  ExternalLinkIcon,
  GitHubLogoIcon,
  CheckCircledIcon,
  ClockIcon,
  BarChartIcon,
} from '@radix-ui/react-icons'
import { useIncident, useIncidentEvents, useAcknowledgeIncident, useResolveIncident } from '@/hooks/use-incidents'
import { IncidentTimeline } from '@/components/monitoring/incident-timeline'
import { StatusBadge } from '@/components/ui/status-badge'
import { CostChip } from '@/components/ui/cost-chip'
import { formatRelativeTime, formatCost, formatTokens, formatDuration } from '@/lib/format'
import type { Incident, IncidentEvent } from '@/types/api'
import clsx from 'clsx'

// ─── Mock Data ────────────────────────────────────────────────────────────────

const MOCK_INCIDENT: Incident = {
  id: 'inc_01',
  projectId: 'proj_02',
  title: 'Auth service error rate spike — JWT validation failing',
  description:
    'Error rate on /api/auth/* endpoints jumped from 0.1% to 8.3%. Affecting approximately 2,400 requests per minute. Downstream impact: payment service returning 401s for 14% of checkout flows.',
  severity: 'P1',
  status: 'fixing',
  detectedAt: new Date(Date.now() - 45 * 60000).toISOString(),
  service: 'auth-service',
  errorMessage: 'JsonWebTokenError: invalid signature',
  stackTrace: `Error: JsonWebTokenError: invalid signature
    at /app/node_modules/jsonwebtoken/verify.js:89:21
    at /app/src/auth/middleware.ts:142:12
    at Layer.handle_request (/app/node_modules/express/lib/router/layer.js:95:5)
    at next (/app/node_modules/express/lib/router/route.js:144:13)`,
  rootCause:
    'JWT signing key rotation was applied to new pods but session tokens issued by old pods are now invalid. The grace period for old tokens was not configured in the new key rotation policy deployed at 13:47 UTC.',
  fixDescription:
    'Rolling restart with backward-compatible key validation window of 5 minutes. Key rotation policy updated to include 10-minute token grace period. No data loss. Estimated downtime: 0s (rolling restart).',
  fixPrUrl: 'https://github.com/acme/auth-service/pull/203',
  fixPrNumber: 203,
  agentId: 'monitor-agent-01',
  costUsd: 0.0284,
}

const MOCK_EVENTS: IncidentEvent[] = [
  {
    id: 'ev_01',
    incidentId: 'inc_01',
    type: 'detected',
    description:
      'Error rate threshold exceeded: 8.3% (alert threshold: 2%). P1 incident automatically created. On-call notified via PagerDuty.',
    timestamp: new Date(Date.now() - 45 * 60000).toISOString(),
    agentId: 'monitor-agent-01',
  },
  {
    id: 'ev_02',
    incidentId: 'inc_01',
    type: 'investigating',
    description:
      'Agent analyzing logs, metrics, and recent deployments. Pulling last 60 minutes of auth-service logs from CloudWatch.',
    timestamp: new Date(Date.now() - 43 * 60000).toISOString(),
    agentId: 'monitor-agent-01',
  },
  {
    id: 'ev_03',
    incidentId: 'inc_01',
    type: 'root_cause_found',
    description:
      'Root cause identified: JWT signing key rotation at 13:47 UTC applied without backward-compatible grace period. Confidence: 94%.',
    timestamp: new Date(Date.now() - 38 * 60000).toISOString(),
    agentId: 'monitor-agent-01',
  },
  {
    id: 'ev_04',
    incidentId: 'inc_01',
    type: 'fix_generated',
    description:
      'Fix generated: rolling restart with backward-compatible key validation window of 5 minutes. PR #203 created. Awaiting approval.',
    timestamp: new Date(Date.now() - 32 * 60000).toISOString(),
    agentId: 'monitor-agent-01',
  },
]

// ─── Alert Data JSON Display ──────────────────────────────────────────────────

const ALERT_DATA = {
  source: 'Datadog',
  metric: 'auth_service.error_rate',
  threshold: '2%',
  current_value: '8.3%',
  duration: '3m 12s above threshold',
  environment: 'production',
  cluster: 'us-east-1-prod',
  pods_affected: 4,
  alert_id: 'ALT-29481',
  triggered_at: '2026-05-10T14:22:08Z',
  runbook: 'https://wiki.internal/runbooks/auth-service-errors',
}

// ─── Code Diff Block ──────────────────────────────────────────────────────────

const MOCK_DIFF = `diff --git a/src/auth/middleware.ts b/src/auth/middleware.ts
index 7d8a1c2..3f9e4a1 100644
--- a/src/auth/middleware.ts
+++ b/src/auth/middleware.ts
@@ -138,10 +138,18 @@ export async function verifyToken(
 ): Promise<void> {
-  const options: jwt.VerifyOptions = {
-    algorithms: ['RS256'],
-    issuer: config.jwtIssuer,
-  }
+  const options: jwt.VerifyOptions = {
+    algorithms: ['RS256'],
+    issuer: config.jwtIssuer,
+    // Allow tokens signed with previous key for 10-minute grace period
+    // after key rotation to prevent invalidating in-flight sessions.
+    clockTolerance: config.keyRotationGracePeriodSeconds ?? 600,
+  }
   try {
-    const decoded = jwt.verify(token, await getPublicKey(), options)
+    const publicKeys = await getAllPublicKeys() // returns [current, previous]
+    let decoded: jwt.JwtPayload | null = null
+    for (const key of publicKeys) {
+      try { decoded = jwt.verify(token, key, options) as jwt.JwtPayload; break }
+      catch { continue }
+    }
+    if (!decoded) throw new jwt.JsonWebTokenError('invalid signature')
     req.user = mapJwtToUser(decoded as jwt.JwtPayload)`

// ─── Helpers ──────────────────────────────────────────────────────────────────

function MetaRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between py-2 border-b border-[#1F2937] last:border-0">
      <span className="text-[10px] font-mono text-[#6B7280] uppercase tracking-wider flex-shrink-0 w-24">
        {label}
      </span>
      <span
        className={clsx(
          'text-[11px] text-right',
          mono ? 'font-mono text-[#9CA3AF]' : 'font-ui text-[#F9FAFB]',
        )}
      >
        {value}
      </span>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#6B7280] mb-3">
      {children}
    </p>
  )
}

function ConfidenceBar({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const color = pct >= 90 ? '#10B981' : pct >= 70 ? '#F59E0B' : '#EF4444'
  return (
    <div className="flex items-center gap-3 mt-2">
      <div className="flex-1 h-1.5 bg-[#1A2235] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[11px] font-mono tabular-nums" style={{ color }}>
        {pct}%
      </span>
    </div>
  )
}

// ─── Incident Detail Page ─────────────────────────────────────────────────────

export default function IncidentDetailPage() {
  const { incidentId } = useParams<{ incidentId: string }>()
  const navigate = useNavigate()
  const { data: incident } = useIncident(incidentId ?? '')
  const { data: events = [], isLoading: eventsLoading } = useIncidentEvents(incidentId ?? '')
  const acknowledge = useAcknowledgeIncident()
  const resolve = useResolveIncident()

  const inc: Incident = incident ?? { ...MOCK_INCIDENT, id: incidentId ?? 'inc_01' }
  const evs: IncidentEvent[] =
    events.length > 0 ? events : MOCK_EVENTS.map((e) => ({ ...e, incidentId: inc.id }))

  const isActive = ['open', 'investigating', 'fixing'].includes(inc.status)
  const isFixReady = inc.status === 'fixing'
  const confidenceScore = inc.rootCause ? 0.94 : 0.61

  const PRIORITY_COLORS: Record<string, { text: string; bg: string; border: string }> = {
    P0: { text: '#EF4444', bg: '#450A0A', border: '#B91C1C' },
    P1: { text: '#F97316', bg: '#431407', border: '#EA580C' },
    P2: { text: '#F59E0B', bg: '#451A03', border: '#D97706' },
    P3: { text: '#9CA3AF', bg: '#1F2937', border: '#374151' },
  }
  const pColors = PRIORITY_COLORS[inc.severity] ?? PRIORITY_COLORS.P3

  return (
    <div className="p-6 max-w-[1440px]">
      {/* ── Back ── */}
      <button
        onClick={() => navigate('/monitoring')}
        className="flex items-center gap-1.5 text-[11px] font-mono text-[#6B7280] hover:text-[#9CA3AF] transition-colors mb-5"
      >
        <ChevronLeftIcon className="w-4 h-4" />
        Production Monitoring
      </button>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* ── LEFT COLUMN (8/12) ── */}
        <div className="xl:col-span-8 space-y-4">
          {/* Incident Header */}
          <div
            className="border rounded p-5"
            style={{ background: '#111827', borderColor: pColors.border }}
          >
            <div className="flex items-center gap-2.5 flex-wrap mb-3">
              <span
                className="inline-flex items-center text-[11px] font-mono font-semibold border rounded px-2.5 py-1"
                style={{ color: pColors.text, background: pColors.bg, borderColor: pColors.border }}
              >
                {inc.severity} —{' '}
                {inc.severity === 'P0'
                  ? 'Critical'
                  : inc.severity === 'P1'
                  ? 'High'
                  : inc.severity === 'P2'
                  ? 'Medium'
                  : 'Low'}
              </span>
              <StatusBadge status={inc.status} />
              <span className="text-[10px] font-mono text-[#6B7280]">{inc.service}</span>
              {inc.agentId && (
                <span className="text-[10px] font-mono text-[#3B82F6]">{inc.agentId}</span>
              )}
            </div>

            <h1 className="text-[16px] font-ui font-semibold text-[#F9FAFB] leading-snug mb-2">
              {inc.title}
            </h1>
            <p className="text-[12px] font-ui text-[#9CA3AF] leading-relaxed">
              {inc.description}
            </p>

            <div className="flex items-center gap-4 mt-4 text-[11px] font-mono text-[#6B7280]">
              <span className="flex items-center gap-1">
                <ClockIcon className="w-3 h-3" />
                Detected {formatRelativeTime(inc.detectedAt)}
              </span>
              {inc.resolvedAt && (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircledIcon className="w-3 h-3" />
                  Resolved in{' '}
                  {formatDuration(
                    new Date(inc.resolvedAt).getTime() - new Date(inc.detectedAt).getTime(),
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Alert Data */}
          <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
            <SectionLabel>Alert Data</SectionLabel>
            <div className="bg-[#0A0F1A] border border-[#1F2937] rounded p-3 overflow-x-auto">
              <pre className="text-[11px] font-mono leading-relaxed whitespace-pre">
                {JSON.stringify(ALERT_DATA, null, 2)
                  .split('\n')
                  .map((line, i) => {
                    const colonIdx = line.indexOf(':')
                    if (colonIdx === -1)
                      return (
                        <span key={i} style={{ color: '#9CA3AF' }}>
                          {line}
                          {'\n'}
                        </span>
                      )
                    const key = line.slice(0, colonIdx + 1)
                    const val = line.slice(colonIdx + 1)
                    return (
                      <span key={i}>
                        <span style={{ color: '#60A5FA' }}>{key}</span>
                        <span style={{ color: '#F9FAFB' }}>{val}</span>
                        {'\n'}
                      </span>
                    )
                  })}
              </pre>
            </div>
          </div>

          {/* Root Cause */}
          {inc.rootCause && (
            <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
              <SectionLabel>Root Cause Analysis</SectionLabel>
              <p className="text-[12px] font-ui text-[#F9FAFB] leading-relaxed mb-3">
                {inc.rootCause}
              </p>
              <div>
                <span className="text-[10px] font-mono text-[#6B7280]">
                  Agent confidence score
                </span>
                <ConfidenceBar score={confidenceScore} />
              </div>
            </div>
          )}

          {/* Proposed Fix / Diff */}
          {inc.fixDescription && (
            <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
              <SectionLabel>Proposed Fix</SectionLabel>
              <p className="text-[12px] font-ui text-[#9CA3AF] leading-relaxed mb-4">
                {inc.fixDescription}
              </p>
              <div className="bg-[#0A0F1A] border border-[#1F2937] rounded overflow-x-auto">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[#1F2937]">
                  <span className="text-[10px] font-mono text-[#6B7280]">
                    src/auth/middleware.ts
                  </span>
                  <span className="text-[10px] font-mono text-[#6B7280]">+18 −3 lines</span>
                </div>
                <pre className="p-3 text-[11px] font-mono leading-relaxed">
                  {MOCK_DIFF.split('\n').map((line, i) => {
                    const isAdd = line.startsWith('+') && !line.startsWith('+++')
                    const isDel = line.startsWith('-') && !line.startsWith('---')
                    const isHunk = line.startsWith('@@')
                    const isMeta =
                      line.startsWith('diff') ||
                      line.startsWith('index') ||
                      line.startsWith('---') ||
                      line.startsWith('+++')
                    return (
                      <span
                        key={i}
                        className="block"
                        style={{
                          color: isAdd
                            ? '#34D399'
                            : isDel
                            ? '#F87171'
                            : isHunk
                            ? '#60A5FA'
                            : isMeta
                            ? '#4B5563'
                            : '#9CA3AF',
                          backgroundColor: isAdd
                            ? 'rgba(16,185,129,0.08)'
                            : isDel
                            ? 'rgba(239,68,68,0.08)'
                            : 'transparent',
                        }}
                      >
                        {line || ' '}
                      </span>
                    )
                  })}
                </pre>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
            <SectionLabel>Incident Timeline</SectionLabel>
            <IncidentTimeline incident={inc} events={evs} loading={eventsLoading} />
          </div>
        </div>

        {/* ── RIGHT COLUMN (4/12) ── */}
        <div className="xl:col-span-4 space-y-4">
          {/* Approve Fix CTA */}
          {isFixReady && (
            <div
              className="border rounded p-4"
              style={{ background: '#1E3A5F', borderColor: '#2563EB' }}
            >
              <p className="text-[10px] font-mono text-[#3B82F6] uppercase tracking-wider mb-2">
                Fix Ready for Deployment
              </p>
              <p className="text-[11px] font-ui text-[#9CA3AF] mb-4 leading-relaxed">
                The agent has generated and validated a fix. Review the diff and approve to deploy
                via rolling restart (zero downtime).
              </p>
              <button className="w-full py-2.5 text-[12px] font-ui font-semibold text-white bg-[#2563EB] rounded hover:bg-[#3B82F6] transition-colors">
                Approve &amp; Deploy Fix
              </button>
              <button className="w-full mt-2 py-2 text-[11px] font-mono text-[#9CA3AF] border border-[#374151] rounded hover:border-[#4B5563] transition-colors">
                Request Changes
              </button>
            </div>
          )}

          {/* Non-fix-ready actions */}
          {isActive && !isFixReady && (
            <div className="border border-[#1F2937] rounded bg-[#111827] p-4 space-y-2">
              <SectionLabel>Actions</SectionLabel>
              {inc.status === 'open' && (
                <button
                  onClick={() => acknowledge.mutateAsync(inc.id)}
                  disabled={acknowledge.isPending}
                  className="w-full py-2 text-[12px] font-ui font-medium text-white bg-[#2563EB] rounded hover:bg-[#3B82F6] disabled:opacity-50 transition-colors"
                >
                  {acknowledge.isPending ? 'Acknowledging...' : 'Acknowledge Incident'}
                </button>
              )}
              <button
                onClick={() => resolve.mutateAsync(inc.id)}
                disabled={resolve.isPending}
                className="w-full py-2 text-[12px] font-ui font-medium text-emerald-400 border border-emerald-500/30 rounded hover:bg-emerald-500/10 disabled:opacity-50 transition-colors"
              >
                {resolve.isPending ? 'Resolving...' : 'Mark as Resolved'}
              </button>
            </div>
          )}

          {/* Incident Metadata */}
          <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
            <SectionLabel>Incident Details</SectionLabel>
            <div>
              <MetaRow label="ID" value={inc.id} mono />
              <MetaRow label="Source" value="Datadog" mono />
              <MetaRow label="Service" value={inc.service} mono />
              <MetaRow label="Project" value={inc.projectId} mono />
              <MetaRow
                label="Detected"
                value={
                  new Date(inc.detectedAt).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                    timeZone: 'UTC',
                  }) + ' UTC'
                }
                mono
              />
              {inc.resolvedAt && (
                <MetaRow
                  label="Resolved"
                  value={
                    new Date(inc.resolvedAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                      timeZone: 'UTC',
                    }) + ' UTC'
                  }
                  mono
                />
              )}
            </div>
          </div>

          {/* Agent Info */}
          {inc.agentId && (
            <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
              <SectionLabel>Agent Investigation</SectionLabel>
              <div>
                <MetaRow label="Agent" value={inc.agentId} mono />
                <MetaRow label="Model" value="claude-sonnet-4-5" mono />
                <MetaRow label="Tokens" value={formatTokens(18900)} mono />
                <MetaRow label="Cost" value={formatCost(inc.costUsd)} mono />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <BarChartIcon className="w-3 h-3 text-[#6B7280]" />
                <span className="text-[10px] font-mono text-[#6B7280]">
                  3 hypotheses evaluated · 1 confirmed
                </span>
              </div>
            </div>
          )}

          {/* Links */}
          <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
            <SectionLabel>Links</SectionLabel>
            <div className="space-y-2.5">
              {inc.fixPrUrl && (
                <a
                  href={inc.fixPrUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 text-[11px] font-mono text-[#3B82F6] hover:text-[#60A5FA] transition-colors group"
                >
                  <GitHubLogoIcon className="w-3.5 h-3.5" />
                  Fix PR #{inc.fixPrNumber}
                  <ExternalLinkIcon className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              )}
              <a
                href="https://app.datadoghq.com/incidents"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-[11px] font-mono text-[#6B7280] hover:text-[#9CA3AF] transition-colors group"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
                Datadog Dashboard
                <ExternalLinkIcon className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              </a>
              <a
                href="https://wiki.internal/runbooks/auth-service-errors"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-[11px] font-mono text-[#6B7280] hover:text-[#9CA3AF] transition-colors group"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
                Runbook
                <ExternalLinkIcon className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              </a>
            </div>
          </div>

          {/* Cost Summary */}
          {inc.costUsd > 0 && (
            <div className="border border-[#1F2937] rounded bg-[#111827] p-4">
              <SectionLabel>Agent Cost</SectionLabel>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-ui text-[#9CA3AF]">Total inference cost</span>
                <CostChip costUsd={inc.costUsd} size="md" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
