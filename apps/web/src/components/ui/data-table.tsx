import { useState, useCallback, useMemo, type ReactNode } from 'react'
import { ChevronUpIcon, ChevronDownIcon, DownloadIcon } from '@radix-ui/react-icons'

// ── Types ─────────────────────────────────────────────────────────────────────

export type SortDirection = 'asc' | 'desc'

export interface ColumnDef<T> {
  key: string
  header: string
  accessor: (row: T) => ReactNode
  sortValue?: (row: T) => string | number | Date
  width?: string
  align?: 'left' | 'right' | 'center'
  className?: string
}

interface DataTableProps<T> {
  columns: ColumnDef<T>[]
  data: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  exportFilename?: string
  exportData?: (rows: T[]) => Record<string, unknown>[]
  loading?: boolean
  emptyState?: ReactNode
  className?: string
  stickyHeader?: boolean
  compact?: boolean
}

// ── Skeleton row ──────────────────────────────────────────────────────────────

function SkeletonRow({ colCount, compact }: { colCount: number; compact: boolean }) {
  return (
    <tr>
      {Array.from({ length: colCount }).map((_, i) => (
        <td
          key={i}
          style={{ padding: compact ? '6px 12px' : '10px 16px', borderBottom: '1px solid #1F2937' }}
        >
          <div
            className="skeleton"
            style={{
              height: '12px',
              borderRadius: '2px',
              width: i === 0 ? '60%' : i % 3 === 0 ? '40%' : '70%',
            }}
          />
        </td>
      ))}
    </tr>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  exportFilename,
  exportData,
  loading = false,
  emptyState,
  className,
  stickyHeader = false,
  compact = false,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<SortDirection>('asc')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)

  const handleSort = useCallback(
    (key: string) => {
      if (sortKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      } else {
        setSortKey(key)
        setSortDir('asc')
      }
    },
    [sortKey],
  )

  const sortedData = useMemo(() => {
    if (!sortKey) return data
    const col = columns.find((c) => c.key === sortKey)
    if (!col?.sortValue) return data

    return [...data].sort((a, b) => {
      const av = col.sortValue!(a)
      const bv = col.sortValue!(b)
      let cmp = 0
      if (av < bv) cmp = -1
      else if (av > bv) cmp = 1
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [data, sortKey, sortDir, columns])

  const handleExport = useCallback(() => {
    const rows = exportData
      ? exportData(sortedData)
      : (sortedData as unknown as Record<string, unknown>[])
    if (rows.length === 0) return

    const headers = Object.keys(rows[0] ?? {})
    const csvLines = [
      headers.join(','),
      ...rows.map((row) =>
        headers.map((h) => JSON.stringify(row[h] ?? '')).join(','),
      ),
    ]
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportFilename ?? 'export'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [sortedData, exportData, exportFilename])

  const cellPadding = compact ? '6px 12px' : '10px 16px'
  const headerPadding = compact ? '5px 12px' : '7px 16px'
  const cellFontSize = compact ? '11px' : '12px'

  return (
    <div
      className={className}
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      {/* Export button */}
      {exportFilename && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            paddingBottom: '8px',
          }}
        >
          <button
            onClick={handleExport}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              fontSize: '11px',
              fontFamily: 'var(--font-ui)',
              color: '#9CA3AF',
              backgroundColor: 'transparent',
              border: '1px solid #374151',
              borderRadius: '4px',
              cursor: 'pointer',
              transition: 'border-color 0.1s, color 0.1s, background 0.1s',
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLElement
              el.style.borderColor = '#4B5563'
              el.style.color = '#F9FAFB'
              el.style.backgroundColor = '#1A2235'
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLElement
              el.style.borderColor = '#374151'
              el.style.color = '#9CA3AF'
              el.style.backgroundColor = 'transparent'
            }}
          >
            <DownloadIcon style={{ width: '11px', height: '11px' }} />
            Export CSV
          </button>
        </div>
      )}

      {/* Table wrapper */}
      <div
        style={{
          overflowX: 'auto',
          overflowY: 'auto',
          border: '1px solid #1F2937',
          borderRadius: '5px',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
          }}
        >
          {/* ── Header ──────────────────────────────────────────── */}
          <thead
            style={
              stickyHeader
                ? { position: 'sticky', top: 0, zIndex: 10 }
                : undefined
            }
          >
            <tr style={{ backgroundColor: '#0A0F1A' }}>
              {columns.map((col) => {
                const isActiveSortCol = sortKey === col.key
                return (
                  <th
                    key={col.key}
                    onClick={col.sortValue ? () => handleSort(col.key) : undefined}
                    style={{
                      padding: headerPadding,
                      textAlign: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
                      borderBottom: '1px solid #1F2937',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      fontWeight: 500,
                      color: isActiveSortCol ? '#9CA3AF' : '#4B5563',
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      cursor: col.sortValue ? 'pointer' : 'default',
                      userSelect: 'none',
                      whiteSpace: 'nowrap',
                      width: col.width,
                      transition: 'color 0.1s',
                    }}
                    onMouseEnter={(e) => {
                      if (col.sortValue)
                        (e.currentTarget as HTMLElement).style.color = '#9CA3AF'
                    }}
                    onMouseLeave={(e) => {
                      if (col.sortValue)
                        (e.currentTarget as HTMLElement).style.color = isActiveSortCol ? '#9CA3AF' : '#4B5563'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {col.header}
                      {col.sortValue && (
                        <span
                          style={{
                            display: 'inline-flex',
                            flexDirection: 'column',
                            opacity: isActiveSortCol ? 1 : 0.35,
                          }}
                        >
                          <ChevronUpIcon
                            style={{
                              width: '9px',
                              height: '9px',
                              marginBottom: '-2px',
                              color: isActiveSortCol && sortDir === 'asc' ? '#2d5a9e' : 'currentColor',
                            }}
                          />
                          <ChevronDownIcon
                            style={{
                              width: '9px',
                              height: '9px',
                              color: isActiveSortCol && sortDir === 'desc' ? '#2d5a9e' : 'currentColor',
                            }}
                          />
                        </span>
                      )}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>

          {/* ── Body ────────────────────────────────────────────── */}
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <SkeletonRow key={i} colCount={columns.length} compact={compact} />
              ))
            ) : sortedData.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  style={{ padding: 0, border: 'none' }}
                >
                  {emptyState ?? (
                    <div
                      style={{
                        padding: '48px 0',
                        textAlign: 'center',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '12px',
                        color: '#4B5563',
                      }}
                    >
                      No data
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              sortedData.map((row, rowIndex) => {
                const key = rowKey(row)
                const isHovered = hoveredRow === key
                // Alternating row backgrounds
                const rowBg = isHovered
                  ? '#141D2E'
                  : rowIndex % 2 === 0
                  ? '#0F172A'
                  : '#111827'

                return (
                  <tr
                    key={key}
                    style={{
                      backgroundColor: rowBg,
                      cursor: onRowClick ? 'pointer' : 'default',
                      transition: 'background 0.1s',
                    }}
                    onMouseEnter={() => setHoveredRow(key)}
                    onMouseLeave={() => setHoveredRow(null)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={col.className}
                        style={{
                          padding: cellPadding,
                          fontSize: cellFontSize,
                          fontFamily: 'var(--font-ui)',
                          color: '#D1D5DB',
                          borderBottom: '1px solid #1F2937',
                          textAlign:
                            col.align === 'right'
                              ? 'right'
                              : col.align === 'center'
                              ? 'center'
                              : 'left',
                          verticalAlign: 'middle',
                        }}
                      >
                        {col.accessor(row)}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
