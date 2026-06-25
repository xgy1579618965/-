import { useState } from 'react'
import {
  FUJIAN_CITIES,
  PROJECT_TYPES,
  type BidFilters,
  type MatchLevelFilter,
} from '@/types'
import { MATCH_LEVEL_FILTER_LABELS } from '@/lib/matching'
import { Input, Select } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'

const defaultFilters: BidFilters = {
  keyword: '',
  regions: [],
  projectTypes: [],
  matchLevel: 'all',
  noticeType: 'all',
  minBudget: null,
  maxBudget: null,
  dateRange: 'all',
  bidOpenWithinDays: null,
}

interface BidFiltersBarProps {
  filters: BidFilters
  onChange: (filters: BidFilters) => void
  onSearch: () => void
  onReset?: () => void
}

export function BidFiltersBar({ filters, onChange, onSearch, onReset }: BidFiltersBarProps) {
  const [expanded, setExpanded] = useState(true)

  const toggleRegion = (region: string) => {
    const regions = filters.regions.includes(region)
      ? filters.regions.filter((r) => r !== region)
      : [...filters.regions, region]
    onChange({ ...filters, regions })
  }

  const toggleType = (type: string) => {
    const projectTypes = filters.projectTypes.includes(type)
      ? filters.projectTypes.filter((t) => t !== type)
      : [...filters.projectTypes, type]
    onChange({ ...filters, projectTypes })
  }

  return (
    <div className="bg-surface rounded-lg border border-border p-4 space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <Input
          label="关键词"
          placeholder="项目名称、招标人…"
          value={filters.keyword}
          onChange={(e) => onChange({ ...filters, keyword: e.target.value })}
          className="w-56"
        />
        <Select
          label="发布时间"
          value={filters.dateRange}
          onChange={(e) =>
            onChange({ ...filters, dateRange: e.target.value as BidFilters['dateRange'] })
          }
          options={[
            { value: 'all', label: '全部' },
            { value: 'today', label: '今天' },
            { value: 'week', label: '近 7 天' },
            { value: 'month', label: '近 30 天' },
          ]}
          className="w-32"
        />
        <Select
          label="匹配度"
          value={filters.matchLevel}
          onChange={(e) =>
            onChange({
              ...filters,
              matchLevel: e.target.value as MatchLevelFilter,
            })
          }
          options={(
            ['all', 'high', 'mid', 'low'] as const
          ).map((value) => ({
            value,
            label: MATCH_LEVEL_FILTER_LABELS[value],
          }))}
          className="w-40"
        />
        <Button onClick={onSearch}>搜索</Button>
        <Button
          variant="secondary"
          onClick={() => (onReset ? onReset() : onChange(defaultFilters))}
        >
          重置
        </Button>
        <Button variant="ghost" onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起筛选' : '展开筛选'}
        </Button>
      </div>

      {expanded && (
        <>
          <div>
            <p className="text-xs font-medium text-muted mb-2">地市</p>
            <div className="flex flex-wrap gap-2">
              {FUJIAN_CITIES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => toggleRegion(city)}
                  className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                    filters.regions.includes(city)
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface text-muted border-border hover:border-primary/40'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-muted mb-2">项目类型</p>
            <div className="flex flex-wrap gap-2">
              {PROJECT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                    filters.projectTypes.includes(type)
                      ? 'bg-accent text-white border-accent'
                      : 'bg-surface text-muted border-border hover:border-accent/40'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export { defaultFilters }
