import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string | number
  tone?: 'default' | 'success' | 'warning' | 'info'
  onClick?: () => void
}

const valueColors = {
  default: 'text-text',
  success: 'text-match-high',
  warning: 'text-match-mid',
  info: 'text-accent',
}

export function StatCard({ label, value, tone = 'default', onClick }: StatCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'bg-surface rounded-lg border border-border p-5 text-left transition-colors',
        onClick && 'hover:border-accent/40 cursor-pointer',
      )}
    >
      <p className="text-xs text-muted mb-1">{label}</p>
      <p className={cn('text-2xl font-semibold', valueColors[tone])}>{value}</p>
    </button>
  )
}
