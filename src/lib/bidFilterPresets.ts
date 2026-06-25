import type { BidFilters } from '@/types'
import { defaultFilters } from '@/components/BidFiltersBar'

export type BidListPreset = 'today' | 'high-match' | 'closing-7d'

export const BID_PRESET_LABELS: Record<BidListPreset, string> = {
  today: '今日新增标讯',
  'high-match': '高匹配项目（≥85%）',
  'closing-7d': '7 日内开标截止',
}

export function isBidListPreset(value: string | null): value is BidListPreset {
  return value === 'today' || value === 'high-match' || value === 'closing-7d'
}

export function filtersFromBidPreset(preset: BidListPreset): BidFilters {
  switch (preset) {
    case 'today':
      return { ...defaultFilters, dateRange: 'today' }
    case 'high-match':
      return { ...defaultFilters, matchLevel: 'high' }
    case 'closing-7d':
      return { ...defaultFilters, bidOpenWithinDays: 7 }
  }
}

/** 智能匹配页 preset 对应的最低匹配度 */
export function minScoreForMatchingPreset(preset: string | null, fallback: number): number {
  if (preset === 'high-match') return 85
  return fallback
}
