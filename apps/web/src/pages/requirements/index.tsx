import React, { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  RefreshCw, Settings, LayoutTemplate, GitBranch, Network,
  X, Check, ChevronRight, ExternalLink, MessageSquare,
  Plus, Zap, Edit2, XCircle,
  ToggleLeft, ToggleRight,
} from 'lucide-react'
import {
  type Source, type Cluster,
  type SpecItem, type KanbanCard, type KanbanCol,
  INITIAL_SOURCES, INITIAL_CLUSTERS, INITIAL_SPECS, INITIAL_KANBAN,
  MAP_CONNECTIONS, SCAN_DESCRIPTIONS,
} from '@/data/requirements'

// ── Design tokens ──────────────────────────────────────────────────────────────
const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const CARD    = 'var(--bg-elevated)'
const HOVER   = '#e5e1d8'
const B1      = 'var(--border-subtle)'
const B2      = 'var(--border-default)'
const T1      = 'var(--text-primary)'
const T2      = 'var(--text-secondary)'
const T3      = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const AMBER   = 'var(--warning)'
const RED     = 'var(--error)'
const PURPLE  = 'var(--agent-security)'

const MONO  = 'var(--font-mono)'
const SANS  = 'var(--font-ui)'
const HAND  = 'var(--font-display)'

// ── Types ──────────────────────────────────────────────────────────────────────
// Source, Alternative, Cluster, SpecItem, KanbanCard, KanbanCol, SpecStatus
// are imported from @/data/requirements above.

type View = 'split' | 'map' | 'pipeline'

interface Notif { text: string; tone: 'ok' | 'warn' | 'err' | 'info' }

// ── Data ───────────────────────────────────────────────────────────────────────
// All data constants imported from @/data/requirements above.


// ── Helpers ────────────────────────────────────────────────────────────────────

function toneColor(t?: string) {
  return t === 'ok' ? GREEN : t === 'warn' ? AMBER : t === 'info' ? BLUE : t === 'err' ? RED : B2
}

function confColor(c: number) {
  return c >= 80 ? GREEN : c >= 65 ? AMBER : RED
}

let jiraCounter = 548

// ── Toast Notification ─────────────────────────────────────────────────────────

function Toast({ notif, onDone }: { notif: Notif; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200)
    return () => clearTimeout(t)
  }, [onDone])

  const bg = notif.tone === 'ok' ? '#e8f5ea' : notif.tone === 'warn' ? '#fef3e2' : notif.tone === 'err' ? '#fde8e8' : '#e8f0fb'
  const border = notif.tone === 'ok' ? '#b6ddb8' : notif.tone === 'warn' ? '#f5d9a0' : notif.tone === 'err' ? '#f5b8b0' : '#b0c8f0'
  const color = notif.tone === 'ok' ? GREEN : notif.tone === 'warn' ? AMBER : notif.tone === 'err' ? RED : BLUE

  return (
    <motion.div
      initial={{ opacity: 0, y: -16, x: '-50%' }}
      animate={{ opacity: 1, y: 0, x: '-50%' }}
      exit={{ opacity: 0, y: -12, x: '-50%' }}
      style={{
        position: 'fixed', top: 20, left: '50%', zIndex: 999,
        background: bg, border: `1px solid ${border}`, borderRadius: 8,
        padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 10,
        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0, display: 'inline-block' }} />
      <span style={{ fontFamily: MONO, fontSize: 12, color: T1 }}>{notif.text}</span>
      <button onClick={onDone} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 0, marginLeft: 4 }}>
        <X size={13} />
      </button>
    </motion.div>
  )
}

// ── Configure Sources Modal ────────────────────────────────────────────────────

function ConfigureSourcesModal({
  sources, onUpdate, onClose,
}: {
  sources: Source[]
  onUpdate: (sources: Source[]) => void
  onClose: () => void
}) {
  const [local, setLocal] = useState(sources)

  const toggle = (id: string) =>
    setLocal(prev => prev.map(s => s.id === id ? { ...s, enabled: !s.enabled } : s))

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(22,22,26,0.3)' }} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        style={{
          position: 'relative', background: BG, border: `1px solid ${B1}`,
          borderRadius: 12, width: 520, boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: `1px solid ${B1}`, background: CARD }}>
          <div>
            <div style={{ fontFamily: HAND, fontSize: 20, fontWeight: 700, color: T1 }}>Configure Sources</div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginTop: 2 }}>Choose which sources to scan for signals</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3 }}>
            <X size={16} />
          </button>
        </div>

        {/* Source list */}
        <div style={{ padding: '12px 20px', maxHeight: 360, overflowY: 'auto' }}>
          {local.map(src => (
            <div
              key={src.id}
              style={{
                display: 'grid', gridTemplateColumns: '28px 1fr auto auto',
                gap: 12, alignItems: 'center', padding: '10px 0',
                borderBottom: `1px dashed ${B1}`, opacity: src.enabled ? 1 : 0.5,
              }}
            >
              <span style={{ fontSize: 18 }}>{src.icon}</span>
              <div>
                <div
                  style={{ fontFamily: SANS, fontSize: 13, fontWeight: 500, color: T1 }}
                  title={src.tools.length > 0 ? src.tools.join(' · ') : undefined}
                >
                  {src.name}
                </div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginTop: 1 }}>
                  {src.status === 'connected'
                    ? `${src.count} signals · ${src.tools.length} tools · ${src.lastSync}`
                    : src.status === 'auth_error' ? 'Auth required' : 'Disconnected'}
                </div>
              </div>
              <span
                style={{
                  fontFamily: MONO, fontSize: 9, fontWeight: 700,
                  color: src.status === 'connected' ? GREEN : src.status === 'auth_error' ? AMBER : T3,
                  background: src.status === 'connected' ? '#e8f5ea' : src.status === 'auth_error' ? '#fef3e2' : CARD,
                  border: `1px solid ${src.status === 'connected' ? '#b6ddb8' : src.status === 'auth_error' ? '#f5d9a0' : B1}`,
                  borderRadius: 3, padding: '2px 6px',
                }}
              >
                {src.status === 'connected' ? 'connected' : src.status === 'auth_error' ? 'auth error' : 'off'}
              </span>
              <button
                onClick={() => toggle(src.id)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: src.enabled ? BLUE : T3, padding: 0 }}
              >
                {src.enabled ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
              </button>
            </div>
          ))}
          <button
            style={{
              marginTop: 14, width: '100%', background: 'transparent', border: `1px dashed ${B2}`,
              borderRadius: 6, padding: '8px 0', fontFamily: MONO, fontSize: 11, color: T3, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            <Plus size={12} /> Connect new source
          </button>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 20px', borderTop: `1px solid ${B1}`, background: CARD }}>
          <button onClick={onClose} style={{ fontFamily: MONO, fontSize: 11, color: T2, background: 'transparent', border: `1px solid ${B2}`, borderRadius: 5, padding: '7px 14px', cursor: 'pointer' }}>
            Cancel
          </button>
          <button
            onClick={() => { onUpdate(local); onClose() }}
            style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff', background: BLUE, border: 'none', borderRadius: 5, padding: '7px 16px', cursor: 'pointer' }}
          >
            Save changes
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ── Signals Drawer ─────────────────────────────────────────────────────────────

function getSpecSignals(specTitle: string, count: number): { source: string; icon: string; text: string; when: string }[] {
  const t = specTitle.toLowerCase()
  if (t.includes('payment') || t.includes('checkout')) {
    return [
      { source: 'Slack', icon: '💬', text: '#cx-support — "Payment keeps failing at checkout, third time now"', when: '2h ago' },
      { source: 'Slack', icon: '💬', text: '#payments-eng — "seeing increased retry failures since the deploy"', when: '3h ago' },
      { source: 'Slack', icon: '💬', text: '#cx-support — "Client acmecorp reports checkout error on every order"', when: '4h ago' },
      { source: 'Jira',  icon: '🎯', text: 'JIRA-441 [P1] Payment retry hangs indefinitely on 3DS challenge', when: '5h ago' },
      { source: 'Jira',  icon: '🎯', text: 'JIRA-438 [P2] Duplicate charge reported after retry timeout', when: '6h ago' },
      { source: 'Gong',  icon: '📞', text: 'Call with Acme Corp — customer frustrated about checkout failures', when: '1d ago' },
      { source: 'Jira',  icon: '🎯', text: 'JIRA-432 [P2] Stripe webhook sometimes fires twice on retry', when: '1d ago' },
      { source: 'Slack', icon: '💬', text: '#product — "We need to fix this before the Acme renewal"', when: '2d ago' },
    ].slice(0, count)
  }
  if (t.includes('mobile') || t.includes('performance') || t.includes('speed')) {
    return [
      { source: 'Jira',      icon: '🎯', text: 'JIRA-418 [P2] iOS app load time regression after v3.4 deploy', when: '1h ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-415 [P2] Virtual scroll not applied to product listing', when: '3h ago' },
      { source: 'GitHub',    icon: '🐙', text: 'GH #218 — "product list lags on low-end Android"', when: '5h ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-409 [P3] Analytics SDK blocking critical-path render', when: '8h ago' },
      { source: 'GitHub',    icon: '🐙', text: 'GH #204 — Lighthouse mobile score dropped from 88 to 61', when: '12h ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-401 [P3] Moto G5 TTI > 6s on product page', when: '1d ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-396 [P3] Scroll jank reported by QA on 4G throttling', when: '1d ago' },
      { source: 'GitHub',    icon: '🐙', text: 'GH #198 — performance budget exceeded in bundle analysis', when: '2d ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-388 [P3] Deferred analytics not working on slow connections', when: '2d ago' },
      { source: 'Jira',      icon: '🎯', text: 'JIRA-381 [P3] FCP regression tracked to large hero image', when: '3d ago' },
      { source: 'GitHub',    icon: '🐙', text: 'GH #191 — no lazy loading on below-the-fold product images', when: '3d ago' },
    ].slice(0, count)
  }
  if (t.includes('auth') || t.includes('login') || t.includes('2fa')) {
    return [
      { source: 'Slack',  icon: '💬', text: '#security — "we need 2FA before the enterprise audit next month"', when: '1h ago' },
      { source: 'Slack',  icon: '💬', text: '#product — "High-value customers asking for 2FA on large orders"', when: '4h ago' },
      { source: 'Slack',  icon: '💬', text: '#cx-support — "Client requesting 2FA as a compliance requirement"', when: '6h ago' },
      { source: 'Slack',  icon: '💬', text: '#security — "New shipping address login anomaly flag rate is high"', when: '10h ago' },
      { source: 'Slack',  icon: '💬', text: '#product — "Competitor launched 2FA checkout last week"', when: '14h ago' },
      { source: 'Notion', icon: '📄', text: 'Security RFC: "2FA for high-risk checkout events (draft)"', when: '1d ago' },
      { source: 'Slack',  icon: '💬', text: '#cx-support — "Enterprise renewal at risk over auth concerns"', when: '2d ago' },
      { source: 'Notion', icon: '📄', text: 'Q3 roadmap note: "Explore TOTP-based checkout auth"', when: '3d ago' },
      { source: 'Slack',  icon: '💬', text: '#security — "Account takeover attempts up 18% this quarter"', when: '4d ago' },
    ].slice(0, count)
  }
  if (t.includes('rate') || t.includes('api') || t.includes('limit')) {
    return [
      { source: 'Jira',   icon: '🎯', text: 'JIRA-502 [P1] Scraper bot consuming 40% of API capacity', when: '30m ago' },
      { source: 'Jira',   icon: '🎯', text: 'JIRA-499 [P2] Unauthenticated endpoint has no abuse protection', when: '2h ago' },
      { source: 'GitHub', icon: '🐙', text: 'GH #231 — "public /products endpoint returning 500s under load"', when: '4h ago' },
      { source: 'Jira',   icon: '🎯', text: 'JIRA-491 [P2] Automated test suite hitting production limits', when: '6h ago' },
      { source: 'Jira',   icon: '🎯', text: 'JIRA-487 [P3] No Retry-After header on rate limit responses', when: '8h ago' },
      { source: 'GitHub', icon: '🐙', text: 'GH #226 — internal services sharing same rate-limit pool', when: '1d ago' },
      { source: 'GitHub', icon: '🐙', text: 'GH #219 — burst traffic during flash sales causes cascading 429s', when: '2d ago' },
    ].slice(0, count)
  }
  if (t.includes('dashboard') || t.includes('export')) {
    return [
      { source: 'Slack', icon: '💬', text: '#cx-success — "Top accounts asking for CSV export every week"', when: '2h ago' },
      { source: 'Slack', icon: '💬', text: '#product — "Finance team manually copying data from tables"', when: '6h ago' },
      { source: 'Slack', icon: '💬', text: '#cx-success — "Enterprise deal blocked on missing export feature"', when: '12h ago' },
      { source: 'Jira',  icon: '🎯', text: 'JIRA-473 [P3] Add CSV + XLSX export to all DataTable instances', when: '1d ago' },
    ].slice(0, count)
  }
  if (t.includes('onboard')) {
    return [
      { source: 'Gong', icon: '📞', text: 'Call with trial user — confused about first data source connection', when: '1h ago' },
      { source: 'Gong', icon: '📞', text: 'Onboarding call — user did not find the Quick Start guide', when: '3h ago' },
      { source: 'Gong', icon: '📞', text: 'Trial review — user churned citing "too complicated to set up"', when: '1d ago' },
    ].slice(0, count)
  }
  // Default signals for any other spec
  return [
    { source: 'Sentry',    icon: '🔥', text: `Error spike linked to: ${specTitle}`, when: '1h ago' },
    { source: 'Datadog',   icon: '📊', text: 'Related service anomaly detected in monitoring', when: '3h ago' },
    { source: 'PagerDuty', icon: '🚨', text: 'On-call alert correlation found for this area', when: '6h ago' },
    { source: 'Slack',     icon: '💬', text: `#eng-alerts — signal pattern matching: ${specTitle}`, when: '1d ago' },
  ].slice(0, count)
}

function SignalsDrawer({ spec, onClose }: { spec: SpecItem; onClose: () => void }) {
  const signals = getSpecSignals(spec.title, spec.signals)

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(22,22,26,0.25)', zIndex: 400 }} />
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 280 }}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, width: 480,
          background: BG, borderLeft: `1px solid ${B1}`, zIndex: 401,
          display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: `1px solid ${B1}`, background: CARD, flexShrink: 0 }}>
          <div>
            <div style={{ fontFamily: HAND, fontSize: 18, fontWeight: 700, color: T1 }}>Source Signals</div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginTop: 2 }}>{spec.title} · {spec.signals} signals</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3 }}><X size={16} /></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px' }}>
          {signals.map((sig, i) => (
            <div key={i} style={{ display: 'flex', gap: 12, padding: '10px 0', borderBottom: `1px dashed ${B1}` }}>
              <span style={{ fontSize: 16, flexShrink: 0, marginTop: 1 }}>{sig.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: MONO, fontSize: 9, color: T3, letterSpacing: '0.08em', marginBottom: 3 }}>{sig.source.toUpperCase()}</div>
                <div style={{ fontFamily: SANS, fontSize: 12, color: T1, lineHeight: 1.5 }}>{sig.text}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginTop: 4 }}>{sig.when}</div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </>
  )
}

// ── Clarification Modal ────────────────────────────────────────────────────────

function ClarificationModal({ spec, onSend, onClose }: { spec: SpecItem; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(22,22,26,0.3)' }} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0 }}
        style={{
          position: 'relative', background: BG, border: `1px solid ${B1}`,
          borderRadius: 10, width: 440, boxShadow: '0 16px 48px rgba(0,0,0,0.16)', overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: `1px solid ${B1}`, background: CARD }}>
          <div style={{ fontFamily: HAND, fontSize: 18, fontWeight: 700, color: T1 }}>Request Clarification</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3 }}><X size={14} /></button>
        </div>
        <div style={{ padding: '16px 18px' }}>
          <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginBottom: 4 }}>SPEC: {spec.title.toUpperCase()}</div>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="What needs clarification before this spec can be approved?&#10;&#10;e.g. 'What is the max retry window? The product team needs to decide between 2s, 5s, and 10s.'"
            autoFocus
            rows={5}
            style={{
              width: '100%', resize: 'none', background: SURFACE,
              border: `1px solid ${B1}`, borderRadius: 6, padding: '10px 12px',
              fontFamily: SANS, fontSize: 13, color: T1, outline: 'none', lineHeight: 1.6,
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <button onClick={onClose} style={{ fontFamily: MONO, fontSize: 11, color: T2, background: 'transparent', border: `1px solid ${B2}`, borderRadius: 5, padding: '7px 14px', cursor: 'pointer' }}>
              Cancel
            </button>
            <button
              onClick={() => { if (text.trim()) onSend(text) }}
              disabled={!text.trim()}
              style={{
                fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff',
                background: text.trim() ? AMBER : B1, border: 'none',
                borderRadius: 5, padding: '7px 16px', cursor: text.trim() ? 'pointer' : 'not-allowed',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              <MessageSquare size={12} /> Send to queue
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

// ── Spec Panel ─────────────────────────────────────────────────────────────────

function SpecPanel({
  spec, onApprove, onReject, onSignals, onClarify, onEditSave,
}: {
  spec: SpecItem
  onApprove: () => void
  onReject: () => void
  onSignals: () => void
  onClarify: () => void
  onEditSave: (updated: Partial<SpecItem>) => void
}) {
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Partial<SpecItem>>({})
  const [rejecting, setRejecting] = useState(false)
  const [altOpen, setAltOpen] = useState(true)

  useEffect(() => { setChecked({}); setEditing(false); setRejecting(false) }, [spec.id])

  const labelStyle: React.CSSProperties = {
    fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em',
    textTransform: 'uppercase', color: T3, marginBottom: 8, display: 'block',
  }

  const statusBadge = () => {
    if (spec.status === 'approved') return { text: 'APPROVED', bg: '#e8f5ea', border: '#b6ddb8', color: GREEN }
    if (spec.status === 'rejected') return { text: 'REJECTED', bg: '#fde8e8', border: '#f5b8b0', color: RED }
    return { text: 'DRAFT — Pending Review', bg: 'rgba(192,138,44,0.1)', border: AMBER, color: AMBER }
  }

  const badge = statusBadge()

  if (editing) {
    const d = { ...spec, ...draft }
    return (
      <div style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, paddingBottom: 12, borderBottom: `1px solid ${B1}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Edit2 size={14} color={BLUE} />
            <span style={{ fontFamily: HAND, fontSize: 18, fontWeight: 700, color: T1 }}>Editing: {spec.title}</span>
          </div>
          <button
            onClick={() => { setEditing(false); setDraft({}) }}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              fontFamily: MONO, fontSize: 11, color: RED,
              background: 'rgba(184,74,58,0.08)', border: '1px solid rgba(184,74,58,0.3)',
              borderRadius: 5, padding: '6px 12px', cursor: 'pointer',
            }}
          >
            <X size={12} /> Cancel edit
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 72 }}>
          {(['problemStatement', 'proposedSolution'] as const).map(field => (
            <div key={field}>
              <span style={labelStyle}>{field === 'problemStatement' ? 'Problem Statement' : 'Proposed Solution'}</span>
              <textarea
                value={d[field]}
                onChange={e => setDraft(p => ({ ...p, [field]: e.target.value }))}
                rows={4}
                style={{ width: '100%', resize: 'none', background: BG, border: `1px solid ${B1}`, borderRadius: 6, padding: '8px 10px', fontFamily: SANS, fontSize: 13, color: T1, outline: 'none', lineHeight: 1.6 }}
              />
            </div>
          ))}
          <div>
            <span style={labelStyle}>Acceptance Criteria</span>
            {(d.acceptanceCriteria ?? []).map((ac, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'flex-start' }}>
                <span style={{ color: GREEN, marginTop: 2, flexShrink: 0 }}>✓</span>
                <input
                  value={ac}
                  onChange={e => {
                    const next = [...(d.acceptanceCriteria ?? [])]
                    next[i] = e.target.value
                    setDraft(p => ({ ...p, acceptanceCriteria: next }))
                  }}
                  style={{ flex: 1, background: BG, border: `1px solid ${B1}`, borderRadius: 4, padding: '5px 8px', fontFamily: SANS, fontSize: 13, color: T1, outline: 'none' }}
                />
                <button
                  onClick={() => setDraft(p => ({ ...p, acceptanceCriteria: (d.acceptanceCriteria ?? []).filter((_, j) => j !== i) }))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 0, marginTop: 4 }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            <button
              onClick={() => setDraft(p => ({ ...p, acceptanceCriteria: [...(d.acceptanceCriteria ?? []), ''] }))}
              style={{ fontFamily: MONO, fontSize: 10, color: BLUE, background: 'none', border: `1px dashed ${B2}`, borderRadius: 4, padding: '4px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <Plus size={10} /> Add criterion
            </button>
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '12px 16px', borderTop: `1px solid ${B1}`, background: SURFACE, display: 'flex', gap: 8 }}>
          <button
            onClick={() => { onEditSave(draft); setEditing(false); setDraft({}) }}
            style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff', background: GREEN, border: 'none', borderRadius: 5, padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Check size={12} /> Save changes
          </button>
          <button
            onClick={() => { setEditing(false); setDraft({}) }}
            style={{ fontFamily: MONO, fontSize: 11, color: T2, background: 'transparent', border: `1px solid ${B2}`, borderRadius: 5, padding: '8px 14px', cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, padding: 16, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
      {/* Title row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
        <h2 style={{ fontFamily: HAND, fontSize: 22, fontWeight: 700, color: T1, margin: 0 }}>{spec.title}</h2>
        <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 700, color: badge.color, background: badge.bg, border: `1px solid ${badge.border}`, borderRadius: 3, padding: '2px 7px', letterSpacing: '0.06em' }}>
          {badge.text}
        </span>
      </div>
      <div style={{ fontFamily: MONO, fontSize: 11, color: T3, marginBottom: 14 }}>
        confidence{' '}
        <span style={{ color: confColor(spec.conf), fontWeight: 600 }}>{spec.conf}%</span>
        {' '}· {spec.signals} signals · generated 3 minutes ago
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4, paddingBottom: 68 }}>
        <div style={{ marginBottom: 14 }}>
          <span style={labelStyle}>Problem Statement</span>
          <p style={{ fontFamily: SANS, fontSize: 13, color: T2, lineHeight: 1.65, margin: 0 }}>{spec.problemStatement}</p>
        </div>
        <div style={{ marginBottom: 14 }}>
          <span style={labelStyle}>Proposed Solution</span>
          <p style={{ fontFamily: SANS, fontSize: 13, color: T2, lineHeight: 1.65, margin: '0 0 10px 0' }}>{spec.proposedSolution}</p>
          {spec.proposedCode && (
            <pre style={{
              margin: 0, padding: '12px 14px',
              background: CARD, border: `1px solid ${B1}`, borderRadius: 6,
              fontFamily: MONO, fontSize: 11, color: T1,
              overflowX: 'auto', lineHeight: 1.65, whiteSpace: 'pre',
            }}>
              <code>{spec.proposedCode}</code>
            </pre>
          )}
          {spec.chosenReason && (
            <p style={{
              fontFamily: SANS, fontSize: 11, color: T3, fontStyle: 'italic',
              lineHeight: 1.6, margin: '10px 0 0 0', paddingLeft: 10,
              borderLeft: `2px solid ${B2}`,
            }}>
              {spec.chosenReason}
            </p>
          )}
        </div>
        {spec.alternatives && spec.alternatives.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <button
              onClick={() => setAltOpen(o => !o)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, background: 'none',
                border: 'none', cursor: 'pointer', padding: '0 0 8px 0', width: '100%',
              }}
            >
              <span style={{ ...labelStyle, marginBottom: 0, color: altOpen ? T1 : T3 }}>
                ALTERNATIVE SOLUTIONS CONSIDERED ({spec.alternatives.length})
              </span>
              <span style={{
                fontFamily: MONO, fontSize: 9, color: T3,
                display: 'inline-block',
                transform: altOpen ? 'rotate(90deg)' : 'none',
                transition: 'transform 0.15s',
              }}>▶</span>
            </button>
            {altOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {spec.alternatives.map((alt, i) => (
                  <div key={i} style={{ border: `1px solid ${B1}`, borderRadius: 6, padding: '12px 14px', background: CARD }}>
                    <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: T1, marginBottom: 4 }}>{alt.title}</div>
                    <div style={{ fontFamily: SANS, fontSize: 12, color: T2, lineHeight: 1.55, marginBottom: 10 }}>{alt.summary}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: alt.code ? 10 : 0 }}>
                      <div>
                        <div style={{ fontFamily: MONO, fontSize: 9, color: GREEN, letterSpacing: '0.08em', marginBottom: 5 }}>PROS</div>
                        {alt.pros.map((p, j) => (
                          <div key={j} style={{ fontFamily: SANS, fontSize: 11, color: T2, lineHeight: 1.7 }}>+ {p}</div>
                        ))}
                      </div>
                      <div>
                        <div style={{ fontFamily: MONO, fontSize: 9, color: RED, letterSpacing: '0.08em', marginBottom: 5 }}>CONS</div>
                        {alt.cons.map((c, j) => (
                          <div key={j} style={{ fontFamily: SANS, fontSize: 11, color: T2, lineHeight: 1.7 }}>− {c}</div>
                        ))}
                      </div>
                    </div>
                    {alt.code && (
                      <pre style={{
                        margin: 0, padding: '8px 12px',
                        background: SURFACE, border: `1px solid ${B1}`, borderRadius: 4,
                        fontFamily: MONO, fontSize: 10, color: T2,
                        overflowX: 'auto', lineHeight: 1.6, whiteSpace: 'pre',
                      }}>
                        <code>{alt.code}</code>
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <span style={labelStyle}>Acceptance Criteria</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {spec.acceptanceCriteria.map((ac, i) => (
              <label key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                <div
                  onClick={() => setChecked(p => ({ ...p, [i]: !p[i] }))}
                  style={{
                    width: 14, height: 14, borderRadius: 3, flexShrink: 0, marginTop: 2,
                    border: `1.5px solid ${checked[i] ? BLUE : B2}`,
                    background: checked[i] ? BLUE : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {checked[i] && <svg width="9" height="7" viewBox="0 0 9 7" fill="none"><path d="M1 3.5L3.5 6L8 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                </div>
                <span style={{ fontFamily: SANS, fontSize: 13, color: checked[i] ? T3 : T1, lineHeight: 1.5, textDecoration: checked[i] ? 'line-through' : 'none', transition: 'color 0.15s' }}>
                  {ac}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <span style={{ ...labelStyle, color: AMBER }}>Open Questions · Needs Human Input</span>
          <div style={{ border: `1px dashed ${AMBER}`, background: 'rgba(192,138,44,0.08)', borderRadius: 4, padding: '8px 12px' }}>
            {spec.openQuestions.map((q, i) => (
              <div key={i} style={{ fontFamily: MONO, fontSize: 11, color: T2, lineHeight: 1.8 }}>{q}</div>
            ))}
          </div>
        </div>
        <div>
          <span style={labelStyle}>Linked Signals · {spec.signals}</span>
          <button
            onClick={onSignals}
            style={{ fontFamily: MONO, fontSize: 12, color: BLUE, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3, display: 'flex', alignItems: 'center', gap: 5 }}
          >
            View {spec.signals} source signals <ExternalLink size={11} />
          </button>
        </div>
      </div>

      {/* Action bar */}
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '10px 16px', borderTop: `1px solid ${B1}`, display: 'flex', gap: 8, background: SURFACE, alignItems: 'center', flexWrap: 'wrap' }}>
        {spec.status === 'draft' && (
          <>
            <button
              onClick={onApprove}
              style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff', background: BLUE, border: 'none', borderRadius: 5, padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Check size={12} /> Approve &amp; Create Ticket
            </button>
            <button
              onClick={() => { setEditing(true); setDraft({ problemStatement: spec.problemStatement, proposedSolution: spec.proposedSolution, acceptanceCriteria: [...spec.acceptanceCriteria] }) }}
              style={{ fontFamily: MONO, fontSize: 11, color: T2, background: 'transparent', border: `1px solid ${B2}`, borderRadius: 5, padding: '8px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            >
              <Edit2 size={11} /> Edit
            </button>
            {rejecting ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fde8e8', border: `1px solid #f5b8b0`, borderRadius: 5, padding: '6px 12px' }}>
                <span style={{ fontFamily: MONO, fontSize: 10, color: RED }}>Reject this spec?</span>
                <button onClick={() => { onReject(); setRejecting(false) }} style={{ background: RED, border: 'none', borderRadius: 3, padding: '3px 8px', color: '#fff', fontFamily: MONO, fontSize: 10, cursor: 'pointer' }}>Yes</button>
                <button onClick={() => setRejecting(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 0 }}><X size={12} /></button>
              </div>
            ) : (
              <button
                onClick={() => setRejecting(true)}
                style={{ fontFamily: MONO, fontSize: 11, color: RED, background: 'transparent', border: `1px solid rgba(184,74,58,0.4)`, borderRadius: 5, padding: '8px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
              >
                <XCircle size={11} /> Reject
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button
              onClick={onClarify}
              style={{ fontFamily: MONO, fontSize: 10, color: T3, background: 'transparent', border: `1px solid ${B1}`, borderRadius: 5, padding: '6px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            >
              <MessageSquare size={10} /> Request Clarification
            </button>
          </>
        )}
        {spec.status === 'approved' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: MONO, fontSize: 12, color: GREEN, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Check size={13} /> Approved · {spec.jiraKey} created
            </span>
            <button
              onClick={() => window.open(`https://jira.acme.com/browse/${spec.jiraKey || 'PLAT-548'}`, '_blank', 'noopener')}
              style={{ fontFamily: MONO, fontSize: 10, color: BLUE, background: 'none', border: `1px solid ${B1}`, borderRadius: 5, padding: '5px 10px', cursor: 'pointer' }}
            >
              View in Jira <ExternalLink size={10} />
            </button>
          </div>
        )}
        {spec.status === 'rejected' && (
          <span style={{ fontFamily: MONO, fontSize: 12, color: RED, display: 'flex', alignItems: 'center', gap: 6 }}>
            <XCircle size={13} /> Rejected — removed from active queue
          </span>
        )}
      </div>
    </div>
  )
}

// ── Split View (Reqs_A) ────────────────────────────────────────────────────────

function SplitView({
  sources, clusters, specs, selected, onSelect,
  onApprove, onReject, onSignals, onClarify, onEditSave,
}: {
  sources: Source[]; clusters: Cluster[]; specs: SpecItem[]
  selected: number; onSelect: (id: number) => void
  onApprove: () => void; onReject: () => void
  onSignals: () => void; onClarify: () => void
  onEditSave: (u: Partial<SpecItem>) => void
}) {
  const spec = specs[selected]
  void clusters.filter(c => specs[c.id]?.status !== 'rejected').length

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.7fr', gap: 16, flex: 1, minHeight: 0 }}>
      {/* Left */}
      <div style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, padding: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Sources */}
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: T3, marginBottom: 8 }}>SIGNAL SOURCES</div>
        <div style={{ marginBottom: 16 }}>
          {sources.filter(s => s.enabled).map(src => (
            <div key={src.id} style={{ display: 'grid', gridTemplateColumns: '8px 1fr auto auto', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: `1px dashed ${B1}` }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: src.status === 'connected' ? GREEN : AMBER }} />
              <div>
                <span style={{ fontFamily: SANS, fontSize: 11, color: T1 }}>{src.name}</span>
                <div
                  title={src.tools.join(' · ')}
                  style={{ fontFamily: MONO, fontSize: 9, color: T3, marginTop: 1, cursor: 'default' }}
                >
                  {src.tools.length} tools
                </div>
              </div>
              <span style={{ fontFamily: MONO, fontSize: 9, color: T3, textAlign: 'right', whiteSpace: 'nowrap' }}>{src.count} sigs</span>
              <span style={{ fontFamily: MONO, fontSize: 9, color: T3, textAlign: 'right', whiteSpace: 'nowrap' }}>{src.lastSync}</span>
            </div>
          ))}
        </div>

        {/* Clusters */}
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: T3, marginBottom: 8 }}>CLUSTERS · GROUPED BY THEME</div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {clusters.map(cl => {
            const sp = specs[cl.id]
            if (sp?.status === 'rejected') return null
            const sel = cl.id === selected
            return (
              <div
                key={cl.id}
                onClick={() => onSelect(cl.id)}
                style={{
                  padding: '7px 10px', marginBottom: 4, borderRadius: 5, cursor: 'pointer',
                  background: sel ? CARD : 'transparent',
                  border: sel ? `1px solid ${B2}` : '1px solid transparent',
                  borderLeft: `3px solid ${sel ? BLUE : 'transparent'}`,
                  transition: 'all 0.1s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: sel ? 600 : 500, color: T1 }}>{cl.title}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    {sp?.status === 'approved' && <Check size={10} color={GREEN} />}
                    <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, color: T2 }}>{cl.count}</span>
                  </div>
                </div>
                <div style={{ fontFamily: MONO, fontSize: 9, color: T3 }}>{cl.sources}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                  <div style={{ height: 2, flex: 1, background: B1, borderRadius: 1, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${cl.conf}%`, background: confColor(cl.conf) }} />
                  </div>
                  <span style={{ fontFamily: MONO, fontSize: 8, color: confColor(cl.conf) }}>{cl.conf}%</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Right */}
      {spec && (
        <SpecPanel
          spec={spec}
          onApprove={onApprove}
          onReject={onReject}
          onSignals={onSignals}
          onClarify={onClarify}
          onEditSave={onEditSave}
        />
      )}
    </div>
  )
}

// ── Signal Map View (Reqs_B) ───────────────────────────────────────────────────

function SignalMapView({
  clusters, specs, onOpenSpec,
}: {
  clusters: Cluster[]; specs: SpecItem[]; onOpenSpec: (id: number) => void
}) {
  const [mapSelected, setMapSelected] = useState(0)
  const [sourceFilter, setSourceFilter] = useState('All sources')
  const [severityFilter, setSeverityFilter] = useState('All severity')
  const [reclustering, setReclustering] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const [mapSize, setMapSize] = useState({ w: 800, h: 380 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      setMapSize({ w: e.contentRect.width, h: e.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const selectedCluster = clusters[mapSelected]
  const selectedSpec = specs[mapSelected]

  const handleRecluster = () => {
    setReclustering(true)
    setTimeout(() => setReclustering(false), 1800)
  }

  const filtered = clusters.filter(cl => {
    if (sourceFilter !== 'All sources' && !cl.sources.toLowerCase().includes(sourceFilter.toLowerCase())) return false
    if (severityFilter === 'High (15+)' && cl.count < 15) return false
    if (severityFilter === 'Medium (7-14)' && (cl.count < 7 || cl.count > 14)) return false
    if (severityFilter === 'Low (<7)' && cl.count >= 7) return false
    return true
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
      {/* Filter row */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {[
          { label: sourceFilter, options: ['All sources', 'Slack', 'Jira', 'GitHub', 'Notion', 'Gong'], set: setSourceFilter },
          { label: severityFilter, options: ['All severity', 'High (15+)', 'Medium (7-14)', 'Low (<7)'], set: setSeverityFilter },
        ].map(({ label, options, set }, i) => (
          <div key={i} style={{ position: 'relative' }}>
            <select
              value={label}
              onChange={e => set(e.target.value)}
              style={{
                fontFamily: MONO, fontSize: 11, color: T2, background: SURFACE,
                border: `1px solid ${B2}`, borderRadius: 5, padding: '6px 28px 6px 10px',
                cursor: 'pointer', outline: 'none', appearance: 'none',
              }}
            >
              {options.map(o => <option key={o}>{o}</option>)}
            </select>
            <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: T3, fontSize: 10 }}>▾</span>
          </div>
        ))}
        <button
          onClick={handleRecluster}
          disabled={reclustering}
          style={{
            fontFamily: MONO, fontSize: 11, color: reclustering ? T3 : PURPLE,
            background: 'transparent', border: `1px solid ${reclustering ? B1 : PURPLE}`,
            borderRadius: 5, padding: '6px 12px', cursor: reclustering ? 'wait' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 5, transition: 'all 0.2s',
          }}
        >
          <RefreshCw size={11} style={{ animation: reclustering ? 'spin 0.8s linear infinite' : 'none' }} />
          {reclustering ? 'Re-clustering…' : 'Re-cluster'}
        </button>
      </div>

      {/* Bubble map */}
      <div ref={containerRef} style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, position: 'relative', height: 380, overflow: 'hidden', flexShrink: 0, minWidth: 360 }}>
        {/* SVG connections — bezier curves with semantic relationship labels */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {MAP_CONNECTIONS.map(([id1, id2, label], i) => {
            const c1 = clusters.find(c => c.id === id1)
            const c2 = clusters.find(c => c.id === id2)
            if (!c1 || !c2) return null
            const x1 = c1.x / 100 * mapSize.w
            const y1 = c1.y / 100 * mapSize.h
            const x2 = c2.x / 100 * mapSize.w
            const y2 = c2.y / 100 * mapSize.h
            const mx = (x1 + x2) / 2
            const my = (y1 + y2) / 2
            const dx = x2 - x1
            const dy = y2 - y1
            const len = Math.sqrt(dx * dx + dy * dy) || 1
            const bow = 32 * (i % 2 === 0 ? 1 : -1)
            const cx = mx + (-dy / len) * bow
            const cy = my + (dx / len) * bow
            const lx = (x1 + 2 * cx + x2) / 4
            const ly = (y1 + 2 * cy + y2) / 4
            return (
              <g key={i}>
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  stroke="var(--text-secondary)" strokeWidth="1.5"
                  strokeDasharray="5 4" strokeOpacity="0.4" fill="none"
                />
                <text
                  x={lx} y={ly}
                  textAnchor="middle" dominantBaseline="middle"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 8, fill: 'var(--text-muted)', pointerEvents: 'none' }}
                >
                  {label}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Bubbles — sorted largest first so small ones render on top */}
        {[...filtered].sort((a, b) => b.r - a.r).map(cl => {
          const sel = cl.id === mapSelected
          const sp = specs[cl.id]
          const dimmed = sp?.status === 'rejected'
          return (
            <div
              key={cl.id}
              onClick={() => setMapSelected(cl.id)}
              style={{
                position: 'absolute',
                left: `${cl.x}%`, top: `${cl.y}%`,
                transform: 'translate(-50%, -50%)',
                width: cl.r * 2, height: cl.r * 2, borderRadius: '50%',
                background: sel ? 'rgba(63,109,176,0.15)' : CARD,
                border: `${sel ? 2 : 1.5}px solid ${sel ? BLUE : B2}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                textAlign: 'center', padding: 6, cursor: 'pointer',
                boxShadow: sel ? `0 0 0 4px rgba(63,109,176,0.18)` : '0 1px 4px rgba(0,0,0,0.06)',
                opacity: dimmed ? 0.35 : 1,
                transition: 'border-color 0.15s, box-shadow 0.15s, background 0.15s',
                zIndex: 100 - cl.r,
              }}
            >
              <div style={{ fontFamily: SANS, fontSize: cl.r > 40 ? 11 : cl.r > 28 ? 9 : 8, fontWeight: 600, color: sel ? BLUE : T1, lineHeight: 1.2 }}>{cl.title}</div>
              <div style={{ fontFamily: MONO, fontSize: 8, color: T3, marginTop: 2 }}>{cl.count} sigs</div>
              {sp?.status === 'approved' && <span style={{ fontSize: 8, color: GREEN }}>✓</span>}
            </div>
          )
        })}

        {/* Legend */}
        <div style={{ position: 'absolute', bottom: 10, right: 12, fontFamily: HAND, fontSize: 13, color: T3, lineHeight: 1.5, textAlign: 'right', pointerEvents: 'none' }}>
          bubble size = signal count<br />line = shared sources
        </div>
      </div>

      {/* Selected cluster detail drawer */}
      {selectedCluster && selectedSpec && (
        <div style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, padding: '12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
            <div style={{ fontFamily: HAND, fontSize: 18, fontWeight: 700, color: T1 }}>▾ {selectedCluster.title}</div>
            <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 700, color: AMBER, background: 'rgba(192,138,44,0.1)', border: `1px solid ${AMBER}`, borderRadius: 3, padding: '2px 6px' }}>
              draft spec · {selectedCluster.conf}%
            </span>
            <div style={{ flex: 1 }} />
            <button
              onClick={() => onOpenSpec(selectedCluster.id)}
              style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff', background: BLUE, border: 'none', borderRadius: 5, padding: '6px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            >
              Open full spec <ChevronRight size={12} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            <div>
              <div style={{ fontFamily: MONO, fontSize: 9, color: T3, letterSpacing: '0.1em', marginBottom: 6 }}>SIGNAL BREAKDOWN</div>
              <div style={{ fontFamily: MONO, fontSize: 11, lineHeight: 2, color: T2 }}>
                {selectedCluster.sources.split(' · ').map((s, i) => {
                  const [src, count] = s.replace(')', '').split('(')
                  const pct = Math.round((parseInt(count || '1') / selectedCluster.count) * 100)
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 48, color: T3 }}>{src}</span>
                      <div style={{ height: 6, width: `${pct * 0.8}px`, background: BLUE, opacity: 0.6, borderRadius: 2 }} />
                      <span>{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div>
              <div style={{ fontFamily: MONO, fontSize: 9, color: T3, letterSpacing: '0.1em', marginBottom: 6 }}>PROBLEM</div>
              <div style={{ fontFamily: SANS, fontSize: 12, color: T2, lineHeight: 1.5 }}>
                {selectedSpec.problemStatement.slice(0, 120)}…
              </div>
            </div>
            <div>
              <div style={{ fontFamily: MONO, fontSize: 9, color: T3, letterSpacing: '0.1em', marginBottom: 6 }}>PROPOSED</div>
              <div style={{ fontFamily: SANS, fontSize: 12, color: T2, lineHeight: 1.5 }}>
                {selectedSpec.proposedSolution.slice(0, 120)}…
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Kanban Pipeline View (Reqs_C) ──────────────────────────────────────────────

function PipelineView({
  columns, onMoveToApproved, onMoveSelected, onViewSpec,
}: {
  columns: KanbanCol[]
  specs?: SpecItem[]
  onMoveToApproved: (cardId: string, specId: number) => void
  onMoveSelected: (fromCol: string, cardId: string) => void
  onViewSpec: (specId: number) => void
}) {
  const [selectedCard, setSelectedCard] = useState<string | null>(null)

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(210px, 1fr))', gap: 10, flex: 1, minHeight: 0, overflowX: 'auto' }}>
      {columns.map(col => (
        <div key={col.id} style={{ background: SURFACE, border: `1px solid ${B1}`, borderRadius: 8, padding: '12px 12px 14px', display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 680 }}>
          {/* Column header */}
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 2 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.1em', fontWeight: 700, color: T1 }}>{col.header}</div>
            <span style={{ fontFamily: MONO, fontSize: 9, color: T3, background: CARD, border: `1px solid ${B1}`, borderRadius: 3, padding: '1px 5px' }}>
              {col.cards.filter(c => !c.ghost).length}
            </span>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 9, color: T3, marginBottom: 10 }}>{col.sub}</div>

          {/* Cards */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {col.cards.map(card => {
              const isSel = selectedCard === card.id
              return (
                <motion.div
                  key={card.id}
                  whileHover={!card.ghost ? { scale: 1.02 } : undefined}
                  onClick={() => {
                    if (card.ghost) return
                    setSelectedCard(isSel ? null : card.id)
                    if (card.specId !== undefined) onViewSpec(card.specId)
                  }}
                  style={{
                    padding: '12px 14px',
                    minHeight: 220,
                    background: isSel ? HOVER : card.ghost ? 'transparent' : CARD,
                    border: `1px ${card.ghost ? 'dashed' : 'solid'} ${isSel ? B2 : B1}`,
                    borderLeft: card.tone ? `3px solid ${toneColor(card.tone)}` : card.ghost ? `1px dashed ${B1}` : `1px solid ${B1}`,
                    borderRadius: 5,
                    cursor: card.ghost ? 'default' : 'pointer',
                    opacity: card.ghost ? 0.45 : 1,
                    display: 'flex', flexDirection: 'column',
                  }}
                >
                  {/* Card header: source icon + title + pulse dot */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginBottom: 4 }}>
                    {card.sourceIcon && !card.ghost && (
                      <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>{card.sourceIcon}</span>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontFamily: SANS, fontSize: 13, fontWeight: 600, color: T1, lineHeight: 1.35 }}>
                        {card.pulse && (
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: BLUE, display: 'inline-block', flexShrink: 0, animation: 'wfpulse 1.4s ease-in-out infinite' }} />
                        )}
                        {card.title}
                      </div>
                      {card.meta && (
                        <div style={{ fontFamily: MONO, fontSize: 9, color: card.tone ? toneColor(card.tone) : T3, marginTop: 3 }}>{card.meta}</div>
                      )}
                    </div>
                  </div>
                  {/* Card body: actual ticket / signal content */}
                  {card.content && !card.ghost && (
                    <div style={{
                      fontFamily: SANS, fontSize: 11, color: T2, lineHeight: 1.6,
                      marginTop: 10, paddingTop: 10,
                      borderTop: `1px dashed ${B1}`,
                      flex: 1,
                    }}>
                      {card.content}
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>

          {/* Column action buttons */}
          {col.id === 'draft' && (
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${B1}` }}>
              {col.cards.filter(c => !c.ghost && c.specId !== undefined).map(card => (
                <button
                  key={card.id}
                  onClick={() => card.specId !== undefined && onMoveToApproved(card.id, card.specId)}
                  style={{
                    width: '100%', marginBottom: 4, fontFamily: MONO, fontSize: 10, fontWeight: 700,
                    color: '#fff', background: BLUE, border: 'none', borderRadius: 5,
                    padding: '6px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                  }}
                >
                  <Check size={10} /> Approve &amp; ticket →
                </button>
              ))}
            </div>
          )}
          {col.id === 'approved' && col.cards.length > 0 && (
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${B1}` }}>
              <button
                onClick={() => {
                  const cardId = selectedCard ?? col.cards.find(c => !c.ghost)?.id
                  if (!cardId) return
                  onMoveSelected('approved', cardId)
                  setSelectedCard(null)
                }}
                disabled={!col.cards.some(c => !c.ghost)}
                style={{
                  width: '100%', fontFamily: MONO, fontSize: 10, fontWeight: 700,
                  color: '#fff', background: GREEN, border: 'none', borderRadius: 5,
                  padding: '6px 8px', cursor: col.cards.some(c => !c.ghost) ? 'pointer' : 'not-allowed',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                  opacity: col.cards.some(c => !c.ghost) ? 1 : 0.5,
                }}
              >
                <Zap size={10} /> {selectedCard && col.cards.some(c => c.id === selectedCard) ? 'Send selected to build →' : 'Send to build →'}
              </button>
            </div>
          )}
          {col.id === 'intake' && (
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${B1}` }}>
              <button
                onClick={() => onMoveSelected('intake', 'auto')}
                style={{
                  width: '100%', fontFamily: MONO, fontSize: 10,
                  color: PURPLE, background: 'transparent', border: `1px solid ${PURPLE}`, borderRadius: 5,
                  padding: '6px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                }}
              >
                <GitBranch size={10} /> Auto-cluster →
              </button>
            </div>
          )}
        </div>
      ))}
      <style>{`@keyframes wfpulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.3);opacity:.6} }`}</style>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function RequirementsPage() {
  const [view, setView] = useState<View>('split')
  const [selectedCluster, setSelectedCluster] = useState(0)
  const [sources, setSources] = useState<Source[]>(INITIAL_SOURCES)
  const [specs, setSpecs] = useState<SpecItem[]>(INITIAL_SPECS)
  const clusters = INITIAL_CLUSTERS
  const [kanban, setKanban] = useState<KanbanCol[]>(INITIAL_KANBAN)
  const [scanning, setScanning] = useState(false)
  const [scanningSourceId, setScanningSourceId] = useState<string | null>(null)
  const [notif, setNotif] = useState<Notif | null>(null)
  const [showSources, setShowSources] = useState(false)
  const [showSignals, setShowSignals] = useState(false)
  const [showClarify, setShowClarify] = useState(false)

  const totalSignals = sources.filter(s => s.enabled).reduce((acc, s) => acc + (typeof s.count === 'number' ? s.count : 0), 0)

  const notify = useCallback((n: Notif) => {
    setNotif(n)
  }, [])

  const handleScan = useCallback(() => {
    if (scanning) return
    setScanning(true)
    const connected = sources.filter(s => s.status === 'connected')
    let idx = 0
    setScanningSourceId(connected[0]?.id ?? null)
    const interval = setInterval(() => {
      idx++
      if (idx < connected.length) {
        setScanningSourceId(connected[idx]?.id ?? null)
      } else {
        clearInterval(interval)
        setScanningSourceId(null)
      }
    }, 380)
    setSources(prev => prev.map(s => s.status === 'connected' ? { ...s, count: s.count + Math.floor(Math.random() * 12 + 3) } : s))
    setTimeout(() => {
      setScanning(false)
      setScanningSourceId(null)
      notify({ text: `Scan complete — ${Math.floor(Math.random() * 20 + 8)} new signals found`, tone: 'ok' })
    }, 2200)
  }, [scanning, sources, notify])

  const handleApprove = useCallback(() => {
    const currentSpec = specs[selectedCluster]
    if (currentSpec?.status === 'approved') {
      notify({ text: 'Spec already approved and in queue', tone: 'warn' })
      return
    }
    const key = `JIRA-${jiraCounter++}`
    setSpecs(prev => prev.map(s => s.id === selectedCluster ? { ...s, status: 'approved', jiraKey: key } : s))
    // Move from draft to approved in Kanban
    setKanban(prev => {
      const card = prev.find(c => c.id === 'draft')?.cards.find(c => c.specId === selectedCluster)
      if (!card) {
        // Spec is not in the draft column — create a synthetic card in approved
        const syntheticCard: KanbanCard = {
          id: `approved-${Date.now()}`,
          title: `${clusters[selectedCluster]?.title ?? 'Spec'} · ${key}`,
          tone: 'ok' as const,
          meta: 'just now',
          specId: selectedCluster,
        }
        return prev.map(col => {
          if (col.id === 'approved') return { ...col, cards: [syntheticCard, ...col.cards] }
          return col
        })
      }
      return prev.map(col => {
        if (col.id === 'draft') return { ...col, cards: col.cards.filter(c => c.specId !== selectedCluster) }
        if (col.id === 'approved') return { ...col, cards: [{ ...card, id: `approved-${Date.now()}`, title: `${clusters[selectedCluster]?.title ?? card.title} · ${key}`, tone: 'ok' as const, meta: 'just now' }, ...col.cards] }
        return col
      })
    })
    notify({ text: `${key} created · spec approved and moved to queue`, tone: 'ok' })
  }, [selectedCluster, specs, clusters, notify])

  const handleReject = useCallback(() => {
    setSpecs(prev => prev.map(s => s.id === selectedCluster ? { ...s, status: 'rejected' } : s))
    notify({ text: `Spec rejected — removed from active queue`, tone: 'warn' })
  }, [selectedCluster, notify])

  const handleEditSave = useCallback((updated: Partial<SpecItem>) => {
    setSpecs(prev => prev.map(s => s.id === selectedCluster ? { ...s, ...updated } : s))
    notify({ text: 'Spec updated', tone: 'ok' })
  }, [selectedCluster, notify])

  const handleClarify = useCallback((_text: string) => {
    setShowClarify(false)
    notify({ text: `Clarification request queued for review`, tone: 'info' })
  }, [notify])

  const handleMoveToApproved = useCallback((cardId: string, specId: number) => {
    const key = `JIRA-${jiraCounter++}`
    setSpecs(prev => prev.map(s => s.id === specId ? { ...s, status: 'approved', jiraKey: key } : s))
    setKanban(prev => {
      const card = prev.find(c => c.id === 'draft')?.cards.find(c => c.id === cardId)
      if (!card) return prev
      return prev.map(col => {
        if (col.id === 'draft') return { ...col, cards: col.cards.filter(c => c.id !== cardId) }
        if (col.id === 'approved') return { ...col, cards: [{ ...card, id: `approved-${Date.now()}`, title: `${card.title} · ${key}`, tone: 'ok' as const, meta: 'just now' }, ...col.cards] }
        return col
      })
    })
    notify({ text: `${key} created in Jira`, tone: 'ok' })
  }, [notify])

  const handleMoveSelected = useCallback((fromCol: string, cardId: string) => {
    if (fromCol === 'approved') {
      setKanban(prev => {
        const approvedCol = prev.find(c => c.id === 'approved')
        const card = approvedCol?.cards.find(c => c.id === cardId) ?? approvedCol?.cards.find(c => !c.ghost)
        if (!card) return prev
        return prev.map(col => {
          if (col.id === 'approved') return { ...col, cards: col.cards.filter(c => c.id !== card.id) }
          if (col.id === 'build') return { ...col, cards: [{ ...card, id: `build-${Date.now()}`, tone: 'info' as const, pulse: true, meta: 'queued' }, ...col.cards] }
          return col
        })
      })
      notify({ text: 'Spec queued for build loop — agents will start shortly', tone: 'info' })
    } else if (fromCol === 'intake') {
      notify({ text: 'Auto-clustering triggered — re-clustering signals…', tone: 'info' })
    }
  }, [notify])

  const handleViewSpecFromPipeline = useCallback((specId: number) => {
    setSelectedCluster(specId)
    setView('split')
  }, [])

  const handleOpenSpecFromMap = useCallback((id: number) => {
    setSelectedCluster(id)
    setView('split')
  }, [])

  const viewTabs: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: 'split',    label: 'Sources & Spec',  icon: <LayoutTemplate size={13} /> },
    { id: 'map',      label: 'Signal Map',       icon: <Network size={13} /> },
    { id: 'pipeline', label: 'Kanban',           icon: <GitBranch size={13} /> },
  ]

  return (
    <div style={{ padding: 24, background: BG, minHeight: '100%', fontFamily: SANS, color: T1, display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontFamily: HAND, fontSize: 30, fontWeight: 700, color: T1, margin: 0, lineHeight: 1.1 }}>Requirements</h1>
          <span style={{ fontFamily: MONO, fontSize: 11, color: T3 }}>
            {totalSignals} signals · {sources.filter(s => s.enabled).length} sources · last 24 hours
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* View toggle */}
          <div style={{ display: 'flex', background: CARD, border: `1px solid ${B1}`, borderRadius: 7, overflow: 'hidden' }}>
            {viewTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setView(tab.id)}
                style={{
                  fontFamily: MONO, fontSize: 11, fontWeight: view === tab.id ? 700 : 400,
                  color: view === tab.id ? '#fff' : T2,
                  background: view === tab.id ? BLUE : 'transparent',
                  border: 'none', padding: '7px 14px', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 5, transition: 'all 0.15s',
                }}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleScan}
            disabled={scanning}
            style={{
              fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff',
              background: scanning ? T3 : BLUE, border: 'none',
              borderRadius: 6, padding: '8px 16px', cursor: scanning ? 'wait' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
            }}
          >
            <RefreshCw size={12} style={{ animation: scanning ? 'spin 0.8s linear infinite' : 'none', flexShrink: 0 }} />
            {(() => {
              if (!scanning) return 'Scan Now'
              if (!scanningSourceId) return 'Scanning…'
              const src = sources.find(s => s.id === scanningSourceId)
              const desc = SCAN_DESCRIPTIONS[scanningSourceId] ?? ''
              return `Scanning ${src?.name ?? ''} ${desc}…`
            })()}
          </button>

          <button
            onClick={() => setShowSources(true)}
            style={{
              fontFamily: MONO, fontSize: 11, color: T2, background: 'transparent',
              border: `1px solid ${B2}`, borderRadius: 6, padding: '8px 14px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <Settings size={12} /> Configure Sources
          </button>
        </div>
      </div>

      {/* Views */}
      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, height: 'calc(100vh - 160px)' }}
        >
          {view === 'split' && (
            <SplitView
              sources={sources}
              clusters={clusters}
              specs={specs}
              selected={selectedCluster}
              onSelect={setSelectedCluster}
              onApprove={handleApprove}
              onReject={handleReject}
              onSignals={() => setShowSignals(true)}
              onClarify={() => setShowClarify(true)}
              onEditSave={handleEditSave}
            />
          )}
          {view === 'map' && (
            <SignalMapView
              clusters={clusters}
              specs={specs}
              onOpenSpec={handleOpenSpecFromMap}
            />
          )}
          {view === 'pipeline' && (
            <PipelineView
              columns={kanban}
              specs={specs}
              onMoveToApproved={handleMoveToApproved}
              onMoveSelected={handleMoveSelected}
              onViewSpec={handleViewSpecFromPipeline}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Overlays */}
      <AnimatePresence>
        {notif && <Toast key="toast" notif={notif} onDone={() => setNotif(null)} />}
        {showSources && (
          <ConfigureSourcesModal
            key="sources-modal"
            sources={sources}
            onUpdate={setSources}
            onClose={() => setShowSources(false)}
          />
        )}
        {showSignals && (
          <SignalsDrawer
            key="signals-drawer"
            spec={specs[selectedCluster]}
            onClose={() => setShowSignals(false)}
          />
        )}
        {showClarify && (
          <ClarificationModal
            key="clarify-modal"
            spec={specs[selectedCluster]}
            onSend={handleClarify}
            onClose={() => setShowClarify(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
