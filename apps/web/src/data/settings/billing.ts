// Credits-based billing mock data — swap for real Anthropic API + Stripe responses

export interface ModelTier {
  id: string
  label: string
  creditsPerK: number    // credits consumed per 1k tokens
  usdPerM: number        // USD per 1M tokens (for reference)
  speed: string
  color: string
  badge: string
}

export interface PhaseUsage {
  id: string
  label: string
  model: string
  inputTokens: number
  outputTokens: number
  credits: number
  color: string
}

export interface CreditPack {
  id: string
  credits: number
  price: number          // USD
  perCredit: number      // USD / credit
  highlight?: boolean
}

export interface Transaction {
  id: string
  type: 'topup' | 'usage'
  date: string
  description: string
  credits: number        // positive = added, negative = consumed
  balance: number        // running balance after this tx
}

// ── Balance ───────────────────────────────────────────────────────────────────
export const CREDIT_BALANCE = {
  available: 8_420,
  reserved: 340,         // in-flight builds holding credits
  totalPurchased: 50_000,
  totalConsumed: 41_580,
  lastTopUp: '2026-04-15',
}

// ── Burn rate (rolling 7-day average) ────────────────────────────────────────
export const BURN_RATE = {
  creditsPerBuild: 166,
  buildsPerDay: 12,
  creditsPerDay: 1_992,
  daysRemaining: 4.2,    // at current burn rate
}

// ── Model pricing ─────────────────────────────────────────────────────────────
export const MODEL_TIERS: ModelTier[] = [
  {
    id: 'claude-haiku-4-5',
    label: 'Claude Haiku 4.5',
    creditsPerK: 0.8,
    usdPerM: 0.80,
    speed: 'Fastest',
    color: '#06b6d4',
    badge: 'Fast',
  },
  {
    id: 'claude-sonnet-4-6',
    label: 'Claude Sonnet 4.6',
    creditsPerK: 3.0,
    usdPerM: 3.00,
    speed: 'Balanced',
    color: '#3b82f6',
    badge: 'Default',
  },
  {
    id: 'claude-opus-4-7',
    label: 'Claude Opus 4.7',
    creditsPerK: 15.0,
    usdPerM: 15.00,
    speed: 'Most capable',
    color: '#a855f7',
    badge: 'Powerful',
  },
]

// ── Last build — per-phase credit breakdown ───────────────────────────────────
export const LAST_BUILD_PHASES: PhaseUsage[] = [
  {
    id: 'spec',      label: 'Spec Analyst',  model: 'claude-haiku-4-5',
    inputTokens: 3_200,  outputTokens: 1_800, credits: 4,    color: '#06b6d4',
  },
  {
    id: 'arch',      label: 'Architect',     model: 'claude-sonnet-4-6',
    inputTokens: 5_400,  outputTokens: 3_100, credits: 25,   color: '#3b82f6',
  },
  {
    id: 'code',      label: 'Code Agent',    model: 'claude-sonnet-4-6',
    inputTokens: 18_000, outputTokens: 9_200, credits: 82,   color: '#3b82f6',
  },
  {
    id: 'tests',     label: 'Test Writer',   model: 'claude-haiku-4-5',
    inputTokens: 8_500,  outputTokens: 4_300, credits: 10,   color: '#06b6d4',
  },
  {
    id: 'security',  label: 'Security Gate', model: 'claude-opus-4-7',
    inputTokens: 2_800,  outputTokens: 1_200, credits: 60,   color: '#a855f7',
  },
  {
    id: 'pr',        label: 'PR Author',     model: 'claude-haiku-4-5',
    inputTokens: 2_100,  outputTokens: 900,  credits: 2,    color: '#06b6d4',
  },
]

// ── Credit packs ──────────────────────────────────────────────────────────────
export const CREDIT_PACKS: CreditPack[] = [
  { id: 'pack-10k',  credits: 10_000,  price: 10,  perCredit: 0.001 },
  { id: 'pack-50k',  credits: 50_000,  price: 45,  perCredit: 0.0009, highlight: true },
  { id: 'pack-200k', credits: 200_000, price: 160, perCredit: 0.0008 },
]

// ── Transaction history ───────────────────────────────────────────────────────
export const TRANSACTIONS: Transaction[] = [
  { id: 'tx-017', type: 'usage',  date: '2026-05-10', description: 'Build #2841 — Payment flow retry', credits: -166, balance: 8_420 },
  { id: 'tx-016', type: 'usage',  date: '2026-05-10', description: 'Build #2840 — Auth middleware',    credits: -143, balance: 8_586 },
  { id: 'tx-015', type: 'usage',  date: '2026-05-09', description: 'Build #2839 — Dashboard widgets',  credits: -198, balance: 8_729 },
  { id: 'tx-014', type: 'usage',  date: '2026-05-09', description: 'Build #2838 — Mobile nav fix',     credits: -89,  balance: 8_927 },
  { id: 'tx-013', type: 'topup',  date: '2026-04-15', description: 'Top-up — 50K credit pack',         credits: 50_000, balance: 9_016 },
  { id: 'tx-012', type: 'usage',  date: '2026-04-14', description: 'Build #2802 — API rate limiter',   credits: -211, balance: -40_984 + 50_000 },
  { id: 'tx-011', type: 'usage',  date: '2026-04-13', description: 'Build #2795 — SSO integration',    credits: -324, balance: -41_195 + 50_000 },
]
