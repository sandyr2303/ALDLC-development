import React, { useState } from 'react'
import * as Select from '@radix-ui/react-select'
import { ArrowUpRight, ChevronDown, Download, TrendingUp } from 'lucide-react'
import { DataTable } from '@/components/shared/DataTable'
import type { ColumnDef } from '@tanstack/react-table'

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProjectCost {
  id: string
  project: string
  tasks: number
  tokens: string
  cost: string
  vsLastPeriod: string
  vsLastPeriodDir: 'up' | 'down' | 'neutral'
  avgPerTask: string
}

interface ModelCost {
  id: string
  model: string
  provider: 'Anthropic' | 'OpenAI' | 'Google' | 'Qwen'
  taskCount: number
  inputTokens: string
  outputTokens: string
  cost: string
  pctOfTotal: number
}

// ── Mock Data ─────────────────────────────────────────────────────────────────

const PROJECT_COSTS: ProjectCost[] = [
  {
    id: 'p1',
    project: 'payments-platform',
    tasks: 142,
    tokens: '4.2M',
    cost: '$62.40',
    vsLastPeriod: '+8.4%',
    vsLastPeriodDir: 'up',
    avgPerTask: '$0.44',
  },
  {
    id: 'p2',
    project: 'auth-service',
    tasks: 87,
    tokens: '2.1M',
    cost: '$28.90',
    vsLastPeriod: '+14.2%',
    vsLastPeriodDir: 'up',
    avgPerTask: '$0.33',
  },
  {
    id: 'p3',
    project: 'notification-svc',
    tasks: 54,
    tokens: '1.3M',
    cost: '$18.20',
    vsLastPeriod: '-3.1%',
    vsLastPeriodDir: 'down',
    avgPerTask: '$0.34',
  },
  {
    id: 'p4',
    project: 'api-gateway',
    tasks: 43,
    tokens: '980K',
    cost: '$14.70',
    vsLastPeriod: '+2.8%',
    vsLastPeriodDir: 'up',
    avgPerTask: '$0.34',
  },
  {
    id: 'p5',
    project: 'orders-db',
    tasks: 31,
    tokens: '720K',
    cost: '$12.10',
    vsLastPeriod: '+22.4%',
    vsLastPeriodDir: 'up',
    avgPerTask: '$0.39',
  },
  {
    id: 'p6',
    project: 'data-pipeline',
    tasks: 28,
    tokens: '620K',
    cost: '$8.40',
    vsLastPeriod: '-11.2%',
    vsLastPeriodDir: 'down',
    avgPerTask: '$0.30',
  },
  {
    id: 'p7',
    project: 'reporting-svc',
    tasks: 19,
    tokens: '340K',
    cost: '$3.90',
    vsLastPeriod: '0%',
    vsLastPeriodDir: 'neutral',
    avgPerTask: '$0.21',
  },
]

const MODEL_COSTS: ModelCost[] = [
  {
    id: 'm1',
    model: 'claude-opus-4',
    provider: 'Anthropic',
    taskCount: 148,
    inputTokens: '3.8M',
    outputTokens: '980K',
    cost: '$50.52',
    pctOfTotal: 34,
  },
  {
    id: 'm2',
    model: 'gpt-4o',
    provider: 'OpenAI',
    taskCount: 112,
    inputTokens: '2.6M',
    outputTokens: '640K',
    cost: '$41.60',
    pctOfTotal: 28,
  },
  {
    id: 'm3',
    model: 'gemini-1.5-pro',
    provider: 'Google',
    taskCount: 89,
    inputTokens: '2.1M',
    outputTokens: '510K',
    cost: '$32.68',
    pctOfTotal: 22,
  },
  {
    id: 'm4',
    model: 'qwen-2.5-72b',
    provider: 'Qwen',
    taskCount: 55,
    inputTokens: '1.2M',
    outputTokens: '290K',
    cost: '$23.76',
    pctOfTotal: 16,
  },
]

// ── Provider config ───────────────────────────────────────────────────────────

const PROVIDER_COLORS: Record<string, string> = {
  Anthropic: '#F97316',
  OpenAI: '#22C55E',
  Google: '#3B82F6',
  Qwen: '#A855F7',
}

// ── Model Distribution Bar ────────────────────────────────────────────────────

function ModelDistBar() {
  const segments = [
    { label: 'Opus', pct: 34, color: '#F97316' },
    { label: 'GPT', pct: 28, color: '#22C55E' },
    { label: 'Gemini', pct: 22, color: '#3B82F6' },
    { label: 'Qwen', pct: 16, color: '#A855F7' },
  ]

  return (
    <div>
      {/* Bar */}
      <div
        style={{
          display: 'flex',
          height: '8px',
          borderRadius: '4px',
          overflow: 'hidden',
          marginBottom: '10px',
          gap: '2px',
        }}
      >
        {segments.map((s) => (
          <div
            key={s.label}
            style={{
              width: `${s.pct}%`,
              background: s.color,
              borderRadius: '2px',
            }}
          />
        ))}
      </div>
      {/* Legend */}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
        {segments.map((s) => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '2px',
                background: s.color,
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#94A3B8' }}>
              {s.label} {s.pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Summary Cards ─────────────────────────────────────────────────────────────

function SummaryCard({
  label,
  primary,
  secondary,
  secondaryColor,
  secondaryIcon,
  children,
}: {
  label: string
  primary: string
  secondary?: string
  secondaryColor?: string
  secondaryIcon?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div
      style={{
        background: '#111320',
        border: '1px solid #1C1E30',
        borderRadius: '8px',
        padding: '20px',
        flex: 1,
        minWidth: '220px',
      }}
    >
      <div
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '11px',
          color: '#5A6080',
          letterSpacing: '0.08em',
          marginBottom: '12px',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: "'Syne', sans-serif",
          fontSize: '28px',
          fontWeight: 800,
          color: '#E2E8F0',
          marginBottom: '8px',
        }}
      >
        {primary}
      </div>
      {secondary && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {secondaryIcon}
          <span
            style={{
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '12px',
              color: secondaryColor ?? '#94A3B8',
            }}
          >
            {secondary}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}

// ── Radix Select ──────────────────────────────────────────────────────────────

function PeriodSelect() {
  const [value, setValue] = useState('30d')
  return (
    <Select.Root value={value} onValueChange={setValue}>
      <Select.Trigger
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: '#111320',
          border: '1px solid #1C1E30',
          borderRadius: '6px',
          padding: '8px 14px',
          color: '#E2E8F0',
          fontSize: '13px',
          fontFamily: "'Inter', sans-serif",
          cursor: 'pointer',
          outline: 'none',
        }}
      >
        <Select.Value />
        <Select.Icon>
          <ChevronDown size={13} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          style={{
            background: '#0D0F1A',
            border: '1px solid #252840',
            borderRadius: '6px',
            padding: '4px',
            zIndex: 100,
            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
          }}
        >
          <Select.Viewport>
            {[
              { value: '7d', label: 'Last 7 days' },
              { value: '30d', label: 'Last 30 days' },
              { value: '90d', label: 'Last 90 days' },
              { value: 'ytd', label: 'Year to date' },
            ].map((opt) => (
              <Select.Item
                key={opt.value}
                value={opt.value}
                style={{
                  padding: '8px 14px',
                  fontSize: '13px',
                  color: '#E2E8F0',
                  cursor: 'pointer',
                  borderRadius: '4px',
                  outline: 'none',
                }}
              >
                <Select.ItemText>{opt.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

// ── Section Header ────────────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return (
    <div
      style={{
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.12em',
        color: '#5A6080',
        textTransform: 'uppercase',
        marginBottom: '12px',
      }}
    >
      {title}
    </div>
  )
}

// ── Project Table Columns ──────────────────────────────────────────────────────

const PROJECT_COLUMNS: ColumnDef<ProjectCost>[] = [
  {
    id: 'project',
    accessorKey: 'project',
    header: 'Project',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', color: '#E2E8F0' }}>
        {row.original.project}
      </span>
    ),
  },
  {
    id: 'tasks',
    accessorKey: 'tasks',
    header: 'Tasks',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.tasks}
      </span>
    ),
  },
  {
    id: 'tokens',
    accessorKey: 'tokens',
    header: 'Tokens',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.tokens}
      </span>
    ),
  },
  {
    id: 'cost',
    accessorKey: 'cost',
    header: 'Cost',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: 600, color: '#E2E8F0' }}>
        {row.original.cost}
      </span>
    ),
  },
  {
    id: 'vsLastPeriod',
    header: 'vs Last Period',
    cell: ({ row }) => {
      const { vsLastPeriod, vsLastPeriodDir } = row.original
      const color = vsLastPeriodDir === 'up' ? '#F59E0B' : vsLastPeriodDir === 'down' ? '#22C55E' : '#5A6080'
      return (
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '12px',
            color,
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
          }}
        >
          {vsLastPeriodDir === 'up' && <ArrowUpRight size={12} />}
          {vsLastPeriod}
        </span>
      )
    },
  },
  {
    id: 'avgPerTask',
    header: 'Avg per Task',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.avgPerTask}
      </span>
    ),
  },
]

// ── Model Table Columns ───────────────────────────────────────────────────────

const MODEL_COLUMNS: ColumnDef<ModelCost>[] = [
  {
    id: 'model',
    header: 'Model',
    cell: ({ row }) => (
      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: PROVIDER_COLORS[row.original.provider],
            display: 'inline-block',
            flexShrink: 0,
          }}
        />
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', color: '#E2E8F0' }}>
          {row.original.model}
        </span>
      </span>
    ),
  },
  {
    id: 'provider',
    accessorKey: 'provider',
    header: 'Provider',
    cell: ({ row }) => (
      <span
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '12px',
          color: PROVIDER_COLORS[row.original.provider],
        }}
      >
        {row.original.provider}
      </span>
    ),
  },
  {
    id: 'taskCount',
    accessorKey: 'taskCount',
    header: 'Task Count',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.taskCount}
      </span>
    ),
  },
  {
    id: 'inputTokens',
    header: 'Input Tokens',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.inputTokens}
      </span>
    ),
  },
  {
    id: 'outputTokens',
    header: 'Output Tokens',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#94A3B8' }}>
        {row.original.outputTokens}
      </span>
    ),
  },
  {
    id: 'cost',
    header: 'Cost',
    cell: ({ row }) => (
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: 600, color: '#E2E8F0' }}>
        {row.original.cost}
      </span>
    ),
  },
  {
    id: 'pctOfTotal',
    header: '% of Total',
    cell: ({ row }) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            height: '4px',
            width: '60px',
            background: '#1C1E30',
            borderRadius: '2px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${row.original.pctOfTotal}%`,
              background: PROVIDER_COLORS[row.original.provider],
              borderRadius: '2px',
            }}
          />
        </div>
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '12px',
            color: '#94A3B8',
            textAlign: 'right',
            minWidth: '32px',
          }}
        >
          {row.original.pctOfTotal}%
        </span>
      </div>
    ),
  },
]

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CostsPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#07080F',
        color: '#E2E8F0',
        fontFamily: "'Inter', sans-serif",
        padding: '32px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', flexWrap: 'wrap', gap: '12px' }}>
        <h1
          style={{
            fontFamily: "'Syne', sans-serif",
            fontSize: '26px',
            fontWeight: 800,
            color: '#E2E8F0',
            margin: 0,
          }}
        >
          Cost Analytics
        </h1>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            style={{
              background: 'transparent',
              border: '1px solid #252840',
              borderRadius: '6px',
              padding: '8px 14px',
              color: '#94A3B8',
              fontSize: '13px',
              fontFamily: "'Inter', sans-serif",
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Download size={13} />
            Export CSV
          </button>
          <PeriodSelect />
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '36px', flexWrap: 'wrap' }}>
        <SummaryCard
          label="Total Spend"
          primary="$148.60"
          secondary="+12.2% vs last period"
          secondaryColor="#F59E0B"
          secondaryIcon={<TrendingUp size={13} color="#F59E0B" />}
        />
        <SummaryCard
          label="Cost per PR"
          primary="$4.20"
          secondary="37 PRs merged"
          secondaryColor="#5A6080"
        />
        <SummaryCard label="Model Distribution" primary="">
          <div style={{ marginTop: '-12px' }}>
            <ModelDistBar />
          </div>
        </SummaryCard>
      </div>

      {/* Cost by Project */}
      <div style={{ marginBottom: '36px' }}>
        <SectionHeader title="Cost by Project" />
        <div
          style={{
            background: '#0D0F1A',
            border: '1px solid #1C1E30',
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <DataTable
            data={PROJECT_COSTS}
            columns={PROJECT_COLUMNS}
            showSearch={false}
            exportFilename="cost-by-project"
          />
        </div>
      </div>

      {/* Cost by Model */}
      <div style={{ marginBottom: '36px' }}>
        <SectionHeader title="Cost by Model" />
        <div
          style={{
            background: '#0D0F1A',
            border: '1px solid #1C1E30',
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <DataTable
            data={MODEL_COSTS}
            columns={MODEL_COLUMNS}
            showSearch={false}
            exportFilename="cost-by-model"
          />
        </div>
      </div>
    </div>
  )
}
