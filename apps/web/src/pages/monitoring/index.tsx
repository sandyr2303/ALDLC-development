import { useState, useRef, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router'
import { X, List, Network, Crosshair } from 'lucide-react'

// ── Design tokens ──────────────────────────────────────────────────────────────
const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const ELEVATED= 'var(--bg-elevated)'
const BORDER1 = 'var(--border-subtle)'
const BORDER2 = 'var(--border-default)'
const TEXT1   = 'var(--text-primary)'
const TEXT2   = 'var(--text-secondary)'
const TEXT3   = 'var(--text-muted)'
const BLUE    = '#3f6db0'
const GREEN   = '#4f8a55'
const AMBER   = '#c08a2c'
const RED     = '#b84a3a'
const PURPLE  = '#8050a8'
const MONO    = 'var(--font-mono)'
const SYNE    = 'var(--font-display)'
const INTER   = 'var(--font-ui)'

// ── Types ─────────────────────────────────────────────────────────────────────
type MonitorView = 'incidents' | 'topology' | 'warroom'

interface Incident {
  sev: string; sevColor: string; svc: string; desc: string
  status: 'OPEN' | 'RESOLVED'; statusPulse?: boolean
  action: string; resolved: string; dur: string
}

// ── Data ──────────────────────────────────────────────────────────────────────
const INCIDENTS: Incident[] = [
  { sev: 'P2', sevColor: AMBER,  svc: 'email-service', desc: 'SMTP timeout errors',         status: 'OPEN',     statusPulse: true, action: 'investigating…',       resolved: '—',      dur: '—'   },
  { sev: 'P2', sevColor: AMBER,  svc: 'payments-api',  desc: 'API error rate 40%',           status: 'RESOLVED',                   action: 'auto-fix · PR #241',   resolved: '2h ago', dur: '4m'  },
  { sev: 'P3', sevColor: PURPLE, svc: 'auth-service',  desc: 'JWT validation timeout',       status: 'RESOLVED',                   action: 'auto-fix · PR #238',   resolved: '1d ago', dur: '7m'  },
  { sev: 'P1', sevColor: RED,    svc: 'orders-db',     desc: 'connection pool exhausted',    status: 'RESOLVED',                   action: 'escalated · manual',   resolved: '2d ago', dur: '22m' },
  { sev: 'P3', sevColor: PURPLE, svc: 'search-svc',    desc: 'elasticsearch slow query',     status: 'RESOLVED',                   action: 'auto-fix · PR #224',   resolved: '4d ago', dur: '9m'  },
  { sev: 'P2', sevColor: AMBER,  svc: 'notification',  desc: 'SendGrid rate limit exceeded', status: 'RESOLVED',                   action: 'fix ready for review', resolved: '5d ago', dur: '12m' },
]

const DRAWER_TIMELINE = [
  { time: '09:14:02', text: 'PagerDuty alert fired — SMTP timeout rate > 20%'                 },
  { time: '09:14:05', text: 'Monitor Agent woke up — pulling error logs from CloudWatch'       },
  { time: '09:14:18', text: 'Correlated with Datadog APM — timeout spike on SendGrid endpoint' },
  { time: '09:14:31', text: 'Root cause identified: TLS handshake failure on SMTP relay'       },
  { time: '09:14:44', text: 'Proposed fix generated — retry with alternate SMTP relay'         },
]

const STAT_CARDS = [
  { label: 'SYSTEM',            value: '1 incident', sub: 'email-service · 8m', pulse: true, pulseColor: RED },
  { label: 'OPEN',              value: '1',           sub: 'P2 · investigating'                              },
  { label: 'AI INVESTIGATIONS', value: '3 today',     sub: 'avg root cause: 4m'                             },
  { label: 'AUTO-RESOLVED',     value: '2 / week',    sub: 'mttr down 68%'                                  },
]

// ── Topology data ─────────────────────────────────────────────────────────────
interface TopoNode {
  id: string; label: string; x: number; y: number
  status: 'ok' | 'warn' | 'err'; note?: string; pulse?: boolean
}

const TOPO_NODES: TopoNode[] = [
  { id: 'edge',      label: 'edge / cdn',   x: 15, y: 20, status: 'ok'                         },
  { id: 'gateway',   label: 'gateway',      x: 42, y: 20, status: 'ok'                         },
  { id: 'auth',      label: 'auth-service', x: 42, y: 52, status: 'ok'                         },
  { id: 'payments',  label: 'payments-api', x: 66, y: 30, status: 'ok', note: 'fixed 2h ago'  },
  { id: 'orders',    label: 'orders-svc',   x: 66, y: 68, status: 'ok'                         },
  { id: 'ordersdb',  label: 'orders-db',    x: 85, y: 48, status: 'ok'                         },
  { id: 'email',     label: 'email-service',x: 22, y: 76, status: 'err', note: 'P2 · 8m open', pulse: true },
  { id: 'search',    label: 'search-svc',   x: 50, y: 88, status: 'ok'                         },
  { id: 'analytics', label: 'analytics',    x: 80, y: 86, status: 'warn'                       },
]

const TOPO_EDGES: [string, string][] = [
  ['edge', 'gateway'], ['gateway', 'auth'], ['gateway', 'payments'],
  ['payments', 'ordersdb'], ['orders', 'ordersdb'], ['auth', 'payments'],
  ['auth', 'email'], ['orders', 'search'], ['orders', 'analytics'],
]

// ── War Room data ─────────────────────────────────────────────────────────────
const WAR_STEPS = [
  { t: '8m',  text: 'alert received',          ok: true                },
  { t: '7m',  text: 'logs · NPE spike',         ok: true                },
  { t: '6m',  text: 'PaymentService.java:147',  ok: true                },
  { t: '5m',  text: 'PR #892 · sarah@',         ok: true                },
  { t: '4m',  text: 'root cause identified',    ok: true, bold: true    },
  { t: '3m',  text: 'fix proposed · 3 lines',   ok: true                },
  { t: '2m',  text: 'security scan passed · SAST clean', ok: true      },
  { t: '1m',  text: 'tests pass · gates ✓',     ok: true                },
  { t: 'now', text: 'awaiting deploy approval',            pulse: true  },
]

// ── Shared components ─────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 10 }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values)
  const w = 116
  const h = 24
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * (h - 2)}`).join(' ')
  const lastX = w
  const lastY = h - (values[values.length - 1] / max) * (h - 2)
  return (
    <svg width={w + 4} height={h + 4} style={{ display: 'block', flexShrink: 0, overflow: 'visible' }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" opacity="0.7" />
      <circle cx={lastX} cy={lastY} r="2.5" fill={color} />
    </svg>
  )
}

function ViewTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{ background: active ? ELEVATED : 'transparent', border: `1px solid ${active ? BORDER2 : 'transparent'}`, borderRadius: 4, padding: '5px 12px', fontFamily: MONO, fontSize: 11, fontWeight: active ? 600 : 400, color: active ? TEXT1 : TEXT3, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' as const }}>
      {children}
    </button>
  )
}

function Btn({ children, solid, small, red, onClick }: { children: React.ReactNode; solid?: boolean; small?: boolean; red?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} style={{ background: solid ? BLUE : 'transparent', border: `1px solid ${red ? `${RED}50` : solid ? BLUE : BORDER2}`, borderRadius: 6, padding: small ? '5px 12px' : '8px 18px', color: solid ? '#fff' : red ? RED : TEXT1, fontFamily: INTER, fontSize: small ? 12 : 13, fontWeight: solid ? 600 : 400, cursor: 'pointer', whiteSpace: 'nowrap' as const }}>
      {children}
    </button>
  )
}

// ── Incident Drawer ───────────────────────────────────────────────────────────
function IncidentDrawer({ incident, onClose, navigate }: { incident: Incident | null; onClose: () => void; navigate: (path: string) => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <AnimatePresence>
      {incident && (
        <motion.div
          initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 26, stiffness: 220 }}
          style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 520, background: SURFACE, borderLeft: `1px solid ${BORDER2}`, boxShadow: '-20px 0 60px rgba(0,0,0,0.4)', zIndex: 50, overflowY: 'auto', padding: 24 }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: incident.sevColor, background: `${incident.sevColor}18`, border: `1px solid ${incident.sevColor}60`, borderRadius: 3, padding: '2px 8px' }}>{incident.sev}</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: TEXT3 }}>INC-{incident.svc.toUpperCase().slice(0, 3)}-001</span>
              </div>
              <h2 style={{ fontFamily: SYNE, fontSize: 17, fontWeight: 700, color: TEXT1, margin: 0, lineHeight: 1.4 }}>{incident.svc} — {incident.desc}</h2>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: `1px solid ${BORDER1}`, borderRadius: 4, color: TEXT3, cursor: 'pointer', padding: 6, display: 'flex', alignItems: 'center', marginLeft: 12, flexShrink: 0 }}>
              <X size={16} />
            </button>
          </div>

          <Section title="Alert Summary">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[{ label: 'Source', value: 'CloudWatch' }, { label: 'Service', value: incident.svc }, { label: 'Severity', value: incident.sev }, { label: 'Status', value: incident.status }].map(({ label, value }) => (
                <div key={label} style={{ background: ELEVATED, border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '10px 12px' }}>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, marginBottom: 3 }}>{label}</div>
                  <div style={{ fontFamily: MONO, fontSize: 13, color: TEXT1 }}>{value}</div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Agent Investigation Timeline">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {DRAWER_TIMELINE.map((item, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: ELEVATED, border: `1px solid ${BORDER2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1, color: BLUE, fontSize: 10 }}>{i + 1}</div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, display: 'block', marginBottom: 1 }}>{item.time}</span>
                    <span style={{ fontFamily: INTER, fontSize: 13, color: TEXT2, lineHeight: 1.5 }}>{item.text}</span>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Root Cause">
            <div style={{ background: 'rgba(192,138,44,0.06)', border: `1px solid rgba(192,138,44,0.3)`, borderRadius: 4, padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontFamily: MONO, fontSize: 11, color: AMBER, fontWeight: 700 }}>Root Cause Identified</span>
                <span style={{ fontFamily: MONO, fontSize: 9, color: AMBER, background: `${AMBER}18`, border: `1px solid ${AMBER}40`, borderRadius: 3, padding: '2px 7px' }}>91% confidence</span>
              </div>
              <p style={{ fontFamily: INTER, fontSize: 13, color: TEXT1, margin: 0, lineHeight: 1.65 }}>
                TLS handshake failure on primary SMTP relay ({incident.svc}). SendGrid certificate renewal caused a 4-hour window of intermittent connection resets.
              </p>
            </div>
          </Section>

          <Section title="Proposed Fix">
            <div style={{ background: '#1b1b22', fontFamily: MONO, fontSize: 12, padding: 12, borderRadius: 4, color: '#e2e8f0', overflowX: 'auto', lineHeight: 1.7 }}>
              <pre style={{ margin: 0 }}>{`// mailer_config.rb\n- smtp_relay: 'primary.sendgrid.net'\n+ smtp_relay: ENV['SMTP_RELAY'] || 'backup.sendgrid.net'\n+ retry_on_failure: true\n+ max_retries: 3`}</pre>
            </div>
          </Section>

          <Section title="Security Scans">
            <div style={{ display: 'flex', gap: 10 }}>
              {['Snyk', 'SonarQube', 'Semgrep'].map((name) => (
                <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(79,138,85,0.08)', border: `1px solid rgba(79,138,85,0.3)`, borderRadius: 4, padding: '6px 14px' }}>
                  <span style={{ fontFamily: MONO, fontSize: 12, color: GREEN }}>✓ {name}</span>
                </div>
              ))}
            </div>
          </Section>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn solid onClick={() => {
              if (window.confirm('Deploy the auto-generated fix to production?')) {
                alert('Fix deployment initiated. Check Build page for progress.')
              }
            }}>Deploy Fix</Btn>
            <Btn onClick={() => navigate('/build')}>Review PR</Btn>
            <Btn red onClick={() => {
              if (window.confirm('Page the on-call engineer?')) {
                alert('On-call engineer has been paged via PagerDuty.')
              }
            }}>Page On-Call</Btn>
            <Btn onClick={onClose}>Dismiss</Btn>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── Incidents View ────────────────────────────────────────────────────────────
function IncidentsView({ navigate, statCards }: { navigate: (path: string) => void; statCards: typeof STAT_CARDS }) {
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null)
  const COL = '40px 130px 1fr 100px 160px 70px 50px'

  const sortedIncidents = [...INCIDENTS].sort((a, b) => {
    if (a.status === 'OPEN' && b.status !== 'OPEN') return -1
    if (a.status !== 'OPEN' && b.status === 'OPEN') return 1
    const sevOrder = { 'P1': 0, 'P2': 1, 'P3': 2 }
    return (sevOrder[a.sev as keyof typeof sevOrder] ?? 9) - (sevOrder[b.sev as keyof typeof sevOrder] ?? 9)
  })

  return (
    <>
      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
        {statCards.map((card) => (
          <div key={card.label} style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, padding: '14px 16px' }}>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 8 }}>{card.label}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              {card.pulse && <div style={{ width: 9, height: 9, borderRadius: '50%', background: card.pulseColor, animation: 'pulseRed 1.8s ease-in-out infinite', flexShrink: 0 }} />}
              <span style={{ fontFamily: SYNE, fontSize: 20, fontWeight: 700, color: TEXT1 }}>{card.value}</span>
            </div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Source pills */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        {[{ label: 'CloudWatch', color: GREEN }, { label: 'Datadog', color: GREEN }, { label: 'Sentry', color: GREEN }, { label: 'New Relic', color: GREEN }, { label: 'PagerDuty', color: AMBER }].map(({ label, color }) => (
          <span key={label} style={{ background: ELEVATED, border: `1px solid ${BORDER1}`, borderRadius: 4, padding: '3px 10px', fontFamily: MONO, fontSize: 11, color: TEXT2, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, display: 'inline-block' }} />
            {label}
          </span>
        ))}
        <div style={{ flex: 1 }} />
        <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>+ add source</span>
      </div>

      {/* Incidents table */}
      <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: `1px solid ${BORDER1}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: RED, fontSize: 12 }}>⬤</span>
            <span style={{ fontFamily: SYNE, fontSize: 15, fontWeight: 700, color: TEXT1 }}>Incidents — Last 7 Days</span>
          </div>
          <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>click row for detail</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: COL, gap: 8, padding: '8px 16px', borderBottom: `1px solid ${BORDER1}`, background: ELEVATED }}>
          {['SEV', 'SERVICE', 'DESCRIPTION', 'STATUS', 'AGENT ACTION', 'AGE', 'DUR'].map((h) => (
            <span key={h} style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, letterSpacing: '0.08em' }}>{h}</span>
          ))}
        </div>
        {sortedIncidents.map((inc, idx) => {
          const isSel = selectedIncident === inc
          const isOpen = inc.status === 'OPEN'
          return (
            <div key={idx} onClick={() => setSelectedIncident(isSel ? null : inc)}
              style={{ display: 'grid', gridTemplateColumns: COL, gap: 8, padding: '10px 16px', borderBottom: idx < sortedIncidents.length - 1 ? `1px solid ${BORDER1}` : 'none', alignItems: 'center', cursor: 'pointer', background: isOpen ? `${RED}08` : isSel ? `${BLUE}08` : 'transparent', borderLeft: isOpen ? `3px solid ${RED}` : isSel ? `3px solid ${BLUE}` : '3px solid transparent', transition: 'background 0.1s' }}>
              <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, color: inc.sevColor, background: `${inc.sevColor}18`, border: `1px solid ${inc.sevColor}40`, borderRadius: 3, padding: '2px 5px', display: 'inline-block' }}>{inc.sev}</span>
              <span style={{ fontFamily: MONO, fontSize: 11, color: TEXT2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{inc.svc}</span>
              <span style={{ fontFamily: INTER, fontSize: 12, color: TEXT1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{inc.desc}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {inc.statusPulse && <div style={{ width: 6, height: 6, borderRadius: '50%', background: RED, animation: 'pulseRed 1.5s ease-in-out infinite' }} />}
                <span style={{ fontFamily: MONO, fontSize: 9, fontWeight: 700, color: inc.status === 'OPEN' ? RED : GREEN, background: inc.status === 'OPEN' ? `${RED}18` : `${GREEN}18`, border: `1px solid ${inc.status === 'OPEN' ? RED : GREEN}40`, borderRadius: 3, padding: '2px 6px' }}>{inc.status}</span>
              </div>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{inc.action}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{inc.resolved}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{inc.dur}</span>
            </div>
          )
        })}
      </div>

      <AnimatePresence>
        {selectedIncident && (
          <motion.div key="bd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSelectedIncident(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 49 }}
          />
        )}
      </AnimatePresence>
      <IncidentDrawer incident={selectedIncident} onClose={() => setSelectedIncident(null)} navigate={navigate} />
    </>
  )
}

// ── Service Topology View ─────────────────────────────────────────────────────
function TopologyView() {
  const [selNode, setSelNode] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [mapSize, setMapSize] = useState({ w: 700, h: 420 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setMapSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const statusColor = (s: 'ok' | 'warn' | 'err') => s === 'ok' ? GREEN : s === 'warn' ? AMBER : RED

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <span style={{ fontFamily: MONO, fontSize: 11, color: TEXT3 }}>
          node = service &nbsp;·&nbsp; color = health &nbsp;·&nbsp; line = api dependency
        </span>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', gap: 14, fontFamily: MONO, fontSize: 10 }}>
          {[{ label: 'ok', color: GREEN }, { label: 'warn', color: AMBER }, { label: 'err', color: RED }].map(({ label, color }) => (
            <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 5, color: TEXT3 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
              {label}
            </span>
          ))}
        </div>
      </div>

      <div ref={containerRef}
        style={{ position: 'relative', height: 420, background: ELEVATED, border: `1px solid ${BORDER1}`, borderRadius: 8, overflow: 'hidden' }}>
        {/* SVG edges using pixel coords */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {TOPO_EDGES.map(([aId, bId], i) => {
            const a = TOPO_NODES.find(n => n.id === aId)!
            const b = TOPO_NODES.find(n => n.id === bId)!
            return (
              <line key={i}
                x1={a.x / 100 * mapSize.w} y1={a.y / 100 * mapSize.h}
                x2={b.x / 100 * mapSize.w} y2={b.y / 100 * mapSize.h}
                stroke={BORDER2} strokeWidth="1" opacity="0.4"
              />
            )
          })}
        </svg>

        {/* Nodes */}
        {TOPO_NODES.map((node) => {
          const nc = statusColor(node.status)
          const isSel = selNode === node.id
          return (
            <div key={node.id} onClick={() => setSelNode(isSel ? null : node.id)}
              style={{ position: 'absolute', left: `${node.x}%`, top: `${node.y}%`, transform: 'translate(-50%, -50%)', background: isSel ? `${nc}18` : SURFACE, border: `1.5px solid ${nc}`, borderRadius: 4, padding: '6px 10px', minWidth: 88, textAlign: 'center', cursor: 'pointer', boxShadow: isSel ? `0 0 0 3px ${nc}30` : node.status === 'err' ? `0 0 10px ${nc}44` : 'none', zIndex: isSel ? 10 : 1, transition: 'box-shadow 0.15s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: nc, display: 'inline-block', flexShrink: 0, animation: node.pulse ? 'pulseRed 1.5s ease-in-out infinite' : 'none' }} />
                <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, color: TEXT1 }}>{node.label}</span>
              </div>
              {node.note && <div style={{ fontFamily: MONO, fontSize: 8, color: nc, marginTop: 2 }}>{node.note}</div>}
            </div>
          )
        })}

        {/* Floating info card for any selected node */}
        <AnimatePresence>
          {selNode && (() => {
            const node = TOPO_NODES.find(n => n.id === selNode)
            if (!node) return null
            const nc = statusColor(node.status)
            const openIncident = selNode === 'email' ? INCIDENTS.find(i => i.status === 'OPEN') : null
            return (
              <motion.div key={selNode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
                style={{
                  position: 'absolute',
                  left: `calc(${node.x}% + 56px)`,
                  top: `${node.y}%`,
                  transform: 'translateY(-50%)',
                  background: SURFACE,
                  border: `1.5px solid ${nc}`,
                  borderRadius: 6,
                  padding: '10px 12px',
                  minWidth: 180,
                  maxWidth: 220,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
                  zIndex: 20,
                }}>
                <div style={{ fontFamily: MONO, fontSize: 9, color: TEXT3, marginBottom: 3, textTransform: 'uppercase' as const, letterSpacing: '0.1em' }}>
                  {node.label}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: node.note || openIncident ? 6 : 0 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: nc, display: 'inline-block', flexShrink: 0 }} />
                  <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 600, color: TEXT1 }}>
                    {node.status.toUpperCase()}
                  </span>
                </div>
                {node.note && !openIncident && (
                  <div style={{ fontFamily: MONO, fontSize: 9.5, color: AMBER }}>
                    {node.note}
                  </div>
                )}
                {openIncident && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                      <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, color: RED, background: `${RED}18`, border: `1px solid ${RED}40`, borderRadius: 3, padding: '1px 6px' }}>P2 · OPEN</span>
                      <span style={{ fontFamily: MONO, fontSize: 9, color: TEXT3 }}>8m</span>
                    </div>
                    <div style={{ fontFamily: INTER, fontSize: 12, fontWeight: 600, color: TEXT1, marginBottom: 3 }}>{openIncident.desc}</div>
                    <div style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3, marginBottom: 6 }}>rate: 40% · {openIncident.action}</div>
                    <div style={{ paddingTop: 6, borderTop: `1px dashed ${BORDER1}`, fontFamily: MONO, fontSize: 9.5, color: TEXT2, marginBottom: 8 }}>
                      root cause: <b>94% conf</b> · TLS handshake
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button style={{ background: BLUE, border: 'none', borderRadius: 4, padding: '4px 10px', color: '#fff', fontFamily: MONO, fontSize: 10, fontWeight: 600, cursor: 'pointer' }}>deploy fix</button>
                      <button style={{ background: 'transparent', border: `1px solid ${BORDER2}`, borderRadius: 4, padding: '4px 10px', color: TEXT2, fontFamily: MONO, fontSize: 10, cursor: 'pointer' }}>review PR</button>
                    </div>
                  </>
                )}
              </motion.div>
            )
          })()}
        </AnimatePresence>

        {/* Legend note */}
        <div style={{ position: 'absolute', bottom: 10, right: 12, fontFamily: MONO, fontSize: 9, color: TEXT3, textAlign: 'right' as const }}>
          click node to see active incidents
        </div>
      </div>
    </>
  )
}

// ── War Room View ─────────────────────────────────────────────────────────────
function WarRoomView({ incident, navigate }: { incident: typeof INCIDENTS[0]; navigate: (path: string) => void }) {
  const metrics = [
    { label: 'ERROR RATE',     value: '40.3%', sub: 'threshold: 5%',  color: RED,   spark: [2,3,3,4,5,8,18,32,40] },
    { label: 'P95 LATENCY',    value: '2.4s',  sub: 'baseline: 0.4s', color: AMBER, spark: [1,1,1,1,2,3,5,8,9]   },
    { label: 'AFFECTED USERS', value: '~840',  sub: 'last 8 min',     color: RED,   spark: [10,30,80,140,220,380,540,700,840] },
  ]

  return (
    <>
      {/* Incident header bar */}
      <div style={{ background: `${RED}08`, border: `1px solid ${RED}30`, borderRadius: 8, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: RED, flexShrink: 0, animation: 'pulseRed 1.5s ease-in-out infinite' }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 2 }}>
            <span style={{ fontFamily: SYNE, fontSize: 16, fontWeight: 700, color: TEXT1 }}>War Room — {incident.svc} · {incident.desc}</span>
            <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, color: RED, background: `${RED}18`, border: `1px solid ${RED}40`, borderRadius: 3, padding: '2px 8px' }}>{incident.sev} · {incident.status} · 8m</span>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 10, color: TEXT3 }}>{incident.svc} · {incident.desc} · CloudWatch alarm</div>
        </div>
      </div>

      {/* 3 metric cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
        {metrics.map((m) => (
          <div key={m.label} style={{ background: SURFACE, border: `1px solid ${m.color}40`, borderRadius: 8, padding: '12px 14px' }}>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 6 }}>{m.label}</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontFamily: SYNE, fontSize: 22, fontWeight: 700, color: m.color }}>{m.value}</span>
              <Sparkline values={m.spark} color={m.color} />
            </div>
            <div style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3 }}>{m.sub}</div>
          </div>
        ))}
      </div>

      {/* 2-col: timeline + fix */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {/* Left: agent timeline */}
        <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, padding: '14px 16px' }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: TEXT3, marginBottom: 14 }}>Agent Investigation · live</div>
          <div style={{ position: 'relative' }}>
            <div style={{ position: 'absolute', left: 36, top: 6, bottom: 0, width: 1, background: BORDER1 }} />
            {WAR_STEPS.map((e, i) => (
              <div key={i} style={{ position: 'relative', padding: '3px 0 5px 52px' }}>
                <div style={{ position: 'absolute', left: 0, top: 5, fontFamily: MONO, fontSize: 9, color: TEXT3, width: 26, textAlign: 'right' as const }}>{e.t}</div>
                <div style={{ position: 'absolute', left: 31, top: 7, width: 10, height: 10, borderRadius: '50%', background: e.pulse ? RED : GREEN, border: `2px solid ${SURFACE}`, animation: e.pulse ? 'pulseRed 1.4s infinite' : 'none', zIndex: 1 }} />
                <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: e.bold ? 700 : 400, color: e.bold ? GREEN : TEXT2 }}>{e.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: fix preview */}
        <div style={{ background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 8, padding: '14px 16px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: GREEN, marginBottom: 6 }}>Proposed Fix · ready</div>
          <div style={{ fontFamily: INTER, fontSize: 13, fontWeight: 600, color: TEXT1, marginBottom: 2 }}>PR #249 · fix SMTP relay timeout</div>
          <div style={{ fontFamily: MONO, fontSize: 9.5, color: TEXT3, marginBottom: 10 }}>mailer_config.rb · +3 −1 · 2 new tests</div>

          <div style={{ background: '#1b1b22', borderRadius: 4, padding: '10px 12px', marginBottom: 10, fontFamily: MONO, fontSize: 10, lineHeight: 1.65, overflowX: 'auto', flex: 1 }}>
            <div style={{ color: '#5a6080' }}>{'@@ -12,4 +12,6 @@ config :mailer'}</div>
            <div style={{ color: '#e06c75' }}>-&nbsp;{'smtp_relay: "primary.sendgrid.net"'}</div>
            <div style={{ color: '#7ec880' }}>+&nbsp;{'smtp_relay: ENV["SMTP_RELAY"] || "backup.sendgrid.net"'}</div>
            <div style={{ color: '#7ec880' }}>+&nbsp;{'retry_on_failure: true'}</div>
            <div style={{ color: '#7ec880' }}>+&nbsp;{'max_retries: 3'}</div>
            <div style={{ color: '#5a6080' }}>&nbsp;&nbsp;{'timeout: 30'}</div>
          </div>

          <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
            {['✓ Snyk: clean', '✓ Sonar: 84%', '✓ 47/47 tests'].map((s) => (
              <span key={s} style={{ fontFamily: MONO, fontSize: 10, color: GREEN }}>{s}</span>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, paddingTop: 10, borderTop: `1px solid ${BORDER1}` }}>
            <button onClick={() => { if (window.confirm('Deploy the auto-generated fix to production?')) { alert('Fix deployment initiated. Check Build page for progress.') } }} style={{ background: BLUE, border: 'none', borderRadius: 6, padding: '8px 0', color: '#fff', fontFamily: INTER, fontSize: 12, fontWeight: 600, cursor: 'pointer', flex: 1 }}>Deploy Fix</button>
            <button onClick={() => navigate('/build')} style={{ background: 'transparent', border: `1px solid ${BORDER2}`, borderRadius: 6, padding: '8px 0', color: TEXT1, fontFamily: INTER, fontSize: 12, cursor: 'pointer', flex: 1 }}>Review PR</button>
            <button onClick={() => { if (window.confirm('Page the on-call engineer?')) { alert('On-call engineer has been paged via PagerDuty.') } }} style={{ background: 'transparent', border: `1px solid ${RED}50`, borderRadius: 6, padding: '8px 12px', color: RED, fontFamily: INTER, fontSize: 12, cursor: 'pointer' }}>Page On-Call</button>
          </div>
        </div>
      </div>
    </>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function MonitoringPage() {
  const [view, setView] = useState<MonitorView>('incidents')
  const navigate = useNavigate()

  const hasOpenIncidents = INCIDENTS.some(i => i.status === 'OPEN')
  const openIncident = INCIDENTS.find(i => i.status === 'OPEN') ?? INCIDENTS[0]

  // Patch STAT_CARDS pulse based on live open-incident state
  const statCards = STAT_CARDS.map(c =>
    c.label === 'SYSTEM' ? { ...c, pulse: hasOpenIncidents } : c
  ) as typeof STAT_CARDS

  return (
    <div style={{ padding: 24, background: BG, minHeight: '100%', fontFamily: INTER, color: TEXT1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <h1 style={{ fontFamily: SYNE, fontSize: 26, fontWeight: 800, color: TEXT1, margin: 0 }}>Production Monitoring</h1>
            <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 700, color: GREEN, background: `${GREEN}18`, border: `1px solid ${GREEN}40`, borderRadius: 4, padding: '2px 8px' }}>Loop 3</span>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 11, color: TEXT3 }}>incidents · investigations · auto-fixes</div>
        </div>
        <div style={{ display: 'flex', gap: 3, background: SURFACE, border: `1px solid ${BORDER1}`, borderRadius: 6, padding: 3 }}>
          <ViewTab active={view === 'incidents'} onClick={() => setView('incidents')}><List size={13} /> Incidents</ViewTab>
          <ViewTab active={view === 'topology'}  onClick={() => setView('topology')} ><Network size={13} /> Service Map</ViewTab>
          <ViewTab active={view === 'warroom'}   onClick={() => setView('warroom')}  ><Crosshair size={13} /> War Room</ViewTab>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={view} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
          {view === 'incidents' && <IncidentsView navigate={navigate} statCards={statCards} />}
          {view === 'topology'  && <TopologyView  />}
          {view === 'warroom'   && <WarRoomView   incident={openIncident} navigate={navigate} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
