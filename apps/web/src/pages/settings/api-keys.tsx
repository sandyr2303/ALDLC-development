import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Copy, Trash2, Check, X, AlertTriangle, Eye, EyeOff, Shield } from 'lucide-react'
import { SettingsShell } from '@/components/settings/settings-shell'
import { INITIAL_KEYS, AVAILABLE_SCOPES, type ApiKey } from '@/data/settings/api-keys'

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
const MONO    = 'var(--font-mono)'

const SCOPE_COLORS: Record<string, string> = {
  'Requirements': BLUE, 'Build': '#7c5cbf', 'Monitoring': AMBER, 'Admin': RED,
}

// Group scopes by category
const SCOPES_BY_CATEGORY = AVAILABLE_SCOPES.reduce<Record<string, typeof AVAILABLE_SCOPES>>((acc, s) => {
  if (!acc[s.category]) acc[s.category] = []
  acc[s.category].push(s)
  return acc
}, {})

function generateKey(prefix: string) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const rand = Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  return `${prefix}${rand}`
}

interface CreateModalProps { onClose: () => void; onCreated: (key: ApiKey, secret: string) => void }

function CreateModal({ onClose, onCreated }: CreateModalProps) {
  const [name, setName] = useState('')
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['read:specs'])
  const [error, setError] = useState('')

  function toggleScope(id: string) {
    if (id === 'admin') {
      setSelectedScopes(prev => prev.includes('admin') ? prev.filter(s => s !== 'admin') : ['admin'])
      return
    }
    setSelectedScopes(prev =>
      prev.includes(id) ? prev.filter(s => s !== id && s !== 'admin') : [...prev.filter(s => s !== 'admin'), id]
    )
  }

  function submit() {
    if (!name.trim()) { setError('Key name is required'); return }
    if (selectedScopes.length === 0) { setError('Select at least one scope'); return }
    const prefix = `aldlc_${name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 8)}_`
    const secret = generateKey(prefix)
    const key: ApiKey = {
      id: `k-${Date.now()}`,
      name: name.trim(),
      prefix,
      scopes: selectedScopes,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsed: null,
      createdBy: 'You',
    }
    onCreated(key, secret)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        style={{ background: CARD, borderRadius: 12, padding: 28, width: 520, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: T1 }}>Create API key</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 4 }}><X size={16} /></button>
        </div>

        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: T2, marginBottom: 6 }}>Key name</label>
        <input
          autoFocus value={name} onChange={e => { setName(e.target.value); setError('') }}
          placeholder="e.g. Production CI/CD, Staging Monitor"
          style={{ width: '100%', padding: '8px 12px', borderRadius: 6, boxSizing: 'border-box', border: `1px solid ${error ? RED : B2}`, background: 'var(--bg-primary)', fontFamily: MONO, fontSize: 12, color: T1, outline: 'none', marginBottom: 20 }}
        />

        <div style={{ fontSize: 12, fontWeight: 600, color: T2, marginBottom: 10 }}>Scopes</div>
        {Object.entries(SCOPES_BY_CATEGORY).map(([cat, scopes]) => (
          <div key={cat} style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: SCOPE_COLORS[cat] ?? T3, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: MONO, marginBottom: 6 }}>{cat}</div>
            {scopes.map(s => {
              const checked = selectedScopes.includes(s.id)
              const isAdmin = s.id === 'admin'
              return (
                <button
                  key={s.id}
                  onClick={() => toggleScope(s.id)}
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%', padding: '8px 10px', borderRadius: 6,
                    border: `1px solid ${checked ? (isAdmin ? RED : BLUE) : B1}`,
                    background: checked ? (isAdmin ? `${RED}10` : `${BLUE}10`) : 'transparent',
                    cursor: 'pointer', textAlign: 'left', marginBottom: 5,
                  }}
                >
                  <div style={{
                    width: 14, height: 14, borderRadius: 3, marginTop: 1,
                    border: `2px solid ${checked ? (isAdmin ? RED : BLUE) : B2}`,
                    background: checked ? (isAdmin ? RED : BLUE) : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    {checked && <Check size={9} color="#fff" strokeWidth={3} />}
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: isAdmin ? RED : T1, fontFamily: MONO }}>{s.label}</div>
                    <div style={{ fontSize: 11, color: T3 }}>{s.description}</div>
                  </div>
                </button>
              )
            })}
          </div>
        ))}

        {error && <div style={{ fontSize: 11, color: RED, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 5 }}><AlertTriangle size={11} />{error}</div>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8, paddingTop: 16, borderTop: `1px solid ${B1}` }}>
          <button onClick={onClose} style={{ padding: '8px 16px', borderRadius: 6, border: `1px solid ${B2}`, background: 'none', cursor: 'pointer', fontSize: 13, color: T2 }}>Cancel</button>
          <button onClick={submit} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Plus size={13} /> Create key
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

interface NewKeyRevealProps { keyName: string; secret: string; onClose: () => void }

function NewKeyReveal({ keyName, secret, onClose }: NewKeyRevealProps) {
  const [copied, setCopied] = useState(false)
  const [visible, setVisible] = useState(false)

  function copy() {
    navigator.clipboard.writeText(secret).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 910, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ background: CARD, borderRadius: 12, padding: 28, width: 500, boxShadow: '0 24px 70px rgba(0,0,0,0.2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Check size={18} color={GREEN} />
          <div style={{ fontWeight: 700, fontSize: 15, color: T1 }}>API key created: {keyName}</div>
        </div>
        <div style={{ fontSize: 13, color: AMBER, background: `${AMBER}14`, border: `1px solid ${AMBER}40`, borderRadius: 7, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>Copy this key now. It won't be shown again — if lost you'll need to create a new one.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: SURFACE, borderRadius: 7, padding: '10px 12px', marginBottom: 20 }}>
          <code style={{ flex: 1, fontFamily: MONO, fontSize: 11, color: T1, wordBreak: 'break-all', letterSpacing: '0.03em' }}>
            {visible ? secret : secret.slice(0, 12) + '•'.repeat(32)}
          </code>
          <button onClick={() => setVisible(v => !v)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 4, flexShrink: 0 }}>
            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button
            onClick={copy}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${copied ? GREEN : B2}`, background: copied ? `${GREEN}14` : 'transparent', cursor: 'pointer', fontSize: 11, color: copied ? GREEN : T2, flexShrink: 0 }}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{ padding: '8px 18px', borderRadius: 7, border: 'none', background: BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Done</button>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>(INITIAL_KEYS)
  const [createOpen, setCreateOpen] = useState(false)
  const [newKeyReveal, setNewKeyReveal] = useState<{ key: ApiKey; secret: string } | null>(null)
  const [revokeId, setRevokeId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }, [])

  function handleCreated(key: ApiKey, secret: string) {
    setKeys(prev => [key, ...prev])
    setCreateOpen(false)
    setNewKeyReveal({ key, secret })
  }

  function handleRevoke() {
    if (!revokeId) return
    const name = keys.find(k => k.id === revokeId)?.name ?? ''
    setKeys(prev => prev.filter(k => k.id !== revokeId))
    setRevokeId(null)
    showToast(`"${name}" revoked`)
  }

  function handleCopyPrefix(key: ApiKey) {
    navigator.clipboard.writeText(key.prefix + '••••••••••••••••').catch(() => {})
    setCopiedId(key.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <SettingsShell title="API Keys" subtitle="Create and manage API keys for CI/CD pipelines, integrations, and service-to-service calls.">

      {/* Security notice */}
      <div style={{ background: `${AMBER}10`, border: `1px solid ${AMBER}40`, borderRadius: 9, padding: '12px 16px', marginBottom: 24, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <Shield size={14} color={AMBER} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 12, color: T2 }}>
          API keys carry full scope access — never commit them to version control.
          Rotate keys every 90 days. Prefer scoped keys over admin keys for all integrations.
        </div>
      </div>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: T1 }}>Active keys <span style={{ color: T3, fontWeight: 400 }}>({keys.length})</span></div>
        <button
          onClick={() => setCreateOpen(true)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 7, border: 'none', background: BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
        >
          <Plus size={13} /> Create new key
        </button>
      </div>

      {/* Keys list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
        <AnimatePresence>
          {keys.map((key, i) => (
            <motion.div
              key={key.id}
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 12 }}
              transition={{ delay: i * 0.04 }}
              style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, padding: '14px 16px' }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                {/* Key info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: T1 }}>{key.name}</span>
                    <span style={{ fontSize: 11, fontFamily: MONO, color: T3, background: SURFACE, border: `1px solid ${B1}`, borderRadius: 4, padding: '1px 7px' }}>{key.prefix}••••</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                    {key.scopes.map(s => {
                      const scope = AVAILABLE_SCOPES.find(sc => sc.id === s)
                      const color = SCOPE_COLORS[scope?.category ?? ''] ?? T3
                      return (
                        <span key={s} style={{ fontSize: 10, fontFamily: MONO, fontWeight: 600, color, background: `${color}14`, border: `1px solid ${color}30`, borderRadius: 4, padding: '1px 6px' }}>{s}</span>
                      )
                    })}
                  </div>
                  <div style={{ fontSize: 11, color: T3 }}>
                    Created {key.createdAt} by {key.createdBy}
                    {key.lastUsed ? ` · Last used ${key.lastUsed}` : ' · Never used'}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    onClick={() => handleCopyPrefix(key)}
                    title="Copy key reference"
                    style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', borderRadius: 6, border: `1px solid ${copiedId === key.id ? GREEN : B2}`, background: copiedId === key.id ? `${GREEN}12` : 'transparent', cursor: 'pointer', fontSize: 11, color: copiedId === key.id ? GREEN : T2 }}
                  >
                    {copiedId === key.id ? <Check size={11} /> : <Copy size={11} />}
                    {copiedId === key.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    onClick={() => setRevokeId(key.id)}
                    title="Revoke key"
                    style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', borderRadius: 6, border: `1px solid ${B2}`, background: 'transparent', cursor: 'pointer', fontSize: 11, color: T3 }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = RED; (e.currentTarget as HTMLElement).style.borderColor = RED }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = T3; (e.currentTarget as HTMLElement).style.borderColor = B2 }}
                  >
                    <Trash2 size={11} /> Revoke
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Scope legend */}
      <div style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, padding: '16px 18px' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>Available scopes</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px 24px' }}>
          {AVAILABLE_SCOPES.map(s => {
            const color = SCOPE_COLORS[s.category] ?? T3
            return (
              <div key={s.id} style={{ display: 'flex', gap: 8 }}>
                <span style={{ fontSize: 11, fontFamily: MONO, fontWeight: 600, color, background: `${color}12`, border: `1px solid ${color}30`, borderRadius: 3, padding: '1px 6px', flexShrink: 0 }}>{s.id}</span>
                <span style={{ fontSize: 11, color: T3 }}>{s.description}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Create modal */}
      <AnimatePresence>
        {createOpen && <CreateModal onClose={() => setCreateOpen(false)} onCreated={handleCreated} />}
      </AnimatePresence>

      {/* New key reveal */}
      <AnimatePresence>
        {newKeyReveal && (
          <NewKeyReveal
            keyName={newKeyReveal.key.name}
            secret={newKeyReveal.secret}
            onClose={() => setNewKeyReveal(null)}
          />
        )}
      </AnimatePresence>

      {/* Revoke confirm */}
      <AnimatePresence>
        {revokeId && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={e => { if (e.target === e.currentTarget) setRevokeId(null) }}
          >
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              style={{ background: CARD, borderRadius: 10, padding: 24, width: 360, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, color: T1, marginBottom: 8 }}>Revoke key?</div>
              <div style={{ fontSize: 13, color: T2, marginBottom: 20 }}>
                <strong>{keys.find(k => k.id === revokeId)?.name}</strong> will stop working immediately. Any services using it will lose access.
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button onClick={() => setRevokeId(null)} style={{ padding: '7px 14px', borderRadius: 6, border: `1px solid ${B2}`, background: 'none', cursor: 'pointer', fontSize: 13, color: T2 }}>Cancel</button>
                <button onClick={handleRevoke} style={{ padding: '7px 14px', borderRadius: 6, border: 'none', background: RED, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Revoke key</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div key={toast} initial={{ opacity: 0, y: -12, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: -8, x: '-50%' }}
            style={{ position: 'fixed', top: 20, left: '50%', zIndex: 999, background: '#e8f5ea', border: '1px solid #b6ddb8', borderRadius: 8, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 8, boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}
          >
            <Check size={13} color={GREEN} />
            <span style={{ fontFamily: MONO, fontSize: 12, color: T1 }}>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </SettingsShell>
  )
}
