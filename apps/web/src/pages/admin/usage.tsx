import { useQuery } from '@tanstack/react-query'
import { adminApi, orgApi } from '@/lib/api'
import { formatCost, formatPercent } from '@/lib/format'
import clsx from 'clsx'

export default function UsagePage() {
  const { data: org } = useQuery({
    queryKey: ['org'],
    queryFn: () => orgApi.getCurrent(),
    placeholderData: {
      id: 'org_01',
      name: 'Acme Corp',
      slug: 'acme',
      plan: 'enterprise' as const,
      creditBalance: 4820.5,
      seatCount: 12,
    },
  })

  const { data: usage } = useQuery({
    queryKey: ['admin-usage'],
    queryFn: () => adminApi.getUsage(),
    placeholderData: {
      seats: 8,
      creditsUsed: 1179.5,
      creditsTotal: 6000,
    },
  })

  const creditsUsedPct = usage ? (usage.creditsUsed / usage.creditsTotal) * 100 : 0
  const seatsPct = org && usage ? (usage.seats / org.seatCount) * 100 : 0

  const planFeatures = [
    { label: 'Projects', value: 'Unlimited' },
    { label: 'Active Agents', value: 'Unlimited' },
    { label: 'Agent Models', value: 'All Claude models' },
    { label: 'Priority Queue', value: 'Yes' },
    { label: 'SSO', value: 'Yes' },
    { label: 'Audit Log', value: '365 days' },
    { label: 'SLA', value: '99.9%' },
    { label: 'Support', value: 'Dedicated CSM' },
  ]

  const usageHistory = [
    { month: 'Dec 2024', costUsd: 92.40 },
    { month: 'Jan 2025', costUsd: 118.60 },
    { month: 'Feb 2025', costUsd: 134.20 },
    { month: 'Mar 2025', costUsd: 156.80 },
    { month: 'Apr 2025', costUsd: 148.60 },
  ]
  const maxHistory = Math.max(...usageHistory.map((h) => h.costUsd))

  return (
    <div className="p-6 space-y-6 max-w-[1000px]">
      <div>
        <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)]">
          Usage & Credits
        </h1>
        <p className="text-xs font-mono text-slate-500 mt-0.5">
          {org?.name} · {org?.plan} plan
        </p>
      </div>

      {/* Plan + usage */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Plan */}
        <div className="border border-[var(--color-accent)]/30 rounded bg-[var(--color-surface)] p-4">
          <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Current Plan
          </p>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-lg font-mono font-semibold text-[var(--color-text-primary)] capitalize">
              {org?.plan}
            </span>
            <span className="text-[10px] font-mono text-[var(--color-accent)] bg-blue-500/10 border border-[var(--color-accent)]/30 rounded px-1.5 py-0.5">
              Active
            </span>
          </div>
          <div className="space-y-1.5">
            {planFeatures.map((f) => (
              <div key={f.label} className="flex items-center justify-between text-[11px]">
                <span className="font-ui text-slate-500">{f.label}</span>
                <span className="font-mono text-[var(--color-text-secondary)]">{f.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Credits */}
        <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
          <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Credits
          </p>
          <p className="text-2xl font-mono font-semibold text-[var(--color-text-primary)] mb-1">
            {formatCost(org?.creditBalance ?? 0)}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mb-3">remaining balance</p>

          <div className="space-y-2">
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>Used this period</span>
              <span>{formatCost(usage?.creditsUsed ?? 0)}</span>
            </div>
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
              <div
                className={clsx(
                  'h-full rounded-full',
                  creditsUsedPct > 80 ? 'bg-red-500' : creditsUsedPct > 60 ? 'bg-amber-500' : 'bg-[var(--color-accent)]',
                )}
                style={{ width: `${creditsUsedPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>{formatPercent(usage?.creditsUsed ?? 0, usage?.creditsTotal ?? 1)} used</span>
              <span>of {formatCost(usage?.creditsTotal ?? 0)}</span>
            </div>
          </div>

          <button className="mt-4 w-full py-2 text-xs font-ui font-medium text-white bg-[var(--color-accent)] rounded hover:bg-blue-500 transition-colors">
            Add Credits
          </button>
        </div>

        {/* Seats */}
        <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
          <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Seats
          </p>
          <p className="text-2xl font-mono font-semibold text-[var(--color-text-primary)] mb-1">
            {usage?.seats ?? 0} / {org?.seatCount ?? 0}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mb-3">active seats</p>

          <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-2">
            <div
              className={clsx(
                'h-full rounded-full',
                seatsPct > 90 ? 'bg-amber-500' : 'bg-emerald-500',
              )}
              style={{ width: `${seatsPct}%` }}
            />
          </div>
          <p className="text-[11px] font-mono text-slate-500">
            {(org?.seatCount ?? 0) - (usage?.seats ?? 0)} seats available
          </p>

          <button className="mt-4 w-full py-2 text-xs font-ui font-medium text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors">
            Manage Members
          </button>
        </div>
      </div>

      {/* Monthly spend history */}
      <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
        <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
          Monthly Spend
        </p>
        <div className="flex items-end gap-3 h-32">
          {usageHistory.map((h) => {
            const pct = (h.costUsd / maxHistory) * 100
            return (
              <div key={h.month} className="flex flex-col items-center gap-1 flex-1">
                <span className="text-[10px] font-mono text-[var(--color-text-secondary)]">
                  {formatCost(h.costUsd)}
                </span>
                <div className="w-full flex items-end justify-center">
                  <div
                    className="w-full bg-[var(--color-accent)]/70 rounded-t min-h-[4px] transition-all"
                    style={{ height: `${pct}%`, maxHeight: '80px' }}
                  />
                </div>
                <span className="text-[9px] font-mono text-slate-500">{h.month.split(' ')[0]}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Billing */}
      <div className="border border-[var(--color-border)] rounded bg-[var(--color-surface)] p-4">
        <p className="text-[10px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
          Billing
        </p>
        <div className="space-y-2 text-xs font-ui">
          <div className="flex justify-between">
            <span className="text-slate-500">Billing period</span>
            <span className="text-[var(--color-text-primary)]">Monthly (1st of month)</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Payment method</span>
            <span className="text-[var(--color-text-primary)]">Visa ending in 4242</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Next billing date</span>
            <span className="text-[var(--color-text-primary)]">Jun 1, 2025</span>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button className="px-3 py-1.5 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors">
            Update Payment
          </button>
          <button className="px-3 py-1.5 text-xs font-ui text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors">
            Download Invoices
          </button>
        </div>
      </div>
    </div>
  )
}
