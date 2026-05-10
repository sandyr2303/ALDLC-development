/**
 * CostChip — mono-font cost display with threshold-based coloring.
 *
 * Color tiers:
 *   < $0.01  → tertiary (#6B7280)
 *   < $0.10  → secondary (#9CA3AF)
 *   < $1.00  → primary  (#D1D5DB)
 *   < $10.00 → amber    (#FCD34D)
 *   ≥ $10.00 → red      (#FCA5A5)
 *
 * Precision tiers:
 *   < $0.01   → 4 decimal places
 *   < $0.10   → 3 decimal places
 *   < $10.00  → 2 decimal places
 *   ≥ $10.00  → 1 decimal place
 */

function getCostColor(cost: number): string {
  if (cost < 0.01) return '#6B7280'  // tertiary
  if (cost < 0.1)  return '#9CA3AF'  // secondary
  if (cost < 1)    return '#D1D5DB'  // primary
  if (cost < 10)   return '#FCD34D'  // amber
  return '#FCA5A5'                    // red
}

function formatCostPrecise(cost: number): string {
  if (cost === 0)   return '$0.0000'
  if (cost < 0.01)  return `$${cost.toFixed(4)}`
  if (cost < 0.1)   return `$${cost.toFixed(3)}`
  if (cost < 10)    return `$${cost.toFixed(2)}`
  return `$${cost.toFixed(1)}+`
}

// ── CostChip ──────────────────────────────────────────────────────────────────

interface CostChipProps {
  costUsd: number
  className?: string
  showIcon?: boolean
  size?: 'xs' | 'sm' | 'md'
}

export function CostChip({ costUsd, className, size = 'sm' }: CostChipProps) {
  const color = getCostColor(costUsd)
  const text = formatCostPrecise(costUsd)
  const fontSize =
    size === 'xs' ? '10px' : size === 'sm' ? '11px' : '13px'

  return (
    <span
      className={className}
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize,
        color,
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '0.01em',
      }}
    >
      {text}
    </span>
  )
}

// ── CostBadge — bordered pill ─────────────────────────────────────────────────

interface CostBadgeProps {
  costUsd: number
  className?: string
}

export function CostBadge({ costUsd, className }: CostBadgeProps) {
  const color = getCostColor(costUsd)
  const text = formatCostPrecise(costUsd)

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        fontFamily: 'var(--font-mono)',
        fontSize: '10px',
        fontVariantNumeric: 'tabular-nums',
        color,
        backgroundColor: '#111827',
        border: '1px solid #1F2937',
        borderRadius: '3px',
        padding: '2px 6px',
        letterSpacing: '0.01em',
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </span>
  )
}
