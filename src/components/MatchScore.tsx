import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'
import { getMatchLevel } from '@/lib/matching'

interface MatchScoreProps {
  score: number
  size?: 'sm' | 'md' | 'lg'
  showLabel?: boolean
}

const sizeMap = {
  sm: { ring: 36, text: 'text-[10px]', stroke: 3 },
  md: { ring: 44, text: 'text-xs', stroke: 3 },
  lg: { ring: 64, text: 'text-sm', stroke: 4 },
}

export function MatchScore({ score, size = 'md', showLabel = false }: MatchScoreProps) {
  const level = getMatchLevel(score)
  const color =
    level === 'high' ? 'text-match-high border-match-high' :
    level === 'mid' ? 'text-match-mid border-match-mid' :
    'text-match-low border-match-low'

  const s = sizeMap[size]
  const radius = (s.ring - s.stroke * 2) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="relative flex items-center justify-center"
        style={{ width: s.ring, height: s.ring }}
      >
        <svg className="absolute -rotate-90" width={s.ring} height={s.ring}>
          <circle
            cx={s.ring / 2}
            cy={s.ring / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={s.stroke}
            className="text-border"
          />
          <circle
            cx={s.ring / 2}
            cy={s.ring / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={s.stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={color.split(' ')[0]}
          />
        </svg>
        <span className={cn('font-semibold', s.text, color.split(' ')[0])}>
          {score}%
        </span>
      </div>
      {showLabel && (
        <span className={cn('text-xs font-medium', color.split(' ')[0])}>
          {level === 'high' ? '高匹配' : level === 'mid' ? '中匹配' : '低匹配'}
        </span>
      )}
    </div>
  )
}

export function MatchBadge({ score }: { score: number }) {
  const level = getMatchLevel(score)
  const label = level === 'high' ? '高匹配' : level === 'mid' ? '中匹配' : '低匹配'
  const tone = level === 'high' ? 'success' : level === 'mid' ? 'warning' : 'neutral'
  return <Badge tone={tone}>{label}</Badge>
}
