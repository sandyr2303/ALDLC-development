import type { ReactNode } from 'react'
import clsx from 'clsx'

interface EmptyStateProps {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  size = 'md',
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center text-center',
        size === 'sm' && 'py-8 px-4',
        size === 'md' && 'py-16 px-8',
        size === 'lg' && 'py-24 px-12',
        className,
      )}
    >
      {icon && (
        <div className="mb-4 text-slate-600">
          <div className={clsx(size === 'sm' ? 'w-8 h-8' : 'w-12 h-12')}>{icon}</div>
        </div>
      )}
      <p
        className={clsx(
          'font-ui font-medium text-[var(--color-text-primary)]',
          size === 'sm' ? 'text-sm' : 'text-base',
        )}
      >
        {title}
      </p>
      {description && (
        <p
          className={clsx(
            'mt-1 font-ui text-[var(--color-text-secondary)]',
            size === 'sm' ? 'text-xs' : 'text-sm',
          )}
        >
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
