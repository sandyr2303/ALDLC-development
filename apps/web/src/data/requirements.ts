// Requirements page data — swap these arrays/records for real API responses when integrating

// ── Types ──────────────────────────────────────────────────────────────────────

export type SpecStatus = 'draft' | 'approved' | 'rejected'

export interface Source {
  id: string; name: string; icon: string
  status: 'connected' | 'auth_error' | 'disconnected'
  count: number; lastSync: string; enabled: boolean
  tools: string[]
}

export interface Alternative {
  title: string; summary: string
  pros: string[]; cons: string[]
  code?: string
}

export interface Cluster {
  id: number; title: string; count: number; sources: string; conf: number
  x: number; y: number; r: number
}

export interface SpecItem {
  id: number; title: string; status: SpecStatus; jiraKey?: string
  problemStatement: string; proposedSolution: string
  acceptanceCriteria: string[]; openQuestions: string[]
  signals: number; conf: number
  proposedCode?: string
  alternatives?: Alternative[]
  chosenReason?: string
}

export interface KanbanCard {
  id: string; title: string; meta?: string
  tone?: 'ok' | 'warn' | 'info'; pulse?: boolean; ghost?: boolean
  specId?: number
  content?: string
  sourceIcon?: string
}

export interface KanbanCol {
  id: string; header: string; sub: string; cards: KanbanCard[]
}

// ── Data ───────────────────────────────────────────────────────────────────────

export const INITIAL_SOURCES: Source[] = [
  { id: 'slack',  name: 'Slack',         icon: '💬', status: 'connected',  count: 247, lastSync: '2m ago',   enabled: true,  tools: ['read_channels', 'send_message', 'search', 'list_users'] },
  { id: 'jira',   name: 'Jira',          icon: '🎯', status: 'connected',  count: 34,  lastSync: '5m ago',   enabled: true,  tools: ['list_issues', 'create_issue', 'update_issue'] },
  { id: 'notion', name: 'Notion',        icon: '📄', status: 'connected',  count: 12,  lastSync: '1h ago',   enabled: true,  tools: ['read_page', 'search_pages', 'list_databases'] },
  { id: 'github', name: 'GitHub Issues', icon: '🐙', status: 'connected',  count: 8,   lastSync: '15m ago',  enabled: true,  tools: ['list_issues', 'get_issue', 'list_comments', 'search_issues'] },
  { id: 'gong',   name: 'Gong',          icon: '📞', status: 'auth_error', count: 0,   lastSync: 'auth req', enabled: false, tools: ['list_calls', 'get_transcript'] },
  { id: 'gmail',  name: 'Gmail',         icon: '📧', status: 'connected',  count: 23,  lastSync: '30m ago',  enabled: true,  tools: ['list_threads', 'read_thread', 'search_messages'] },
]

export const INITIAL_CLUSTERS: Cluster[] = [
  { id: 0, title: 'Payment Flow Issues', count: 18, sources: 'Slack(12) · Jira(4) · Gong(2)', conf: 87, x: 50, y: 70, r: 65 },
  { id: 1, title: 'Mobile Performance',  count: 11, sources: 'Jira(8) · GitHub(3)',            conf: 72, x: 80, y: 25, r: 50 },
  { id: 2, title: '2FA / Auth Requests', count: 9,  sources: 'Slack(7) · Notion(2)',           conf: 81, x: 50, y: 25, r: 45 },
  { id: 3, title: 'API Rate Limiting',   count: 7,  sources: 'Jira(5) · GitHub(2)',            conf: 68, x: 20, y: 70, r: 38 },
  { id: 4, title: 'Dashboard Export',    count: 4,  sources: 'Slack(3) · Jira(1)',             conf: 74, x: 80, y: 70, r: 28 },
  { id: 5, title: 'Onboarding Flow',     count: 3,  sources: 'Gong(3)',                        conf: 61, x: 20, y: 25, r: 22 },
]

export const INITIAL_SPECS: SpecItem[] = [
  {
    id: 0, title: 'Payment Flow Issues', status: 'draft', signals: 18, conf: 87,
    problemStatement: 'Users experiencing payment failures on retry. 12 Slack threads from CX teams reference the issue. 4 Jira tickets (P1/P2) open. 2 Gong call recordings include customer complaints about checkout failure.',
    proposedSolution: 'Implement exponential backoff retry logic for failed payments — max 3 retries — with user-facing status updates.',
    proposedCode: `async function retryPayment(
  orderId: string,
  idempotencyKey: string,
  attempt = 0
): Promise<PaymentResult> {
  const MAX_ATTEMPTS = 3
  const delay = Math.min(1000 * Math.pow(2, attempt), 10_000)

  try {
    return await stripe.paymentIntents.confirm(orderId, {
      idempotencyKey: \`\${idempotencyKey}-attempt-\${attempt}\`,
    })
  } catch (err: unknown) {
    if (attempt >= MAX_ATTEMPTS) throw err
    await new Promise(res => setTimeout(res, delay))
    return retryPayment(orderId, idempotencyKey, attempt + 1)
  }
}`,
    alternatives: [
      {
        title: 'Option A — Exponential backoff (chosen)',
        summary: 'Server-side retry with capped exponential delay (1s → 2s → 4s, max 10s). Deduplication via Stripe idempotency key per attempt.',
        pros: [
          'Immediate in-session user feedback ("Retrying…")',
          'Zero duplicate charges via per-attempt idempotency key',
          'No infrastructure changes — runs in existing payment service',
          'Simple to test, easy to reason about failure paths',
        ],
        cons: [
          'Server thread held open during wait periods',
          'Max ~17s total window may fail on very slow card networks',
        ],
        code: `// Delay schedule: 1s → 2s → 4s (capped at 10s)
const delay = Math.min(1000 * Math.pow(2, attempt), 10_000)
// Idempotency per attempt prevents duplicate charges
idempotencyKey: \`\${key}-attempt-\${attempt}\``,
      },
      {
        title: 'Option B — Client-side localStorage retry queue',
        summary: 'Browser stores failed payment intent ID in localStorage and retries on next page load or tab focus.',
        pros: [
          'Zero server changes required',
          'Survives page refresh — retry picks up where it left off',
          'Works in offline / poor-connectivity scenarios',
        ],
        cons: [
          'No server-side dedup — high risk of duplicate charges if multiple tabs open',
          'Queue lost on storage clear or private browsing',
          'No real-time status feedback while payment is in flight',
          'Cannot guarantee retry before session token expires',
        ],
      },
      {
        title: 'Option C — Async queue (SQS / BullMQ)',
        summary: 'Payment attempts published to a queue; dedicated worker processes retries fully decoupled from the request thread.',
        pros: [
          'Infinitely retryable with dead-letter queue for failed payments',
          'No thread blocking — request returns immediately',
          'Easy observability: queue depth, processing time, DLQ counts',
          'Handles burst traffic gracefully via queue backpressure',
        ],
        cons: [
          'No immediate confirmation UX — user must wait for webhook callback',
          'Requires queue infrastructure (SQS or Redis + BullMQ) to be set up',
          'More complex end-to-end testing across distributed components',
          'Webhook delivery failures need their own retry + alerting',
        ],
      },
    ],
    chosenReason: "Option A (exponential backoff) was selected because it provides immediate in-session feedback within the same checkout flow, uses Stripe's built-in idempotency key mechanism to prevent duplicate charges, and requires no new infrastructure. Option B was ruled out due to the unacceptable duplicate-charge risk from multi-tab scenarios. Option C was ruled out because the deferred confirmation UX (waiting for a webhook) would significantly degrade checkout conversion — customers expect synchronous payment confirmation.",
    acceptanceCriteria: [
      'Payment retry up to 3× with exponential backoff',
      "User sees 'Retrying…' status, not error page",
      'Failed retry logged to Datadog w/ customer_id + order_id',
      'Retry logic does NOT trigger duplicate charges',
    ],
    openQuestions: [
      '? Max acceptable retry window? (2s / 5s / 10s?)',
      '? Should retry apply to all payment methods or card-only?',
    ],
  },
  {
    id: 1, title: 'Mobile Performance', status: 'draft', signals: 11, conf: 72,
    problemStatement: 'Mobile users report slow initial load times (avg 6.2s TTI on 4G) and janky scrolling in the product listing page. 8 Jira tickets track specific performance regressions.',
    proposedSolution: 'Code-split analytics SDK into a deferred chunk, implement virtual scrolling for product lists exceeding 50 items.',
    acceptanceCriteria: [
      'TTI on Moto G5 < 3s for product listing page',
      'Analytics SDK loaded deferred — not in critical path',
      'Product list with 200+ items uses virtual scrolling',
      'Lighthouse performance score ≥ 85 on mobile preset',
    ],
    openQuestions: [
      '? Which analytics events are required on initial load vs. deferred?',
      '? Do we have a budget for a performance monitoring tool?',
    ],
  },
  {
    id: 2, title: '2FA / Auth Requests', status: 'draft', signals: 9, conf: 81,
    problemStatement: 'Multiple stakeholders requested two-factor authentication for checkout. 7 Slack messages from security and product channels reference this.',
    proposedSolution: 'Add optional TOTP-based 2FA prompt during checkout for high-value orders (>$500) or when the shipping address differs from the account address.',
    acceptanceCriteria: [
      '2FA prompt triggered for orders > $500 or new shipping address',
      'Existing TOTP infrastructure reused — no new authenticator app required',
      'Device trust persists for 30 days via secure httpOnly cookie',
      'Fallback to email OTP if authenticator app unavailable',
    ],
    openQuestions: [
      '? What is the exact threshold for "high-value" order?',
      '? Should 2FA be mandatory or opt-in for standard users?',
    ],
  },
  {
    id: 3, title: 'API Rate Limiting', status: 'draft', signals: 7, conf: 68,
    problemStatement: 'Public API endpoints have no rate limiting, enabling abuse. 5 Jira tickets track abuse incidents.',
    proposedSolution: 'Implement Redis sliding-window rate limiting: 1000 req/min per IP (unauth), 5000 req/min per auth token.',
    acceptanceCriteria: [
      'Rate limit: 1000 req/min per IP (unauthenticated)',
      'Rate limit: 5000 req/min per auth token (authenticated)',
      '429 response with Retry-After and X-RateLimit-Remaining headers',
      'Internal service calls bypass rate limiting via X-Internal-Key header',
    ],
    openQuestions: [
      '? Should rate limits be configurable per endpoint or global only?',
      '? What is the burst allowance?',
    ],
  },
  {
    id: 4, title: 'Dashboard Export', status: 'draft', signals: 4, conf: 74,
    problemStatement: 'Users cannot export dashboard data for offline reporting. 3 Slack messages from customer success and 1 Jira ticket request CSV and Excel export.',
    proposedSolution: 'Add Export CSV and Export XLSX buttons to all DataTable components using the existing SheetJS dependency.',
    acceptanceCriteria: [
      'Export CSV and Export XLSX available on all DataTable instances',
      'Export respects current filter and sort state',
      'File names include table name + timestamp',
      'Export of 10,000+ rows completes in < 3s',
    ],
    openQuestions: [
      '? Should export include hidden columns or only visible ones?',
      '? Do we need server-side export for datasets > 100K rows?',
    ],
  },
  {
    id: 5, title: 'Onboarding Flow', status: 'draft', signals: 3, conf: 61,
    problemStatement: 'Trial users struggle with the initial setup flow. 3 Gong recordings show customer confusion about connecting their first data source.',
    proposedSolution: 'Redesign the onboarding wizard to include an interactive product tour, pre-populated demo project, and a checklist-based "Quick Win" flow.',
    acceptanceCriteria: [
      'Interactive product tour covers: Dashboard, Requirements, Build Loop, Monitoring',
      'Demo project pre-loaded for all new accounts (deletable, non-billable)',
      'Quick Win checklist: Connect source → Review spec → Approve build → Merge PR',
      'Onboarding completion tracked via analytics event',
    ],
    openQuestions: [
      '? Should the demo project run real agent tasks or use pre-recorded responses?',
      '? What is the target activation metric (time to first approved PR)?',
    ],
  },
]

export const INITIAL_KANBAN: KanbanCol[] = [
  {
    id: 'intake', header: 'INTAKE', sub: 'raw signals',
    cards: [
      {
        id: 'k-i1', title: '#slack-cx · checkout fail', meta: '2m', sourceIcon: '💬',
        content: '"Payment keeps failing at checkout — third time this week. Acme Corp and 3 other enterprise accounts all reported this in the last hour. CX is getting escalations."',
      },
      {
        id: 'k-i2', title: 'JIRA-441 · retry hangs', meta: '5m', sourceIcon: '🎯',
        content: '[P1] Payment retry hangs indefinitely on 3DS challenge flow. Affects ~12% of card payments. Client receives no error — spinner runs forever. No timeout implemented.',
      },
      {
        id: 'k-i3', title: 'gong call · acme co', meta: '12m', sourceIcon: '📞',
        content: "Customer (Acme): \"We've had 4 failed checkouts this week. Our finance team is losing confidence. If this isn't fixed by Friday we're escalating to your leadership.\"",
      },
      {
        id: 'k-i4', title: 'GH #218 · iOS slow', meta: '1h', sourceIcon: '🐙',
        content: 'Product list lags on low-end Android after v3.4 deploy. Lighthouse perf score dropped 88→61. TTI > 6s on 4G. Scroll jank visible on Moto G5. Analytics SDK is in critical path.',
      },
      { id: 'k-i5', title: '+ 243 more signals…', ghost: true },
    ],
  },
  {
    id: 'clustered', header: 'CLUSTERED', sub: 'themes detected',
    cards: [
      {
        id: 'k-c1', title: 'Payment Flow', meta: '18 sigs · 87%', specId: 0, sourceIcon: '💬',
        content: 'Slack(12) · Jira(4) · Gong(2). Recurring theme: retry failures + duplicate charge risk. Root cause points to missing timeout + no idempotency key on retries.',
      },
      {
        id: 'k-c2', title: 'Mobile Perf', meta: '11 sigs · 72%', specId: 1, sourceIcon: '🎯',
        content: 'Jira(8) · GitHub(3). Core issue: slow TTI and scroll jank on low-end devices after analytics SDK moved to critical path. Performance budget exceeded.',
      },
      {
        id: 'k-c3', title: '2FA / Auth', meta: '9 sigs · 81%', specId: 2, sourceIcon: '💬',
        content: 'Slack(7) · Notion(2). Enterprise compliance requirement. Security team flagging high-value order exposure. Competitor launched TOTP checkout last week.',
      },
      {
        id: 'k-c4', title: 'Rate Limiting', meta: '7 sigs · 68%', specId: 3, sourceIcon: '🎯',
        content: 'Jira(5) · GitHub(2). Bot scraper consuming 40% of API capacity. Public endpoints unprotected. No Retry-After header on 429 responses.',
      },
      { id: 'k-c5', title: '+2 more…', ghost: true },
    ],
  },
  {
    id: 'draft', header: 'DRAFT SPEC', sub: 'awaiting review',
    cards: [
      {
        id: 'k-d1', title: 'Payment retry logic', meta: '87% conf', tone: 'warn', specId: 0,
        content: 'Exponential backoff · max 3 retries (1s→2s→4s) · Stripe idempotency key per attempt · user sees "Retrying…" status. Est. effort: 2 days. Open Q: retry window & card-only scope.',
      },
      {
        id: 'k-d2', title: '2FA on checkout', meta: '81% conf', tone: 'warn', specId: 2,
        content: 'TOTP-based 2FA for orders >$500 or new shipping address. Reuse existing TOTP infra. 30-day device trust via httpOnly cookie. Fallback: email OTP. Est. effort: 3 days.',
      },
    ],
  },
  {
    id: 'approved', header: 'APPROVED', sub: 'tickets created',
    cards: [
      {
        id: 'k-a1', title: 'API rate limit · JIRA-512', meta: 'today', tone: 'ok',
        content: 'Redis sliding-window: 1000 req/min (unauth), 5000 req/min (auth). 429 with Retry-After + X-RateLimit-Remaining headers. Internal services bypass via X-Internal-Key.',
      },
      {
        id: 'k-a2', title: 'Dashboard export · JIRA-510', meta: '1d', tone: 'ok',
        content: 'CSV + XLSX export on all DataTable instances via SheetJS (already a dep). Respects active filter/sort state. Filename: {table}-{timestamp}. 10K rows < 3s target.',
      },
      {
        id: 'k-a3', title: 'Email MJML · JIRA-505', meta: '2d', tone: 'ok',
        content: 'Migrate 12 legacy HTML email templates to MJML for cross-client compatibility. Outlook 2016, Gmail, Apple Mail coverage. Assigned to @frontend-team. Design tokens carried over.',
      },
    ],
  },
  {
    id: 'build', header: 'IN BUILD', sub: 'agents working',
    cards: [
      {
        id: 'k-b1', title: 'Email MJML refactor', meta: 'PR #246', tone: 'info', pulse: true,
        content: '8/12 templates converted. PR #246 open — 3 review comments pending. SAST scan passed. CI green. Remaining: order-confirmation, password-reset, trial-expiry.',
      },
    ],
  },
]

// [from-id, to-id, relationship-label] — bezier curves rendered at runtime
export const MAP_CONNECTIONS: [number, number, string][] = [
  [0, 2, 'requires auth'],
  [2, 3, 'token limits'],
  [2, 5, 'first login'],
  [1, 4, 'perf shared'],
  [4, 0, 'checkout perf'],
]

export const SCAN_DESCRIPTIONS: Record<string, string> = {
  slack: 'channels', jira: 'tickets', notion: 'pages',
  github: 'issues', gmail: 'threads', gong: 'call recordings',
}
