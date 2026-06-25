import { cn } from '@/lib/utils'

type BadgeTone = 'success' | 'warning' | 'neutral' | 'info' | 'danger'

const tones: Record<BadgeTone, string> = {
  success: 'bg-emerald-50 text-match-high border-emerald-200',
  warning: 'bg-amber-50 text-match-mid border-amber-200',
  neutral: 'bg-slate-100 text-match-low border-slate-200',
  info: 'bg-blue-50 text-accent border-blue-200',
  danger: 'bg-red-50 text-warning border-red-200',
}

interface BadgeProps {
  children: React.ReactNode
  tone?: BadgeTone
  className?: string
}

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-2 py-0.5 text-xs font-medium border',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
