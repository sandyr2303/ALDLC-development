import { useState } from 'react'
import { motion } from 'framer-motion'
import { Coins, TrendingDown, Zap, ExternalLink, Check, AlertTriangle, Plus } from 'lucide-react'
import { SettingsShell } from '@/components/settings/settings-shell'
import {
  CREDIT_BALANCE, BURN_RATE, MODEL_TIERS, LAST_BUILD_PHASES, CREDIT_PACKS, TRANSACTIONS,
} from '@/data/settings/billing'

const CARD    = 'var(--bg-elevated)'
const SURFACE = 'var(--bg-secondary)'
const B1      = 'var(--border-subtle)'
const B2      = 'var(--border-default)'
const T1      = 'var(--text-primary)'
const T2      = 'var(--text-secondary)'
const T3      = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const RED     = 'var(--error)'
const AMBER   = 'var(--warning)'
const PURPLE  = '#a855f7'
const MONO    = 'var(--font-mono)'
const HAND    = 'var(--font-display)'
const SANS    = 'var(--font-ui)'

function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString()
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Radial progress ring
function CreditRing({ pct }: { pct: number }) {
  const r = 44; const circ = 2 * Math.PI * r
  const color = pct < 20 ? RED : pct < 40 ? AMBER : BLUE
  return (
    <svg width={100} height={100} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={50} cy={50} r={r} fill="none" stroke={B2} strokeWidth={8} />
      <motion.circle
        cx={50} cy={50} r={r} fill="none" stroke={color} strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: circ * (1 - pct / 100) }}
        transition={{ duration: 1.0, ease: 'easeOut' }}
      />
    </svg>
  )
}

export default function BillingPage() {
  const [tab, setTab] = useState<'overview' | 'models' | 'topup'>('overview')
  const [purchasing, setPurchasing] = useState<string | null>(null)

  const availPct = Math.round((CREDIT_BALANCE.available / CREDIT_BALANCE.totalPurchased) * 100)
  const lastBuildTotal = LAST_BUILD_PHASES.reduce((s, p) => s + p.credits, 0)

  function handlePurchase(id: string) {
    setPurchasing(id)
    setTimeout(() => setPurchasing(null), 1800)
  }

  return (
    <SettingsShell
      title="Credits"
      subtitle="Pay-per-use AI credits — buy packs, track spend by phase and model."
    >
      {/* Tab bar */}
      <div style={{
        display: 'flex', gap: 2, marginBottom: 24,
        background: SURFACE, borderRadius: 8, padding: 4, width: 'fit-content',
      }}>
        {(['overview', 'models', 'topup'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '6px 16px', borderRadius: 6, border: 'none', cursor: 'pointer',
            background: tab === t ? CARD : 'transparent',
            color: tab === t ? T1 : T3,
            fontWeight: tab === t ? 600 : 400,
            fontSize: 13, fontFamily: SANS,
            boxShadow: tab === t ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            transition: 'all 0.14s',
          }}>
            {{ overview: 'Overview', models: 'Model pricing', topup: 'Buy credits' }[t]}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW ── */}
      {tab === 'overview' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>

          {/* Balance card */}
          <div style={{
            background: availPct < 20
              ? `linear-gradient(135deg, ${RED}18, ${RED}06)`
              : `linear-gradient(135deg, ${BLUE}18, ${BLUE}06)`,
            border: `1px solid ${availPct < 20 ? RED + '40' : BLUE + '40'}`,
            borderRadius: 14, padding: '22px 28px', marginBottom: 20,
            display: 'flex', alignItems: 'center', gap: 28,
          }}>
            {/* Ring */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <CreditRing pct={availPct} />
              <div style={{
                position: 'absolute', inset: 0, display: 'flex',
                flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              }}>
                <Coins size={14} color={availPct < 20 ? RED : BLUE} />
                <div style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: availPct < 20 ? RED : T1 }}>
                  {availPct}%
                </div>
              </div>
            </div>

            {/* Numbers */}
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: HAND, fontSize: 13, fontWeight: 700, color: T3, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Available credits
              </div>
              <div style={{ fontFamily: MONO, fontSize: 32, fontWeight: 800, color: T1, lineHeight: 1 }}>
                {fmt(CREDIT_BALANCE.available)}
              </div>
              <div style={{ fontFamily: MONO, fontSize: 11, color: T3, marginTop: 4 }}>
                {fmt(CREDIT_BALANCE.reserved)} reserved · {fmt(CREDIT_BALANCE.totalConsumed)} used lifetime
              </div>
              {availPct < 20 && (
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8,
                  background: `${RED}18`, border: `1px solid ${RED}40`, borderRadius: 6,
                  padding: '4px 10px', fontFamily: MONO, fontSize: 10, color: RED, fontWeight: 700,
                }}>
                  <AlertTriangle size={10} /> Credits running low — {BURN_RATE.daysRemaining.toFixed(1)} days remaining at current burn rate
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
              <button onClick={() => setTab('topup')} style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '9px 16px', borderRadius: 8,
                background: BLUE, border: 'none', color: '#fff',
                cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: SANS, whiteSpace: 'nowrap',
              }}>
                <Plus size={13} /> Buy credits
              </button>
              <button style={{
                padding: '9px 16px', borderRadius: 8,
                border: `1px solid ${B2}`, background: 'transparent',
                cursor: 'pointer', fontSize: 13, color: T2, fontFamily: SANS,
              }}>
                Auto top-up
              </button>
            </div>
          </div>

          {/* Burn rate KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
            {[
              { label: 'Credits / build', value: fmt(BURN_RATE.creditsPerBuild), sub: 'rolling 7-day avg', icon: <Zap size={13} color={AMBER} />, color: AMBER },
              { label: 'Builds / day', value: BURN_RATE.buildsPerDay.toString(), sub: 'rolling 7-day avg', icon: <TrendingDown size={13} color={BLUE} />, color: BLUE },
              { label: 'Days remaining', value: BURN_RATE.daysRemaining.toFixed(1), sub: 'at current burn', icon: <Coins size={13} color={availPct < 20 ? RED : GREEN} />, color: availPct < 20 ? RED : GREEN },
            ].map(k => (
              <div key={k.label} style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                  {k.icon}
                  <span style={{ fontFamily: MONO, fontSize: 9, color: T3, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{k.label}</span>
                </div>
                <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 800, color: T1 }}>{k.value}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginTop: 2 }}>{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Last build breakdown */}
          <div style={{ fontSize: 13, fontWeight: 700, color: T1, fontFamily: SANS, marginBottom: 12 }}>
            Last build — credit breakdown by phase
          </div>
          <div style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 10, overflow: 'hidden', marginBottom: 24 }}>
            <div style={{
              display: 'grid', gridTemplateColumns: '160px 1fr 80px 80px 70px',
              padding: '9px 16px', borderBottom: `1px solid ${B1}`,
              fontFamily: MONO, fontSize: 10, color: T3, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700,
            }}>
              <span>Phase</span><span>Model</span><span style={{ textAlign: 'right' }}>Tokens in</span>
              <span style={{ textAlign: 'right' }}>Tokens out</span><span style={{ textAlign: 'right' }}>Credits</span>
            </div>
            {LAST_BUILD_PHASES.map((p, i) => (
              <div key={p.id} style={{
                display: 'grid', gridTemplateColumns: '160px 1fr 80px 80px 70px',
                padding: '11px 16px', alignItems: 'center',
                borderBottom: i < LAST_BUILD_PHASES.length - 1 ? `1px solid ${B1}` : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.color, flexShrink: 0 }} />
                  <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: 500, color: T1 }}>{p.label}</span>
                </div>
                <span style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>
                  {MODEL_TIERS.find(m => m.id === p.model)?.label ?? p.model}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2, textAlign: 'right' }}>{fmt(p.inputTokens)}</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2, textAlign: 'right' }}>{fmt(p.outputTokens)}</span>
                <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, color: T1, textAlign: 'right' }}>{p.credits}</span>
              </div>
            ))}
            <div style={{
              display: 'grid', gridTemplateColumns: '160px 1fr 80px 80px 70px',
              padding: '10px 16px', background: SURFACE,
              borderTop: `1px solid ${B1}`,
            }}>
              <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: T1, gridColumn: '1 / 5' }}>Total</span>
              <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 800, color: BLUE, textAlign: 'right' }}>{lastBuildTotal}</span>
            </div>
          </div>

          {/* Transaction history */}
          <div style={{ fontSize: 13, fontWeight: 700, color: T1, fontFamily: SANS, marginBottom: 12 }}>
            Transaction history
          </div>
          <div style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 10, overflow: 'hidden' }}>
            {TRANSACTIONS.map((tx, i) => (
              <div key={tx.id} style={{
                display: 'flex', alignItems: 'center', gap: 14,
                padding: '12px 16px',
                borderBottom: i < TRANSACTIONS.length - 1 ? `1px solid ${B1}` : 'none',
              }}>
                <div style={{
                  width: 28, height: 28, borderRadius: 7, flexShrink: 0,
                  background: tx.type === 'topup' ? `${GREEN}18` : `${BLUE}12`,
                  border: `1px solid ${tx.type === 'topup' ? GREEN + '40' : B1}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {tx.type === 'topup' ? <Plus size={11} color={GREEN} /> : <Zap size={11} color={T3} />}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: 500, color: T1 }}>{tx.description}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>{fmtDate(tx.date)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    fontFamily: MONO, fontSize: 12, fontWeight: 700,
                    color: tx.credits > 0 ? GREEN : T2,
                  }}>
                    {tx.credits > 0 ? '+' : ''}{fmt(Math.abs(tx.credits))} cr
                  </div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>bal {fmt(tx.balance)}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── MODELS ── */}
      {tab === 'models' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div style={{ fontSize: 13, color: T2, fontFamily: SANS, marginBottom: 20 }}>
            Credit cost varies by model. Each phase in your pipeline can be configured independently in{' '}
            <button style={{ background: 'none', border: 'none', color: BLUE, cursor: 'pointer', fontSize: 13, padding: 0, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              Agent Flows <ExternalLink size={11} />
            </button>.
          </div>

          {/* Model cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 28 }}>
            {MODEL_TIERS.map(m => {
              const phaseCount = LAST_BUILD_PHASES.filter(p => p.model === m.id).length
              const phaseCreds = LAST_BUILD_PHASES.filter(p => p.model === m.id).reduce((s, p) => s + p.credits, 0)
              return (
                <div key={m.id} style={{
                  background: CARD, border: `1px solid ${B1}`, borderRadius: 12, padding: '18px 22px',
                  display: 'grid', gridTemplateColumns: '1fr auto', gap: 16,
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: m.color }} />
                      <span style={{ fontFamily: HAND, fontSize: 16, fontWeight: 700, color: T1 }}>{m.label}</span>
                      <span style={{
                        fontFamily: MONO, fontSize: 9, fontWeight: 700, color: m.color,
                        background: `${m.color}18`, border: `1px solid ${m.color}30`,
                        borderRadius: 4, padding: '1px 6px',
                      }}>{m.badge}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                      {[
                        { label: 'Credits / 1k tokens', value: `${m.creditsPerK} cr` },
                        { label: 'USD / 1M tokens', value: `$${m.usdPerM.toFixed(2)}` },
                        { label: 'Speed', value: m.speed },
                        { label: 'Active phases', value: phaseCount.toString() },
                        { label: 'Last build spend', value: phaseCreds > 0 ? `${phaseCreds} cr` : '—' },
                      ].map(f => (
                        <div key={f.label}>
                          <div style={{ fontFamily: MONO, fontSize: 9, color: T3, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>{f.label}</div>
                          <div style={{ fontFamily: MONO, fontSize: 13, fontWeight: 700, color: T1 }}>{f.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* Bar showing share of last build */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', minWidth: 80 }}>
                    <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginBottom: 4 }}>of last build</div>
                    <div style={{ fontFamily: MONO, fontSize: 16, fontWeight: 800, color: m.color }}>
                      {lastBuildTotal > 0 ? `${Math.round((phaseCreds / lastBuildTotal) * 100)}%` : '—'}
                    </div>
                    <div style={{ width: 60, height: 4, background: B2, borderRadius: 2, marginTop: 6, overflow: 'hidden' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${lastBuildTotal > 0 ? (phaseCreds / lastBuildTotal) * 100 : 0}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                        style={{ height: '100%', background: m.color, borderRadius: 2 }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Pricing note */}
          <div style={{
            padding: '14px 18px', background: SURFACE, border: `1px solid ${B1}`, borderRadius: 10,
            fontFamily: MONO, fontSize: 11, color: T3, lineHeight: 1.7,
          }}>
            1 credit ≈ 1k tokens · Pricing tracks Anthropic API list rates · Output tokens cost 5× input tokens for Sonnet &amp; Opus ·
            {' '}<span style={{ color: BLUE }}>Auto top-up</span> keeps your pipeline running without interruption
          </div>
        </motion.div>
      )}

      {/* ── TOP UP ── */}
      {tab === 'topup' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div style={{ fontSize: 13, color: T2, fontFamily: SANS, marginBottom: 20 }}>
            Choose a credit pack. Credits never expire and are shared across your entire workspace.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
            {CREDIT_PACKS.map(pack => (
              <div key={pack.id} style={{
                background: CARD, borderRadius: 12,
                border: `${pack.highlight ? 2 : 1}px solid ${pack.highlight ? BLUE : B1}`,
                padding: '22px 20px', position: 'relative', overflow: 'hidden',
              }}>
                {pack.highlight && (
                  <div style={{
                    position: 'absolute', top: 10, right: -18,
                    background: BLUE, color: '#fff', fontSize: 9, fontWeight: 700,
                    padding: '2px 24px', transform: 'rotate(30deg)', fontFamily: MONO,
                  }}>BEST VALUE</div>
                )}
                <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 800, color: T1, marginBottom: 2 }}>
                  {fmt(pack.credits)}
                </div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginBottom: 16 }}>
                  credits · ${(pack.perCredit * 1000).toFixed(2)}/1k tokens
                </div>
                <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 800, color: BLUE, marginBottom: 16 }}>
                  ${pack.price}
                </div>
                <button
                  onClick={() => handlePurchase(pack.id)}
                  style={{
                    width: '100%', padding: '10px', borderRadius: 8,
                    border: `1px solid ${pack.highlight ? BLUE : B2}`,
                    background: pack.highlight ? BLUE : 'transparent',
                    color: pack.highlight ? '#fff' : T1,
                    cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: SANS,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    opacity: purchasing === pack.id ? 0.7 : 1,
                  }}
                >
                  {purchasing === pack.id ? <><Check size={13} /> Purchased!</> : <><Plus size={13} /> Buy now</>}
                </button>
              </div>
            ))}
          </div>

          {/* Auto top-up */}
          <div style={{
            background: CARD, border: `1px solid ${B1}`, borderRadius: 10,
            padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16,
          }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: T1, marginBottom: 2 }}>
                Auto top-up
              </div>
              <div style={{ fontFamily: MONO, fontSize: 11, color: T3 }}>
                Automatically purchase credits when balance drops below a threshold — keeps builds running 24/7.
              </div>
            </div>
            <button style={{
              padding: '8px 16px', borderRadius: 8,
              border: `1px solid ${BLUE}`, background: 'transparent',
              color: BLUE, cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: SANS, whiteSpace: 'nowrap',
            }}>
              Configure →
            </button>
          </div>

          {/* Credit estimate */}
          <div style={{
            marginTop: 16, padding: '14px 18px', background: SURFACE,
            border: `1px solid ${B1}`, borderRadius: 10,
            fontFamily: MONO, fontSize: 11, color: T3, lineHeight: 1.7,
          }}>
            At your current burn of <span style={{ color: T1, fontWeight: 700 }}>{fmt(BURN_RATE.creditsPerDay)} credits/day</span>:
            <span style={{ color: AMBER }}> 10K pack</span> ≈ 5 days ·
            <span style={{ color: BLUE }}> 50K pack</span> ≈ 25 days ·
            <span style={{ color: PURPLE }}> 200K pack</span> ≈ 100 days
          </div>
        </motion.div>
      )}
    </SettingsShell>
  )
}
