/**
 * DataTable — professional sortable, filterable data table.
 *
 * Built on @tanstack/react-table v8. Supports:
 *   - Column sorting (click header to cycle asc → desc → none)
 *   - Global filter
 *   - Alternating row stripes
 *   - Row click handler
 *   - Shimmer skeleton loading state (8 rows)
 *   - Empty state with optional action
 *   - CSV export button
 */

import React, { useState, useCallback } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { ChevronUp, ChevronDown, ChevronsUpDown, Download, Search } from 'lucide-react'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DataTableProps<T> {
  data: T[]
  columns: ColumnDef<T>[]
  onRowClick?: (row: T) => void
  loading?: boolean
  emptyText?: string
  emptyActionLabel?: string
  onEmptyAction?: () => void
  /** Filename for the CSV export (without extension) */
  exportFilename?: string
  /** Whether to show the global search filter input */
  showSearch?: boolean
  /** Max height with overflow-y scroll */
  maxHeight?: string
}

// ── CSV Export helper ─────────────────────────────────────────────────────────

function exportToCsv<T>(data: T[], columns: ColumnDef<T>[], filename: string) {
  const headers = columns
    .map((col) => (typeof col.header === 'string' ? col.header : String(col.id ?? '')))
    .join(',')

  const rows = data.map((row) =>
    columns
      .map((col) => {
        const accessor = (col as { accessorKey?: string }).accessorKey
        if (accessor) {
          const value = (row as Record<string, unknown>)[accessor]
          const str = value == null ? '' : String(value)
          // Escape commas and quotes
          return str.includes(',') || str.includes('"')
            ? `"${str.replace(/"/g, '""')}"`
            : str
        }
        return ''
      })
      .join(',')
  )

  const csv = [headers, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

// ── Skeleton Row ──────────────────────────────────────────────────────────────

function SkeletonRow({ colCount }: { colCount: number }) {
  return (
    <tr>
      {Array.from({ length: colCount }).map((_, i) => (
        <td
          key={i}
          style={{
            padding: '10px 16px',
            borderBottom: '1px solid #1C1E30',
          }}
        >
          <div
            className="skeleton"
            style={{
              height: '12px',
              borderRadius: '3px',
              width: i === 0 ? '60%' : i % 3 === 0 ? '40%' : '75%',
              background: 'linear-gradient(90deg, #111320 25%, #161928 50%, #111320 75%)',
              backgroundSize: '800px 100%',
              animation: 'shimmer 1.4s ease-in-out infinite',
            }}
          />
        </td>
      ))}
    </tr>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function DataTable<T>({
  data,
  columns,
  onRowClick,
  loading = false,
  emptyText = 'No data found',
  emptyActionLabel,
  onEmptyAction,
  exportFilename = 'export',
  showSearch = false,
  maxHeight,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = useState('')
  const [hoveredRowIndex, setHoveredRowIndex] = useState<number | null>(null)

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

  const handleExport = useCallback(() => {
    exportToCsv(data, columns, exportFilename)
  }, [data, columns, exportFilename])

  const rows = table.getRowModel().rows
  const headerGroups = table.getHeaderGroups()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
      {/* ── Toolbar ─────────────────────────────────────────────────────── */}
      {(showSearch || true) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 0 10px 0',
            gap: '8px',
          }}
        >
          {/* Search */}
          {showSearch && (
            <div style={{ position: 'relative', flex: 1, maxWidth: '280px' }}>
              <Search
                size={12}
                color="#5A6080"
                style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder="Filter..."
                style={{
                  width: '100%',
                  background: '#0D0F1A',
                  border: '1px solid #252840',
                  borderRadius: '4px',
                  padding: '5px 8px 5px 26px',
                  fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                  fontSize: '11px',
                  color: '#E2E8F0',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#2563EB'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#252840'
                }}
              />
            </div>
          )}

          <div style={{ marginLeft: 'auto' }}>
            {/* Export CSV */}
            <button
              onClick={handleExport}
              title="Export CSV"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                background: 'transparent',
                border: '1px solid #252840',
                borderRadius: '4px',
                padding: '5px 10px',
                fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                fontSize: '10px',
                color: '#94A3B8',
                cursor: 'pointer',
                letterSpacing: '0.05em',
                transition: 'border-color 0.15s, color 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#363B5C'
                e.currentTarget.style.color = '#E2E8F0'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#252840'
                e.currentTarget.style.color = '#94A3B8'
              }}
            >
              <Download size={11} />
              Export CSV
            </button>
          </div>
        </div>
      )}

      {/* ── Table wrapper ───────────────────────────────────────────────── */}
      <div
        style={{
          overflowX: 'auto',
          overflowY: maxHeight ? 'auto' : 'visible',
          maxHeight,
          borderRadius: '6px',
          border: '1px solid #1C1E30',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'auto',
          }}
        >
          {/* ── Thead ─────────────────────────────────────────────────── */}
          <thead>
            {headerGroups.map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sortDir = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      style={{
                        padding: '10px 16px',
                        textAlign: 'left',
                        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                        fontSize: '10px',
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        color: sortDir ? '#E2E8F0' : '#5A6080',
                        background: '#07080F',
                        borderBottom: '1px solid #1C1E30',
                        fontWeight: 500,
                        cursor: canSort ? 'pointer' : 'default',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                        position: 'sticky',
                        top: 0,
                        zIndex: 1,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort && (
                          <span style={{ flexShrink: 0, opacity: sortDir ? 1 : 0.4 }}>
                            {sortDir === 'asc' ? (
                              <ChevronUp size={11} />
                            ) : sortDir === 'desc' ? (
                              <ChevronDown size={11} />
                            ) : (
                              <ChevronsUpDown size={11} />
                            )}
                          </span>
                        )}
                      </span>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>

          {/* ── Tbody ─────────────────────────────────────────────────── */}
          <tbody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <SkeletonRow key={i} colCount={columns.length} />
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  style={{
                    padding: '48px 16px',
                    textAlign: 'center',
                    fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                    fontSize: '12px',
                    color: '#5A6080',
                    borderBottom: '1px solid #1C1E30',
                  }}
                >
                  <div>
                    <p style={{ margin: '0 0 8px 0' }}>{emptyText}</p>
                    {emptyActionLabel && onEmptyAction && (
                      <button
                        onClick={onEmptyAction}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#2563EB',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
                          fontSize: '11px',
                          textDecoration: 'underline',
                          padding: 0,
                        }}
                      >
                        {emptyActionLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row, rowIndex) => {
                const isOdd = rowIndex % 2 === 1
                const isHovered = hoveredRowIndex === rowIndex
                return (
                  <tr
                    key={row.id}
                    onClick={() => onRowClick?.(row.original)}
                    onMouseEnter={() => setHoveredRowIndex(rowIndex)}
                    onMouseLeave={() => setHoveredRowIndex(null)}
                    style={{
                      background: isHovered
                        ? '#161928'
                        : isOdd
                        ? 'rgba(255,255,255,0.015)'
                        : 'transparent',
                      cursor: onRowClick ? 'pointer' : 'default',
                      transition: 'background 0.1s',
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        style={{
                          padding: '10px 16px',
                          fontSize: '13px',
                          color: '#E2E8F0',
                          borderBottom: '1px solid #1C1E30',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Footer row count ────────────────────────────────────────────── */}
      {!loading && rows.length > 0 && (
        <p
          style={{
            margin: '6px 0 0 0',
            fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
            fontSize: '10px',
            color: '#5A6080',
            textAlign: 'right',
          }}
        >
          {rows.length} row{rows.length !== 1 ? 's' : ''}
          {data.length !== rows.length && ` (filtered from ${data.length})`}
        </p>
      )}
    </div>
  )
}

// ── Convenience cell renderers ────────────────────────────────────────────────

/** Render a number or timestamp in monospace font */
export function MonoCell({ value }: { value: React.ReactNode }) {
  return (
    <span
      style={{
        fontFamily: 'var(--font-mono, "IBM Plex Mono", monospace)',
        fontSize: '12px',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {value}
    </span>
  )
}

/** Render a cost in $0.00 format */
export function CostCell({ value }: { value: number }) {
  return (
    <MonoCell
      value={
        <span style={{ color: '#94A3B8' }}>
          ${value.toFixed(value < 0.01 ? 4 : 2)}
        </span>
      }
    />
  )
}

export default DataTable
