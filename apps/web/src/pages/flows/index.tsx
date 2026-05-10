import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, ChevronRight, Check, Play, Plus, Settings2,
  Cpu, Layers, GitBranch, Shield, FileSearch, Code2,
  TestTube2, ExternalLink,
} from 'lucide-react'

// ── Design tokens ──────────────────────────────────────────────────────────────
const BG      = 'var(--bg-primary)'
const SURFACE = 'var(--bg-secondary)'
const CARD    = 'var(--bg-elevated)'
const B1      = 'var(--border-subtle)'
const B2      = 'var(--border-default)'
const T1      = 'var(--text-primary)'
const T2      = 'var(--text-secondary)'
const T3      = 'var(--text-muted)'
const BLUE    = 'var(--agent-build)'
const GREEN   = 'var(--success)'
const AMBER   = 'var(--warning)'
const PURPLE  = '#8b5cf6'
const MONO    = 'var(--font-mono)'
const SANS    = 'var(--font-ui)'
const HAND    = 'var(--font-display)'

// ── Types ──────────────────────────────────────────────────────────────────────

type PhaseModel = 'claude-haiku-4-5' | 'claude-sonnet-4-6' | 'claude-opus-4-7'
type EdgeType   = 'sequential' | 'conditional' | 'parallel'

interface MCPTool { id: string; name: string; icon: string; enabled: boolean }
interface SubAgent { id: string; name: string; model: PhaseModel; role: string }

interface Phase {
  id: string
  label: string
  shortLabel: string
  description: string
  model: PhaseModel
  icon: React.ReactNode
  color: string
  enabled: boolean
  tools: MCPTool[]
  subAgents: SubAgent[]
  systemPromptLines: number
  estTokens: string
  estCredits: number
}

interface Edge {
  from: string
  to: string
  type: EdgeType
  condition?: string
}

// ── Static data ────────────────────────────────────────────────────────────────

const MODEL_INFO: Record<PhaseModel, { label: string; speed: string; color: string; creditsPerK: number }> = {
  'claude-haiku-4-5':   { label: 'Haiku 4.5',   speed: 'fastest',  color: '#06b6d4', creditsPerK: 0.8  },
  'claude-sonnet-4-6':  { label: 'Sonnet 4.6',  speed: 'balanced', color: BLUE,      creditsPerK: 3.0  },
  'claude-opus-4-7':    { label: 'Opus 4.7',    speed: 'most capable', color: PURPLE, creditsPerK: 15.0 },
}

const INITIAL_PHASES: Phase[] = [
  {
    id: 'spec', label: 'Spec Analyst', shortLabel: 'Spec', description: 'Parses PRD/issue into structured acceptance criteria',
    model: 'claude-haiku-4-5', icon: <FileSearch size={16} />, color: '#f59e0b', enabled: true,
    tools: [
      { id: 'jira', name: 'Jira', icon: '🔷', enabled: true },
      { id: 'notion', name: 'Notion', icon: '◻️', enabled: true },
      { id: 'slack', name: 'Slack', icon: '💬', enabled: false },
    ],
    subAgents: [],
    systemPromptLines: 12, estTokens: '5–15k', estCredits: 8,
  },
  {
    id: 'arch', label: 'Architect', shortLabel: 'Arch', description: 'Produces ADR with file plan, no schema changes without approval',
    model: 'claude-sonnet-4-6', icon: <Layers size={16} />, color: BLUE, enabled: true,
    tools: [
      { id: 'codebase', name: 'Codebase Index', icon: '🗂️', enabled: true },
      { id: 'github', name: 'GitHub', icon: '🐙', enabled: true },
    ],
    subAgents: [],
    systemPromptLines: 18, estTokens: '10–25k', estCredits: 22,
  },
  {
    id: 'code', label: 'Code Agent', shortLabel: 'Code', description: 'Implements the ADR; uses RetryService pattern by default',
    model: 'claude-sonnet-4-6', icon: <Code2 size={16} />, color: GREEN, enabled: true,
    tools: [
      { id: 'codebase', name: 'Codebase Index', icon: '🗂️', enabled: true },
      { id: 'github', name: 'GitHub', icon: '🐙', enabled: true },
      { id: 'e2b', name: 'E2B Sandbox', icon: '🔥', enabled: true },
    ],
    subAgents: [
      { id: 'review', name: 'Inline Reviewer', model: 'claude-haiku-4-5', role: 'Checks each file for style + obvious bugs before committing' },
    ],
    systemPromptLines: 31, estTokens: '30–80k', estCredits: 68,
  },
  {
    id: 'tests', label: 'Test Writer', shortLabel: 'Tests', description: 'Generates unit + integration tests; target ≥ 80% coverage',
    model: 'claude-sonnet-4-6', icon: <TestTube2 size={16} />, color: '#10b981', enabled: true,
    tools: [
      { id: 'e2b', name: 'E2B Sandbox', icon: '🔥', enabled: true },
      { id: 'github', name: 'GitHub', icon: '🐙', enabled: true },
    ],
    subAgents: [],
    systemPromptLines: 14, estTokens: '15–35k', estCredits: 28,
  },
  {
    id: 'security', label: 'Security Gate', shortLabel: 'Security', description: 'Runs Snyk, Semgrep, SonarQube; blocks on any CVE ≥ HIGH',
    model: 'claude-opus-4-7', icon: <Shield size={16} />, color: '#ef4444', enabled: true,
    tools: [
      { id: 'snyk', name: 'Snyk', icon: '🛡️', enabled: true },
      { id: 'semgrep', name: 'Semgrep', icon: '🔍', enabled: true },
      { id: 'sonar', name: 'SonarQube', icon: '📊', enabled: true },
    ],
    subAgents: [
      { id: 'triage', name: 'Vuln Triager', model: 'claude-haiku-4-5', role: 'Classifies findings, filters false-positives before escalation' },
      { id: 'fix',    name: 'Auto-Fixer',  model: 'claude-sonnet-4-6', role: 'Attempts auto-remediation for CVEs rated MEDIUM or below' },
    ],
    systemPromptLines: 22, estTokens: '12–28k', estCredits: 35,
  },
  {
    id: 'pr', label: 'PR Author', shortLabel: 'PR', description: 'Opens GitHub PR, tags CODEOWNERS, links spec ID in body',
    model: 'claude-haiku-4-5', icon: <GitBranch size={16} />, color: PURPLE, enabled: true,
    tools: [
      { id: 'github', name: 'GitHub', icon: '🐙', enabled: true },
      { id: 'slack', name: 'Slack', icon: '💬', enabled: true },
    ],
    subAgents: [],
    systemPromptLines: 9, estTokens: '3–8k', estCredits: 5,
  },
]

const EDGES: Edge[] = [
  { from: 'spec',  to: 'arch',     type: 'sequential' },
  { from: 'arch',  to: 'code',     type: 'sequential' },
  { from: 'code',  to: 'tests',    type: 'sequential' },
  { from: 'tests', to: 'security', type: 'conditional', condition: 'coverage ≥ 80%' },
  { from: 'security', to: 'pr',   type: 'conditional', condition: 'no CVE ≥ HIGH' },
]

const MODELS: PhaseModel[] = ['claude-haiku-4-5', 'claude-sonnet-4-6', 'claude-opus-4-7']

// ── Phase Node ─────────────────────────────────────────────────────────────────

function PhaseNode({
  phase, selected, onClick,
}: {
  phase: Phase; selected: boolean; onClick: () => void
}) {
  const m = MODEL_INFO[phase.model]
  return (
    <motion.div
      layout
      onClick={onClick}
      whileHover={{ y: -2 }}
      style={{
        width: 160, background: CARD,
        border: `1.5px solid ${selected ? phase.color : B1}`,
        borderRadius: 10, padding: '12px 14px',
        cursor: 'pointer', position: 'relative',
        boxShadow: selected ? `0 0 0 3px ${phase.color}22` : '0 2px 8px rgba(0,0,0,0.06)',
        transition: 'border-color 0.15s, box-shadow 0.15s',
      }}
    >
      {/* Enabled dot */}
      <span style={{
        position: 'absolute', top: 10, right: 10,
        width: 7, height: 7, borderRadius: '50%',
        background: phase.enabled ? GREEN : B2,
      }} />

      {/* Icon + label */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{
          width: 28, height: 28, borderRadius: 7,
          background: `${phase.color}18`, border: `1px solid ${phase.color}40`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: phase.color, flexShrink: 0,
        }}>
          {phase.icon}
        </div>
        <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: T1, lineHeight: 1.2 }}>
          {phase.label}
        </div>
      </div>

      <div style={{ fontFamily: MONO, fontSize: 9, color: T3, marginBottom: 6, lineHeight: 1.5 }}>
        {phase.description.slice(0, 52)}…
      </div>

      {/* Model badge */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        background: `${m.color}12`, border: `1px solid ${m.color}30`,
        borderRadius: 4, padding: '2px 6px',
      }}>
        <Cpu size={9} color={m.color} />
        <span style={{ fontFamily: MONO, fontSize: 9, color: m.color }}>{m.label}</span>
      </div>

      {/* Sub-agents badge */}
      {phase.subAgents.length > 0 && (
        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontFamily: MONO, fontSize: 9, color: AMBER }}>
            +{phase.subAgents.length} sub-agent{phase.subAgents.length > 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Est cost */}
      <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 9, color: T3 }}>
        ~{phase.estCredits} credits
      </div>
    </motion.div>
  )
}

// ── Edge Arrow ─────────────────────────────────────────────────────────────────

function EdgeArrow({ edge }: { edge: Edge }) {
  const color = edge.type === 'conditional' ? AMBER : edge.type === 'parallel' ? PURPLE : B2
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 48, flexShrink: 0 }}>
      <div style={{ height: 1.5, width: 32, background: color }} />
      <ChevronRight size={12} color={color} style={{ marginLeft: -6 }} />
      {edge.condition && (
        <div style={{
          fontFamily: MONO, fontSize: 8, color: AMBER,
          background: `${AMBER}10`, border: `1px solid ${AMBER}30`,
          borderRadius: 3, padding: '1px 4px', marginTop: 3,
          whiteSpace: 'nowrap', maxWidth: 60, overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          if {edge.condition}
        </div>
      )}
    </div>
  )
}

// ── Detail Panel ───────────────────────────────────────────────────────────────

function DetailPanel({
  phase, onClose, onUpdate,
}: {
  phase: Phase; onClose: () => void; onUpdate: (p: Phase) => void
}) {
  const [tab, setTab] = useState<'config' | 'tools' | 'subagents'>('config')

  const totalCredits = INITIAL_PHASES.reduce((s, p) => s + p.estCredits, 0)

  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.18 }}
      style={{
        width: 360, flexShrink: 0,
        background: SURFACE, borderLeft: `1px solid ${B1}`,
        display: 'flex', flexDirection: 'column',
        height: 'calc(100vh - var(--topbar-height))',
        overflowY: 'auto',
      }}
    >
      {/* Header */}
      <div style={{
        padding: '16px 18px', borderBottom: `1px solid ${B1}`,
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        background: CARD, flexShrink: 0,
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <div style={{
              width: 28, height: 28, borderRadius: 7,
              background: `${phase.color}18`, border: `1px solid ${phase.color}40`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: phase.color,
            }}>{phase.icon}</div>
            <div style={{ fontFamily: HAND, fontSize: 16, fontWeight: 700, color: T1 }}>{phase.label}</div>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>{phase.description}</div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T3, padding: 0 }}>
          <X size={14} />
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${B1}`, flexShrink: 0 }}>
        {(['config', 'tools', 'subagents'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{
              flex: 1, fontFamily: MONO, fontSize: 10, fontWeight: tab === t ? 700 : 400,
              color: tab === t ? BLUE : T3, background: 'none', border: 'none',
              borderBottom: tab === t ? `2px solid ${BLUE}` : '2px solid transparent',
              padding: '9px 0', cursor: 'pointer', textTransform: 'capitalize',
            }}>
            {t === 'subagents' ? `Sub-agents (${phase.subAgents.length})` : t}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
        {/* Config tab */}
        {tab === 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Enable/disable */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: T1 }}>Phase enabled</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>Disable to skip this phase in the pipeline</div>
              </div>
              <button
                onClick={() => onUpdate({ ...phase, enabled: !phase.enabled })}
                style={{
                  width: 40, height: 22, borderRadius: 11, border: 'none', cursor: 'pointer',
                  background: phase.enabled ? GREEN : B2,
                  position: 'relative', transition: 'background 0.2s',
                }}
              >
                <span style={{
                  position: 'absolute', top: 3, left: phase.enabled ? 21 : 3,
                  width: 16, height: 16, borderRadius: '50%', background: '#fff',
                  transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                }} />
              </button>
            </div>

            {/* Model picker */}
            <div>
              <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: T3, marginBottom: 8 }}>
                Model
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {MODELS.map(mod => {
                  const mi = MODEL_INFO[mod]
                  const selected = phase.model === mod
                  return (
                    <button key={mod} onClick={() => onUpdate({ ...phase, model: mod })}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', borderRadius: 7,
                        background: selected ? `${mi.color}10` : CARD,
                        border: `1px solid ${selected ? mi.color : B1}`,
                        cursor: 'pointer', textAlign: 'left',
                      }}>
                      <div style={{
                        width: 8, height: 8, borderRadius: '50%',
                        background: selected ? mi.color : B2, flexShrink: 0,
                      }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: selected ? 600 : 400, color: selected ? mi.color : T1 }}>
                          {mi.label}
                        </div>
                        <div style={{ fontFamily: MONO, fontSize: 9, color: T3 }}>{mi.speed} · {mi.creditsPerK} cr/1k tokens</div>
                      </div>
                      {selected && <Check size={11} color={mi.color} />}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Cost estimate */}
            <div style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 8, padding: 12 }}>
              <div style={{ fontFamily: MONO, fontSize: 9, color: T3, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                Cost estimate
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2 }}>This phase</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T1, fontWeight: 700 }}>~{phase.estCredits} credits</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2 }}>Token range</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2 }}>{phase.estTokens}</span>
              </div>
              <div style={{ height: 1, background: B1, margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontFamily: MONO, fontSize: 11, color: T2 }}>Total pipeline est.</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: BLUE, fontWeight: 700 }}>~{totalCredits} credits</span>
              </div>
            </div>

            {/* System prompt */}
            <div>
              <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: T3, marginBottom: 6 }}>
                System prompt · {phase.systemPromptLines} lines
              </div>
              <div style={{
                background: '#0e1019', border: `1px solid #1c1e30`, borderRadius: 6,
                padding: '10px 12px', fontFamily: MONO, fontSize: 10, color: '#94a3b8', lineHeight: 1.6,
              }}>
                {phase.id === 'spec' && `ROLE: You are the Spec Analyst agent.\nTASK: Parse the linked spec/issue into a structured manifest with acceptance criteria.\nCONSTRAINTS:\n  - Output YAML with: title, priority, ac[]\n  - Flag any ambiguous requirements\n  - Do NOT modify any code`}
                {phase.id === 'arch' && `ROLE: You are the Architect agent.\nTASK: Produce an ADR for the given spec.\nCONSTRAINTS:\n  - Evaluate ≥ 2 alternative patterns\n  - Document chosen pattern and rationale\n  - List files to create/modify + line estimates\n  - NO schema changes without explicit approval`}
                {phase.id === 'code' && `ROLE: You are the Code Agent.\nTASK: Implement the ADR.\nCONSTRAINTS:\n  - Follow existing patterns in the codebase\n  - NEVER touch /core/auth/**\n  - Use PaymentClient at lib/payment_client.rb\n  - No card numbers/CVVs in logs\n  - Coverage MUST reach ≥ 80%`}
                {phase.id === 'tests' && `ROLE: You are the Test Writer agent.\nTASK: Generate tests for all new code.\nCONSTRAINTS:\n  - Unit tests for every public method\n  - Integration test for happy path\n  - Edge cases: timeout, rate-limit, decline\n  - Coverage ≥ 80%`}
                {phase.id === 'security' && `ROLE: You are the Security Gate agent.\nTASK: Analyse all code changes for vulnerabilities.\nTOOLS: snyk, semgrep, sonarqube, truffleHog\nCONSTRAINTS:\n  - Block on CVE ≥ HIGH (no exceptions)\n  - Delegate MEDIUM fixes to Auto-Fixer sub-agent\n  - Output security report JSON`}
                {phase.id === 'pr' && `ROLE: You are the PR Author agent.\nTASK: Open a pull request for all changes.\nCONSTRAINTS:\n  - Title: [ALDLC] <spec title>\n  - Auto-tag reviewers from CODEOWNERS\n  - Link spec ID in PR description\n  - Ensure CI passes before requesting review`}
              </div>
              <button style={{
                marginTop: 8, fontFamily: MONO, fontSize: 10, color: BLUE,
                background: 'transparent', border: `1px solid ${B1}`, borderRadius: 4,
                padding: '4px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <Settings2 size={10} /> Edit prompt →
              </button>
            </div>
          </div>
        )}

        {/* Tools tab */}
        {tab === 'tools' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginBottom: 4 }}>
              MCP tools available to this agent
            </div>
            {phase.tools.map(tool => (
              <div key={tool.id} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                background: CARD, border: `1px solid ${B1}`, borderRadius: 7, padding: '10px 12px',
              }}>
                <span style={{ fontSize: 16 }}>{tool.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: 500, color: T1 }}>{tool.name}</div>
                  <div style={{ fontFamily: MONO, fontSize: 9, color: T3 }}>MCP integration</div>
                </div>
                <button
                  onClick={() => onUpdate({
                    ...phase,
                    tools: phase.tools.map(t => t.id === tool.id ? { ...t, enabled: !t.enabled } : t),
                  })}
                  style={{
                    width: 34, height: 18, borderRadius: 9, border: 'none', cursor: 'pointer',
                    background: tool.enabled ? GREEN : B2, position: 'relative', transition: 'background 0.2s',
                  }}
                >
                  <span style={{
                    position: 'absolute', top: 2, left: tool.enabled ? 17 : 2,
                    width: 14, height: 14, borderRadius: '50%', background: '#fff',
                    transition: 'left 0.2s',
                  }} />
                </button>
              </div>
            ))}
            <button style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'transparent', border: `1px dashed ${B2}`, borderRadius: 7,
              padding: '10px 12px', cursor: 'pointer', color: T3, fontFamily: MONO, fontSize: 11,
            }}>
              <Plus size={12} /> Add MCP tool
            </button>
          </div>
        )}

        {/* Sub-agents tab */}
        {tab === 'subagents' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, color: T3, marginBottom: 4 }}>
              Subagents spawned by this orchestrator phase. Each runs in an isolated Claude session.
            </div>
            {phase.subAgents.length === 0 && (
              <div style={{
                background: CARD, border: `1px dashed ${B2}`, borderRadius: 8,
                padding: '24px 20px', textAlign: 'center',
                fontFamily: MONO, fontSize: 11, color: T3,
              }}>
                No sub-agents for this phase.<br />
                <span style={{ color: T2 }}>Add one to run parallel specialist tasks.</span>
              </div>
            )}
            {phase.subAgents.map(sa => {
              const sm = MODEL_INFO[sa.model]
              return (
                <div key={sa.id} style={{
                  background: CARD, border: `1px solid ${B1}`, borderRadius: 8, padding: '12px 14px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <div style={{
                      width: 22, height: 22, borderRadius: 5,
                      background: `${AMBER}18`, border: `1px solid ${AMBER}40`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11,
                    }}>⚡</div>
                    <div>
                      <div style={{ fontFamily: SANS, fontSize: 12, fontWeight: 600, color: T1 }}>{sa.name}</div>
                      <div style={{ fontFamily: MONO, fontSize: 9, color: sm.color }}>{sm.label}</div>
                    </div>
                  </div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: T3, lineHeight: 1.5 }}>{sa.role}</div>
                </div>
              )
            })}
            <button style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'transparent', border: `1px dashed ${B2}`, borderRadius: 7,
              padding: '10px 12px', cursor: 'pointer', color: T3, fontFamily: MONO, fontSize: 11,
            }}>
              <Plus size={12} /> Add sub-agent
            </button>

            {/* Claude Agent SDK reference */}
            <div style={{
              marginTop: 8, background: `${BLUE}08`, border: `1px solid ${BLUE}25`,
              borderRadius: 7, padding: '10px 12px',
            }}>
              <div style={{ fontFamily: MONO, fontSize: 9, color: BLUE, marginBottom: 4 }}>
                Powered by Claude Agent SDK
              </div>
              <div style={{ fontFamily: MONO, fontSize: 10, color: T3, lineHeight: 1.5 }}>
                Sub-agents run in isolated Claude Code sessions with scoped tools. The parent phase acts as the orchestrator, delegating via the Task tool.
              </div>
              <button style={{
                marginTop: 6, fontFamily: MONO, fontSize: 9, color: BLUE,
                background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                display: 'flex', alignItems: 'center', gap: 3,
              }}>
                View SDK docs <ExternalLink size={9} />
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ── Flows Page ─────────────────────────────────────────────────────────────────

export default function FlowsPage() {
  const [phases, setPhases] = useState<Phase[]>(INITIAL_PHASES)
  const [selected, setSelected] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const selectedPhase = phases.find(p => p.id === selected) ?? null
  const totalCredits  = phases.reduce((s, p) => s + (p.enabled ? p.estCredits : 0), 0)
  const enabledCount  = phases.filter(p => p.enabled).length

  function updatePhase(updated: Phase) {
    setPhases(prev => prev.map(p => p.id === updated.id ? updated : p))
  }

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - var(--topbar-height))', background: BG, fontFamily: SANS }}>
      {/* Main canvas */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Header */}
        <div style={{
          padding: '18px 28px', borderBottom: `1px solid ${B1}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0, background: SURFACE,
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <h1 style={{ fontFamily: HAND, fontSize: 22, fontWeight: 700, color: T1, margin: 0 }}>
                Agent Flows
              </h1>
              <span style={{ fontFamily: MONO, fontSize: 9, color: BLUE, background: `${BLUE}12`, border: `1px solid ${BLUE}30`, borderRadius: 4, padding: '2px 7px' }}>
                SDLC Pipeline · v1
              </span>
            </div>
            <div style={{ fontFamily: MONO, fontSize: 11, color: T3 }}>
              {enabledCount}/{phases.length} phases active · ~{totalCredits} credits/build · Claude Agent SDK orchestration
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ fontFamily: MONO, fontSize: 10, color: T3, background: CARD, border: `1px solid ${B1}`, borderRadius: 5, padding: '4px 10px' }}>
              Inspired by LangGraph + CrewAI + Patchwork
            </div>
            <button
              onClick={() => setRunning(r => !r)}
              style={{
                fontFamily: MONO, fontSize: 11, fontWeight: 700, color: '#fff',
                background: running ? '#ef4444' : GREEN, border: 'none', borderRadius: 6,
                padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              {running ? <><X size={12} /> Stop flow</> : <><Play size={12} /> Test flow</>}
            </button>
          </div>
        </div>

        {/* Architecture reference strip */}
        <div style={{
          padding: '8px 28px', borderBottom: `1px solid ${B1}`, background: `${BLUE}04`,
          display: 'flex', gap: 20, alignItems: 'center', flexShrink: 0,
        }}>
          {[
            { label: 'Orchestrator', desc: 'ALDLC engine · delegates phases', color: BLUE },
            { label: 'Subagents', desc: 'Claude Code sessions · scoped tools', color: AMBER },
            { label: 'MCP tools', desc: 'GitHub · Jira · E2B · Snyk…', color: GREEN },
            { label: 'Conditional edges', desc: 'Gate next phase on criteria', color: '#f59e0b' },
          ].map(({ label, desc, color }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
              <span style={{ fontFamily: MONO, fontSize: 10, color: T1, fontWeight: 600 }}>{label}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>— {desc}</span>
            </div>
          ))}
        </div>

        {/* Canvas */}
        <div style={{ flex: 1, overflowX: 'auto', overflowY: 'auto', padding: '36px 28px' }}>
          {/* Pipeline row */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 0, marginBottom: 32 }}>
            {phases.map((phase, i) => (
              <div key={phase.id} style={{ display: 'flex', alignItems: 'center' }}>
                <PhaseNode
                  phase={phase}
                  selected={selected === phase.id}
                  onClick={() => setSelected(selected === phase.id ? null : phase.id)}
                />
                {i < phases.length - 1 && EDGES[i] && (
                  <EdgeArrow edge={EDGES[i]} />
                )}
              </div>
            ))}
          </div>

          {/* Edge legend */}
          <div style={{ display: 'flex', gap: 24, marginBottom: 32 }}>
            {[
              { type: 'sequential', label: 'Sequential', color: B2 },
              { type: 'conditional', label: 'Conditional gate', color: AMBER },
              { type: 'parallel', label: 'Parallel fan-out', color: PURPLE },
            ].map(({ type, label, color }) => (
              <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ height: 1.5, width: 20, background: color }} />
                <ChevronRight size={10} color={color} />
                <span style={{ fontFamily: MONO, fontSize: 10, color: T3 }}>{label}</span>
              </div>
            ))}
          </div>

          {/* Stats row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, maxWidth: 800 }}>
            {[
              { label: 'Est. credits/build', value: `~${totalCredits}`, sub: `≈ $${(totalCredits * 0.001).toFixed(2)} at $1/1000cr`, color: BLUE },
              { label: 'Active phases',       value: `${enabledCount}/${phases.length}`, sub: 'all passing gates', color: GREEN },
              { label: 'Total sub-agents',    value: `${phases.flatMap(p => p.subAgents).length}`, sub: 'parallel specialists', color: AMBER },
              { label: 'MCP integrations',    value: `${[...new Set(phases.flatMap(p => p.tools.filter(t => t.enabled).map(t => t.id)))].length}`, sub: 'across all phases', color: PURPLE },
            ].map(({ label, value, sub, color }) => (
              <div key={label} style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 8, padding: '12px 14px' }}>
                <div style={{ fontFamily: MONO, fontSize: 9, color: T3, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{label}</div>
                <div style={{ fontFamily: HAND, fontSize: 22, fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
                <div style={{ fontFamily: MONO, fontSize: 9, color: T3, marginTop: 4 }}>{sub}</div>
              </div>
            ))}
          </div>

          {/* Framework reference */}
          <div style={{ marginTop: 28, padding: '14px 18px', background: `${PURPLE}06`, border: `1px solid ${PURPLE}20`, borderRadius: 10, maxWidth: 800 }}>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: PURPLE, marginBottom: 8 }}>
              How this maps to open-source frameworks
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              {[
                { name: 'Patchwork (patched.codes)', desc: 'Each phase = a Patchflow step. Atomic, composable, prompt-templated.', icon: '🩹' },
                { name: 'LangGraph', desc: 'Phases are graph nodes. Edges encode conditional routing + state.', icon: '🔗' },
                { name: 'Claude Agent SDK', desc: 'Orchestrator delegates to sub-agents via Task tool with scoped MCPs.', icon: '🤖' },
              ].map(({ name, desc, icon }) => (
                <div key={name} style={{ background: CARD, border: `1px solid ${B1}`, borderRadius: 7, padding: '10px 12px' }}>
                  <div style={{ fontSize: 18, marginBottom: 6 }}>{icon}</div>
                  <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 600, color: T1, marginBottom: 4 }}>{name}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: T3, lineHeight: 1.5 }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Detail panel */}
      <AnimatePresence>
        {selectedPhase && (
          <DetailPanel
            key={selectedPhase.id}
            phase={selectedPhase}
            onClose={() => setSelected(null)}
            onUpdate={updatePhase}
          />
        )}
      </AnimatePresence>

      {/* Run overlay */}
      <AnimatePresence>
        {running && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
              zIndex: 200, background: '#0e1019', border: '1px solid #22c55e',
              borderRadius: 10, padding: '12px 24px',
              display: 'flex', alignItems: 'center', gap: 12,
              boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', animation: 'pulseDot 1.4s ease-in-out infinite', display: 'inline-block' }} />
            <span style={{ fontFamily: MONO, fontSize: 12, color: '#e2e8f0' }}>
              Flow running · Spec phase · haiku-4.5 · 0 credits used
            </span>
            <button onClick={() => setRunning(false)}
              style={{ background: 'none', border: `1px solid rgba(239,68,68,0.4)`, borderRadius: 4, padding: '3px 10px', cursor: 'pointer', color: '#ef4444', fontFamily: MONO, fontSize: 10 }}>
              Stop
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`@keyframes pulseDot { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.5;transform:scale(0.7)} }`}</style>
    </div>
  )
}
