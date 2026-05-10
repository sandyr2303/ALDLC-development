import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, Settings, Bell, Keyboard, Puzzle, ToggleLeft, ToggleRight,
  ChevronDown, X, ExternalLink, Wrench, Check,
} from 'lucide-react'
import { SettingsShell } from '@/components/settings/settings-shell'
import {
  EXTENSIONS, KEYBINDINGS, GENERAL_DEFAULTS, NOTIFICATION_DEFAULTS,
  type Extension,
} from '@/data/settings/preferences'

const CARD    = 'var(--bg-elevated)'
const SURFACE = 'var(--bg-secondary)'
const B1      = 'var(--border-subtle)'
const B2      = 'var(--border-default)'
const T1      = 'var(--text-primary)'
const T2      = 'var(--text-secondary)'
const T3      = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const AMBER   = 'var(--warning)'
const PURPLE  = 'var(--agent-security)'
const MONO    = 'var(--font-mono)'
const SANS    = 'var(--font-ui)'

type Category = 'general' | 'notifications' | 'keybindings' | 'extensions'

interface NavItem { id: Category; label: string; Icon: typeof Settings; count?: number }

const NAV_ITEMS: NavItem[] = [
  { id: 'general',       label: 'General',         Icon: Settings },
  { id: 'notifications', label: 'Notifications',   Icon: Bell },
  { id: 'keybindings',   label: 'Keybindings',     Icon: Keyboard },
  { id: 'extensions',    label: 'Extensions & MCP', Icon: Puzzle },
]

const CATEGORY_COLORS: Record<string, string> = {
  'Source Control': BLUE, 'Issue Tracker': AMBER, 'Communication': GREEN, 'Documentation': PURPLE,
}

// ── Toggle component ──────────────────────────────────────────────────────────

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
    >
      {value
        ? <ToggleRight size={22} color={BLUE} />
        : <ToggleLeft size={22} color={T3} />
      }
    </button>
  )
}

// ── Select component ──────────────────────────────────────────────────────────

function Select<T extends string>({ value, options, onChange }: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <select
        value={value}
        onChange={e => onChange(e.target.value as T)}
        style={{
          appearance: 'none', padding: '5px 28px 5px 10px', borderRadius: 6,
          border: `1px solid ${B2}`, background: CARD, color: T1,
          fontFamily: MONO, fontSize: 11, cursor: 'pointer', outline: 'none',
        }}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={11} color={T3} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
    </div>
  )
}

// ── Setting row ───────────────────────────────────────────────────────────────

function SettingRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 0', borderBottom: `1px solid ${B1}` }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 500, color: T1 }}>{label}</div>
        {description && <div style={{ fontSize: 11, color: T3, marginTop: 2 }}>{description}</div>}
      </div>
      <div style={{ flexShrink: 0 }}>{children}</div>
    </div>
  )
}

// ── Extension configure drawer ────────────────────────────────────────────────

interface ConfigDrawerProps { ext: Extension; onClose: () => void }

function ConfigDrawer({ ext, onClose }: ConfigDrawerProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(ext.configFields.map(f => [f.key, '']))
  )
  const [saved, setSaved] = useState(false)

  function save() {
    setSaved(true)
    setTimeout(() => { setSaved(false); onClose() }, 1200)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <motion.div
        initial={{ x: 400 }} animate={{ x: 0 }} exit={{ x: 400 }} transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        style={{ width: 420, height: '100%', background: CARD, borderLeft: `1px solid ${B1}`, padding: '24px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 22 }}>{ext.icon}</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: T1 }}>{ext.name}</div>
            <div style={{ fontSize: 11, color: T3 }}>v{ext.version} by {ext.author}</div>
          </div>
          <button onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 4 }}><X size={16} /></button>
        </div>

        <div style={{ fontSize: 13, color: T2 }}>{ext.description}</div>

        {/* Tools list */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
            {ext.toolCount} tools exposed
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {ext.tools.map(t => (
              <span key={t} style={{ fontSize: 10, fontFamily: MONO, color: BLUE, background: `${BLUE}12`, border: `1px solid ${BLUE}30`, borderRadius: 4, padding: '2px 7px' }}>{t}</span>
            ))}
          </div>
        </div>

        {/* Config fields */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>Configuration</div>
          {ext.configFields.map(field => (
            <div key={field.key} style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: T2, marginBottom: 5 }}>{field.label}</label>
              {field.type === 'textarea'
                ? <textarea
                    placeholder={field.placeholder}
                    value={values[field.key]}
                    onChange={e => setValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                    rows={4}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${B2}`, background: SURFACE, fontFamily: MONO, fontSize: 11, color: T1, outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                  />
                : <input
                    type={field.type}
                    placeholder={field.placeholder}
                    value={values[field.key]}
                    onChange={e => setValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${B2}`, background: SURFACE, fontFamily: MONO, fontSize: 11, color: T1, outline: 'none', boxSizing: 'border-box' }}
                  />
              }
            </div>
          ))}
        </div>

        <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: `1px solid ${B1}`, display: 'flex', gap: 8 }}>
          <button
            onClick={save}
            style={{ flex: 1, padding: '9px', borderRadius: 7, border: 'none', background: saved ? GREEN : BLUE, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            {saved ? <><Check size={13} /> Saved!</> : 'Save configuration'}
          </button>
          <button onClick={onClose} style={{ padding: '9px 14px', borderRadius: 7, border: `1px solid ${B2}`, background: 'none', cursor: 'pointer', fontSize: 13, color: T2 }}>Cancel</button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ── Section: General ──────────────────────────────────────────────────────────

function GeneralSection() {
  const [settings, setSettings] = useState(GENERAL_DEFAULTS)

  function set<K extends keyof typeof GENERAL_DEFAULTS>(k: K, v: typeof GENERAL_DEFAULTS[K]) {
    setSettings(prev => ({ ...prev, [k]: v }))
  }

  return (
    <div>
      <SettingRow label="Default requirements view" description="View shown when navigating to /requirements">
        <Select value={settings.defaultRequirementsView} onChange={v => set('defaultRequirementsView', v)}
          options={[{ value: 'split', label: 'Split view' }, { value: 'map', label: 'Signal map' }, { value: 'pipeline', label: 'Pipeline' }]} />
      </SettingRow>
      <SettingRow label="Default monitoring view" description="Initial view on the monitoring page">
        <Select value={settings.defaultMonitoringView} onChange={v => set('defaultMonitoringView', v)}
          options={[{ value: 'list', label: 'Incident list' }, { value: 'topology', label: 'Topology map' }]} />
      </SettingRow>
      <SettingRow label="Agent verbosity" description="How much detail agent run logs show">
        <Select value={settings.agentVerbosity} onChange={v => set('agentVerbosity', v)}
          options={[{ value: 'minimal', label: 'Minimal' }, { value: 'normal', label: 'Normal' }, { value: 'verbose', label: 'Verbose' }]} />
      </SettingRow>
      <SettingRow label="Auto-approve threshold" description={`Specs with confidence ≥ ${settings.autoApproveThreshold}% skip manual review`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="range" min={70} max={100} value={settings.autoApproveThreshold}
            onChange={e => set('autoApproveThreshold', Number(e.target.value))}
            style={{ width: 100 }}
          />
          <span style={{ fontFamily: MONO, fontSize: 12, color: T1, minWidth: 36 }}>{settings.autoApproveThreshold}%</span>
        </div>
      </SettingRow>
      <SettingRow label="Compact density" description="Reduce padding and font sizes throughout the UI">
        <Toggle value={settings.compactDensity} onChange={v => set('compactDensity', v)} />
      </SettingRow>
    </div>
  )
}

// ── Section: Notifications ────────────────────────────────────────────────────

function NotificationsSection() {
  const [settings, setSettings] = useState(NOTIFICATION_DEFAULTS)

  function set<K extends keyof typeof NOTIFICATION_DEFAULTS>(k: K, v: typeof NOTIFICATION_DEFAULTS[K]) {
    setSettings(prev => ({ ...prev, [k]: v }))
  }

  const groups = [
    {
      title: 'Email notifications',
      items: [
        { key: 'emailOnIncident' as const, label: 'New incident', description: 'When a P0/P1 incident is created' },
        { key: 'emailOnApprovalRequired' as const, label: 'Approval required', description: 'When a spec needs your review' },
        { key: 'emailOnBuildComplete' as const, label: 'Build complete', description: 'When an agent build finishes' },
        { key: 'emailOnWeeklyDigest' as const, label: 'Weekly digest', description: 'Activity summary every Monday' },
      ],
    },
    {
      title: 'Browser push notifications',
      items: [
        { key: 'browserOnIncident' as const, label: 'New incident', description: 'Real-time browser push' },
        { key: 'browserOnApprovalRequired' as const, label: 'Approval required', description: 'Real-time browser push' },
        { key: 'browserOnBuildComplete' as const, label: 'Build complete', description: 'Real-time browser push' },
      ],
    },
  ]

  return (
    <div>
      {groups.map(g => (
        <div key={g.title} style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{g.title}</div>
          {g.items.map(item => (
            <SettingRow key={item.key} label={item.label} description={item.description}>
              <Toggle value={settings[item.key] as boolean} onChange={v => set(item.key, v)} />
            </SettingRow>
          ))}
        </div>
      ))}
      <div style={{ marginBottom: 4, fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Slack webhook</div>
      <SettingRow label="Webhook URL" description="Post notifications to a Slack channel via incoming webhook">
        <input
          type="url"
          value={settings.slackWebhookUrl}
          onChange={e => set('slackWebhookUrl', e.target.value)}
          placeholder="https://hooks.slack.com/services/..."
          style={{ width: 260, padding: '6px 10px', borderRadius: 6, border: `1px solid ${B2}`, background: CARD, fontFamily: MONO, fontSize: 11, color: T1, outline: 'none' }}
        />
      </SettingRow>
    </div>
  )
}

// ── Section: Keybindings ──────────────────────────────────────────────────────

function KeybindingsSection() {
  return (
    <div>
      <div style={{ fontSize: 12, color: T3, marginBottom: 16 }}>
        Custom keybindings are not yet configurable — below are the current defaults.
      </div>
      <div style={{ background: CARD, borderRadius: 10, border: `1px solid ${B1}`, overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: '9px 16px', borderBottom: `1px solid ${B1}`, fontSize: 11, fontWeight: 700, color: T3, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          <span>Action</span><span>Shortcut</span>
        </div>
        {KEYBINDINGS.map((kb, i) => (
          <div key={kb.action} style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: '11px 16px', alignItems: 'center', borderBottom: i < KEYBINDINGS.length - 1 ? `1px solid ${B1}` : 'none' }}>
            <span style={{ fontSize: 13, color: T2 }}>{kb.action}</span>
            <kbd style={{ fontFamily: MONO, fontSize: 12, color: T1, background: SURFACE, border: `1px solid ${B2}`, borderRadius: 5, padding: '3px 8px', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}>{kb.key}</kbd>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, fontSize: 12, color: T3 }}>
        Custom keybinding support is planned for a future release.{' '}
        <button style={{ background: 'none', border: 'none', color: BLUE, cursor: 'pointer', fontSize: 12, padding: 0 }}>Vote on GitHub →</button>
      </div>
    </div>
  )
}

// ── Section: Extensions ───────────────────────────────────────────────────────

interface ExtensionsProps {
  search: string
  extensions: Extension[]
  onToggle: (id: string) => void
  onConfigure: (ext: Extension) => void
}

function ExtensionsSection({ search, extensions, onToggle, onConfigure }: ExtensionsProps) {
  const categories = useMemo(() => {
    const filtered = extensions.filter(e =>
      !search || e.name.toLowerCase().includes(search.toLowerCase()) || e.description.toLowerCase().includes(search.toLowerCase())
    )
    return ['Source Control', 'Issue Tracker', 'Communication', 'Documentation'].map(cat => ({
      cat, exts: filtered.filter(e => e.category === cat),
    })).filter(g => g.exts.length > 0)
  }, [extensions, search])

  const enabledCount = extensions.filter(e => e.enabled).length

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <div style={{ fontSize: 13, color: T2 }}>
          <strong style={{ color: T1 }}>{enabledCount}</strong> of {extensions.length} extensions enabled
        </div>
        <button style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 6, border: `1px solid ${B2}`, background: 'transparent', cursor: 'pointer', fontSize: 12, color: T2 }}>
          <ExternalLink size={11} /> Browse marketplace
        </button>
      </div>

      {categories.map(({ cat, exts }) => (
        <div key={cat} style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: CATEGORY_COLORS[cat] ?? T3, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: MONO, marginBottom: 8 }}>
            {cat}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {exts.map(ext => (
              <motion.div
                key={ext.id}
                layout
                style={{
                  background: CARD, borderRadius: 10,
                  border: `1px solid ${ext.enabled ? (CATEGORY_COLORS[ext.category] + '40') : B1}`,
                  padding: '14px 16px',
                  opacity: ext.enabled ? 1 : 0.7,
                  transition: 'border-color 0.2s, opacity 0.2s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <span style={{ fontSize: 24, flexShrink: 0 }}>{ext.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: T1 }}>{ext.name}</span>
                      <span style={{ fontSize: 10, color: T3, fontFamily: MONO }}>v{ext.version}</span>
                      {ext.author === 'Anthropic' && (
                        <span style={{ fontSize: 9, fontWeight: 700, color: BLUE, background: `${BLUE}14`, border: `1px solid ${BLUE}30`, borderRadius: 20, padding: '1px 6px', fontFamily: MONO }}>OFFICIAL</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: T2, marginBottom: 8, lineHeight: 1.5 }}>{ext.description}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {ext.tools.slice(0, 5).map(t => (
                        <span key={t} style={{ fontSize: 10, fontFamily: MONO, color: CATEGORY_COLORS[ext.category] ?? T3, background: `${CATEGORY_COLORS[ext.category] ?? T3}12`, borderRadius: 3, padding: '1px 6px' }}>{t}</span>
                      ))}
                      {ext.tools.length > 5 && (
                        <span style={{ fontSize: 10, fontFamily: MONO, color: T3 }}>+{ext.tools.length - 5} more</span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0, alignItems: 'flex-end' }}>
                    <Toggle value={ext.enabled} onChange={() => onToggle(ext.id)} />
                    {ext.enabled && (
                      <button
                        onClick={() => onConfigure(ext)}
                        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 9px', borderRadius: 5, border: `1px solid ${B2}`, background: 'transparent', cursor: 'pointer', fontSize: 11, color: T2 }}
                      >
                        <Wrench size={10} /> Configure
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function PreferencesPage() {
  const [category, setCategory] = useState<Category>('extensions')
  const [search, setSearch] = useState('')
  const [extensions, setExtensions] = useState<Extension[]>(EXTENSIONS)
  const [configuring, setConfiguring] = useState<Extension | null>(null)

  function toggleExtension(id: string) {
    setExtensions(prev => prev.map(e => e.id === id ? { ...e, enabled: !e.enabled } : e))
  }

  const enabledCount = extensions.filter(e => e.enabled).length

  const activeCategory = NAV_ITEMS.find(n => n.id === category)!

  return (
    <SettingsShell title="Preferences" subtitle="Configure the editor, notifications, keybindings, and MCP extension integrations.">
      <div style={{ display: 'flex', gap: 24, minHeight: 500 }}>

        {/* Category sidebar */}
        <nav style={{ width: 180, flexShrink: 0 }}>
          {/* Search (extension filter) */}
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <Search size={12} color={T3} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              value={search}
              onChange={e => { setSearch(e.target.value); if (e.target.value) setCategory('extensions') }}
              placeholder="Filter settings…"
              style={{ width: '100%', padding: '6px 10px 6px 26px', borderRadius: 6, border: `1px solid ${B1}`, background: CARD, fontFamily: SANS, fontSize: 12, color: T1, outline: 'none', boxSizing: 'border-box' }}
            />
            {search && <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: T3 }}><X size={11} /></button>}
          </div>

          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = category === id && !search
            const badge = id === 'extensions' ? enabledCount : undefined
            return (
              <button
                key={id}
                onClick={() => { setCategory(id); setSearch('') }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px 10px', borderRadius: 6,
                  border: 'none', background: active ? `${BLUE}14` : 'transparent',
                  color: active ? BLUE : T2, cursor: 'pointer', fontSize: 13, textAlign: 'left',
                  fontWeight: active ? 600 : 400, marginBottom: 2,
                  borderLeft: active ? `2px solid ${BLUE}` : '2px solid transparent',
                }}
              >
                <Icon size={13} strokeWidth={active ? 2.2 : 1.8} />
                <span style={{ flex: 1 }}>{label}</span>
                {badge !== undefined && (
                  <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', fontWeight: 700, color: BLUE, background: `${BLUE}18`, borderRadius: 10, padding: '1px 6px', marginLeft: 'auto' }}>{badge}</span>
                )}
              </button>
            )
          })}

          {search && (
            <div style={{ marginTop: 4, fontSize: 11, color: T3, padding: '0 4px' }}>
              Showing extensions matching "<em>{search}</em>"
            </div>
          )}
        </nav>

        {/* Content area */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, paddingBottom: 14, borderBottom: `1px solid ${B1}` }}>
            <activeCategory.Icon size={15} color={T2} />
            <span style={{ fontSize: 14, fontWeight: 700, color: T1 }}>{activeCategory.label}</span>
            {search && (
              <span style={{ fontSize: 12, color: T3 }}>· filtered by "{search}"</span>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={category + search} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {(category === 'general' && !search) && <GeneralSection />}
              {(category === 'notifications' && !search) && <NotificationsSection />}
              {(category === 'keybindings' && !search) && <KeybindingsSection />}
              {(category === 'extensions' || search) && (
                <ExtensionsSection
                  search={search}
                  extensions={extensions}
                  onToggle={toggleExtension}
                  onConfigure={setConfiguring}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Configure drawer */}
      <AnimatePresence>
        {configuring && <ConfigDrawer ext={configuring} onClose={() => setConfiguring(null)} />}
      </AnimatePresence>
    </SettingsShell>
  )
}
