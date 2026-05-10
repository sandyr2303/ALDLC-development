import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { UserPlus, X, ChevronDown, Trash2, Mail, Check, Shield } from 'lucide-react'
import { SettingsShell } from '@/components/settings/settings-shell'
import { ROLES, INITIAL_MEMBERS, INITIAL_INVITES, type Member, type PendingInvite } from '@/data/settings/team'

const CARD    = 'var(--bg-elevated)'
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
const SANS    = 'var(--font-ui)'

function roleColor(role: Member['role']) {
  return ROLES.find(r => r.id === role)?.color ?? '#64748b'
}

function roleLabel(role: Member['role']) {
  return ROLES.find(r => r.id === role)?.label ?? role
}

function Avatar({ name, bg, size = 32 }: { name: string; bg: string; size?: number }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: bg, color: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.35, fontWeight: 700, flexShrink: 0,
      fontFamily: SANS,
    }}>
      {initials}
    </div>
  )
}

interface InviteModalProps { onClose: () => void; onInvite: (email: string, role: string) => void }

function InviteModal({ onClose, onInvite }: InviteModalProps) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'engineer' | 'viewer'>('engineer')
  const [error, setError] = useState('')
  const invitableRoles = ROLES.filter(r => r.id !== 'owner') as Array<{ id: 'admin' | 'engineer' | 'viewer'; label: string; description: string; level: number; color: string }>

  function submit() {
    if (!email.includes('@')) { setError('Enter a valid email address'); return }
    onInvite(email.trim(), role)
    onClose()
  }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 900,
        background: 'rgba(0,0,0,0.35)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        style={{
          background: CARD, borderRadius: 10, padding: 28, width: 440,
          boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: T1 }}>Invite team member</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 4 }}><X size={16} /></button>
        </div>

        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: T2, marginBottom: 6 }}>Email address</label>
        <input
          type="email" autoFocus value={email} onChange={e => { setEmail(e.target.value); setError('') }}
          placeholder="colleague@company.com"
          onKeyDown={e => e.key === 'Enter' && submit()}
          style={{
            width: '100%', padding: '8px 12px', borderRadius: 6, boxSizing: 'border-box',
            border: `1px solid ${error ? RED : B2}`, background: 'var(--bg-primary)',
            fontFamily: MONO, fontSize: 12, color: T1, outline: 'none', marginBottom: error ? 4 : 16,
          }}
        />
        {error && <div style={{ fontSize: 11, color: RED, marginBottom: 12 }}>{error}</div>}

        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: T2, marginBottom: 8 }}>Role</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 24 }}>
          {invitableRoles.map(r => (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 7,
                border: `1px solid ${role === r.id ? r.color : B1}`,
                background: role === r.id ? `${r.color}12` : 'transparent',
                cursor: 'pointer', textAlign: 'left',
              }}
            >
              <div style={{ width: 16, height: 16, borderRadius: '50%', border: `2px solid ${r.color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {role === r.id && <div style={{ width: 8, height: 8, borderRadius: '50%', background: r.color }} />}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: r.color }}>{r.label}</div>
                <div style={{ fontSize: 11, color: T3 }}>{r.description}</div>
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{ padding: '8px 16px', borderRadius: 6, border: `1px solid ${B2}`, background: 'none', cursor: 'pointer', fontSize: 13, color: T2 }}>Cancel</button>
          <button onClick={submit} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Mail size={13} /> Send invite
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

interface RoleDropdownProps { member: Member; onRoleChange: (id: string, role: Member['role']) => void; disabled: boolean }

function RoleDropdown({ member, onRoleChange, disabled }: RoleDropdownProps) {
  const [open, setOpen] = useState(false)
  const role = ROLES.find(r => r.id === member.role)!

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => !disabled && setOpen(o => !o)}
        disabled={disabled}
        style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '4px 8px', borderRadius: 5,
          border: `1px solid ${B1}`, background: `${role.color}12`,
          cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 600, color: role.color }}>{role.label}</span>
        {!disabled && <ChevronDown size={10} color={role.color} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            style={{
              position: 'absolute', top: '100%', left: 0, zIndex: 100, marginTop: 4,
              background: CARD, border: `1px solid ${B2}`, borderRadius: 7, padding: 4,
              boxShadow: '0 8px 24px rgba(0,0,0,0.14)', minWidth: 160,
            }}
          >
            {ROLES.filter(r => r.id !== 'owner').map(r => (
              <button
                key={r.id}
                onClick={() => { onRoleChange(member.id, r.id as Member['role']); setOpen(false) }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '7px 10px', borderRadius: 5,
                  border: 'none', background: member.role === r.id ? `${r.color}14` : 'transparent',
                  cursor: 'pointer', textAlign: 'left',
                }}
              >
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: r.color }} />
                <span style={{ fontSize: 12, fontWeight: 500, color: T1 }}>{r.label}</span>
                {member.role === r.id && <Check size={11} color={GREEN} style={{ marginLeft: 'auto' }} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {open && <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99 }} />}
    </div>
  )
}

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS)
  const [invites, setInvites] = useState<PendingInvite[]>(INITIAL_INVITES)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }, [])

  function handleInvite(email: string, role: string) {
    const invite: PendingInvite = {
      id: `i-${Date.now()}`, email, role: role as PendingInvite['role'],
      sentAt: new Date().toISOString().slice(0, 10),
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    }
    setInvites(prev => [invite, ...prev])
    showToast(`Invite sent to ${email}`)
  }

  function handleRoleChange(id: string, newRole: Member['role']) {
    setMembers(prev => prev.map(m => m.id === id ? { ...m, role: newRole } : m))
    const name = members.find(m => m.id === id)?.name ?? ''
    showToast(`${name} is now ${roleLabel(newRole)}`)
  }

  function handleRemove() {
    if (!removeId) return
    const name = members.find(m => m.id === removeId)?.name ?? ''
    setMembers(prev => prev.filter(m => m.id !== removeId))
    setRemoveId(null)
    showToast(`${name} removed from team`)
  }

  function handleRevokeInvite(id: string) {
    const email = invites.find(i => i.id === id)?.email ?? ''
    setInvites(prev => prev.filter(i => i.id !== id))
    showToast(`Invite to ${email} revoked`)
  }

  const seatsUsed = members.length
  const seatLimit = 25

  return (
    <SettingsShell title="Team & Permissions" subtitle="Manage members, roles, and pending invites for your organization.">
      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 28 }}>
        {[
          { label: 'Members', value: members.length, color: BLUE },
          { label: 'Pending invites', value: invites.length, color: AMBER },
          { label: 'Seats used', value: `${seatsUsed} / ${seatLimit}`, color: seatsUsed / seatLimit > 0.85 ? RED : GREEN },
        ].map(s => (
          <div key={s.label} style={{ background: CARD, borderRadius: 8, padding: '14px 18px', border: `1px solid ${B1}` }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: T3, marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Members header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: T1 }}>Members <span style={{ color: T3, fontWeight: 400 }}>({members.length})</span></div>
        <button
          onClick={() => setInviteOpen(true)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 7, border: 'none', background: BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
        >
          <UserPlus size={13} /> Invite member
        </button>
      </div>

      {/* Members table */}
      <div style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, overflow: 'hidden', marginBottom: 28 }}>
        {/* Table header */}
        <div style={{
          display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto',
          padding: '9px 16px', borderBottom: `1px solid ${B1}`,
          fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em',
        }}>
          <span>Member</span><span>Role</span><span>Last active</span><span>Actions</span>
        </div>
        <AnimatePresence>
          {members.map((m, i) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }}
              transition={{ delay: i * 0.04 }}
              style={{
                display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto',
                padding: '12px 16px', alignItems: 'center',
                borderBottom: i < members.length - 1 ? `1px solid ${B1}` : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={m.name} bg={m.avatarBg} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: T1 }}>{m.name}</div>
                  <div style={{ fontSize: 11, color: T3, fontFamily: MONO }}>{m.email}</div>
                </div>
              </div>
              <RoleDropdown member={m} onRoleChange={handleRoleChange} disabled={m.role === 'owner'} />
              <div style={{ fontSize: 12, color: T3 }}>{m.lastActive}</div>
              <button
                onClick={() => m.role !== 'owner' && setRemoveId(m.id)}
                disabled={m.role === 'owner'}
                title={m.role === 'owner' ? 'Cannot remove owner' : `Remove ${m.name}`}
                style={{ background: 'none', border: 'none', cursor: m.role === 'owner' ? 'default' : 'pointer', color: T3, opacity: m.role === 'owner' ? 0.25 : 1, padding: 4, borderRadius: 4, transition: 'color 0.12s' }}
                onMouseEnter={e => { if (m.role !== 'owner') (e.currentTarget as HTMLElement).style.color = RED }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = T3 }}
              >
                <Trash2 size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Pending invites */}
      {invites.length > 0 && (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: T1, marginBottom: 12 }}>
            Pending invites <span style={{ color: T3, fontWeight: 400 }}>({invites.length})</span>
          </div>
          <div style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, overflow: 'hidden', marginBottom: 28 }}>
            {invites.map((inv, i) => (
              <div key={inv.id} style={{
                display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto',
                padding: '12px 16px', alignItems: 'center',
                borderBottom: i < invites.length - 1 ? `1px solid ${B1}` : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: B1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Mail size={13} color={T3} />
                  </div>
                  <div style={{ fontSize: 13, fontFamily: MONO, color: T2 }}>{inv.email}</div>
                </div>
                <div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: roleColor(inv.role as Member['role']), background: `${roleColor(inv.role as Member['role'])}14`, padding: '2px 7px', borderRadius: 4 }}>
                    {roleLabel(inv.role as Member['role'])}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: T3 }}>Expires {inv.expiresAt}</div>
                <button
                  onClick={() => handleRevokeInvite(inv.id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 4, borderRadius: 4 }}
                  title="Revoke invite"
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = RED }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = T3 }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Role legend */}
      <div style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, padding: '16px 18px' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Shield size={11} /> Role permissions
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px 24px' }}>
          {ROLES.map(r => (
            <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: r.color, marginTop: 3, flexShrink: 0 }} />
              <div>
                <span style={{ fontSize: 12, fontWeight: 600, color: r.color }}>{r.label}</span>
                <span style={{ fontSize: 11, color: T3 }}> — {r.description}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Remove confirm modal */}
      <AnimatePresence>
        {removeId && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={e => { if (e.target === e.currentTarget) setRemoveId(null) }}
          >
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              style={{ background: CARD, borderRadius: 10, padding: 24, width: 360, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, color: T1, marginBottom: 8 }}>Remove member?</div>
              <div style={{ fontSize: 13, color: T2, marginBottom: 20 }}>
                <strong>{members.find(m => m.id === removeId)?.name}</strong> will lose access immediately. You can re-invite them later.
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button onClick={() => setRemoveId(null)} style={{ padding: '7px 14px', borderRadius: 6, border: `1px solid ${B2}`, background: 'none', cursor: 'pointer', fontSize: 13, color: T2 }}>Cancel</button>
                <button onClick={handleRemove} style={{ padding: '7px 14px', borderRadius: 6, border: 'none', background: RED, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Remove</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invite modal */}
      <AnimatePresence>
        {inviteOpen && <InviteModal onClose={() => setInviteOpen(false)} onInvite={handleInvite} />}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            initial={{ opacity: 0, y: -12, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: -8, x: '-50%' }}
            style={{
              position: 'fixed', top: 20, left: '50%', zIndex: 999,
              background: '#e8f5ea', border: '1px solid #b6ddb8', borderRadius: 8,
              padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 8,
              boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
            }}
          >
            <Check size={13} color={GREEN} />
            <span style={{ fontFamily: MONO, fontSize: 12, color: T1 }}>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </SettingsShell>
  )
}
