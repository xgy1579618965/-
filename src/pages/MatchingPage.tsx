import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, X } from 'lucide-react'
import { BidTable } from '@/components/BidTable'
import { Button } from '@/components/ui/Button'
import { defaultFilters } from '@/components/BidFiltersBar'
import { useAppStore } from '@/store/useAppStore'
import { resolveBidOpenDate } from '@/lib/bidDates'
import {
  BID_PRESET_LABELS,
  minScoreForMatchingPreset,
} from '@/lib/bidFilterPresets'

export function MatchingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filterBids = useAppStore((s) => s.filterBids)
  const matchRevision = useAppStore((s) => s.matchRevision)
  const minDisplayScore = useAppStore((s) => s.minDisplayScore)
  const preset = searchParams.get('preset')
  const effectiveMinScore = minScoreForMatchingPreset(preset, minDisplayScore)
  const isHighMatchPreset = preset === 'high-match'

  const bids = useMemo(
    () =>
      filterBids(defaultFilters, { minScore: effectiveMinScore }).sort(
        (a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0),
      ),
    [filterBids, effectiveMinScore, matchRevision],
  )

  const clearPreset = () => setSearchParams({})

  const handleExport = () => {
    const companyName = useAppStore.getState().company.name || '企业'
    const content = bids
      .map(
        (b) =>
          `【${b.matchScore}%】${b.title}\n  类型：${b.projectType} | 地市：${b.region} | 预算：${b.budget}万 | 开标：${resolveBidOpenDate(b) ?? '见详情'}\n  匹配详情：${b.matchDetails?.map((d) => `${d.satisfied ? '✓' : '✗'} ${d.requirement.name}`).join('、')}\n`,
      )
      .join('\n')
    const blob = new Blob(['\ufeff' + `${companyName} — 标讯匹配报告\n生成时间：${new Date().toLocaleString('zh-CN')}\n\n${content}`], {
      type: 'text/plain;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `匹配报告_${new Date().toISOString().slice(0, 10)}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">智能匹配</h1>
          <p className="text-muted text-sm mt-0.5">
            基于企业资质自动匹配，隐藏匹配度 &lt; {effectiveMinScore}% 的项目
          </p>
        </div>
        <Button variant="secondary" onClick={handleExport}>
          <Download className="w-4 h-4" />
          导出匹配报告
        </Button>
      </div>

      {isHighMatchPreset && (
        <div className="bg-primary-light border border-border rounded-lg px-4 py-2.5 flex items-center justify-between text-sm">
          <span>
            当前筛选：<span className="font-medium text-primary">{BID_PRESET_LABELS['high-match']}</span>
            {' · '}
            共 {bids.length} 条
          </span>
          <button
            type="button"
            onClick={clearPreset}
            className="inline-flex items-center gap-1 text-muted hover:text-accent text-xs"
          >
            <X className="w-3.5 h-3.5" />
            清除筛选
          </button>
        </div>
      )}

      <div className="bg-primary-light rounded-lg border border-border px-4 py-3 text-sm">
        共 {bids.length} 个可参与项目 · 按匹配度降序排列 · 资质变更后匹配结果自动更新
      </div>

      <BidTable bids={bids} />
    </div>
  )
}
