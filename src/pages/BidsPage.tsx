import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, RefreshCw, Loader2, X } from 'lucide-react'
import { BidFiltersBar, defaultFilters } from '@/components/BidFiltersBar'
import { BidTable } from '@/components/BidTable'
import { Button } from '@/components/ui/Button'
import { resolveBidOpenDate } from '@/lib/bidDates'
import { resolveNoticeType } from '@/lib/bidNoticeType'
import { MATCH_LEVEL_FILTER_LABELS } from '@/lib/matching'
import {
  BID_PRESET_LABELS,
  filtersFromBidPreset,
  isBidListPreset,
} from '@/lib/bidFilterPresets'
import { useAppStore } from '@/store/useAppStore'
import type { BidFilters, NoticeType } from '@/types'

const bidsPageDefaultFilters: BidFilters = {
  ...defaultFilters,
  noticeType: '招标公告',
}

type NoticeTab = NoticeType | 'all'

const NOTICE_TABS: { key: NoticeTab; label: string }[] = [
  { key: '招标公告', label: '招标公告' },
  { key: '变更公告', label: '变更公告' },
  { key: 'all', label: '全部' },
]

export function BidsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filterBids = useAppStore((s) => s.filterBids)
  const getEnrichedBids = useAppStore((s) => s.getEnrichedBids)
  const matchRevision = useAppStore((s) => s.matchRevision)
  const storeBids = useAppStore((s) => s.bids)
  const bidsLoading = useAppStore((s) => s.bidsLoading)
  const bidsRefreshing = useAppStore((s) => s.bidsRefreshing)
  const bidsError = useAppStore((s) => s.bidsError)
  const bidsMeta = useAppStore((s) => s.bidsMeta)
  const dataSources = useAppStore((s) => s.dataSources)
  const refreshBids = useAppStore((s) => s.refreshBids)
  const loadBids = useAppStore((s) => s.loadBids)
  const [filters, setFilters] = useState<BidFilters>(bidsPageDefaultFilters)
  const [applied, setApplied] = useState<BidFilters>(bidsPageDefaultFilters)

  const presetParam = searchParams.get('preset')
  const activePreset = isBidListPreset(presetParam) ? presetParam : null

  useEffect(() => {
    const preset = searchParams.get('preset')
    if (!isBidListPreset(preset)) return
    const next = filtersFromBidPreset(preset)
    setFilters(next)
    setApplied(next)
  }, [searchParams])

  const clearPreset = () => {
    setSearchParams({})
    setFilters(bidsPageDefaultFilters)
    setApplied(bidsPageDefaultFilters)
  }

  const noticeCounts = useMemo(() => {
    const active = getEnrichedBids()
    const tender = active.filter((b) => resolveNoticeType(b) === '招标公告').length
    const change = active.filter((b) => resolveNoticeType(b) === '变更公告').length
    return { 招标公告: tender, 变更公告: change, all: active.length }
  }, [getEnrichedBids, matchRevision, storeBids])

  const activeNoticeTab: NoticeTab = applied.noticeType

  const setNoticeTab = (tab: NoticeTab) => {
    const next = { ...applied, noticeType: tab }
    setFilters(next)
    setApplied(next)
    if (activePreset) setSearchParams({})
  }

  const bids = useMemo(() => {
    const list = filterBids(applied)
    return [...list].sort((a, b) => b.publishDate.localeCompare(a.publishDate))
  }, [filterBids, applied, matchRevision])
  const enabledSourceCount = dataSources.filter((s) => s.enabled).length
  const hasActiveFilters =
    applied.matchLevel !== 'all' ||
    applied.keyword.trim() !== '' ||
    applied.regions.length > 0 ||
    applied.projectTypes.length > 0 ||
    applied.dateRange !== 'all' ||
    applied.bidOpenWithinDays != null ||
    applied.minBudget != null ||
    applied.maxBudget != null
  const emptyListHint = useMemo(() => {
    if (bidsLoading || storeBids.length === 0 || bids.length > 0) return null
    if (enabledSourceCount === 0) return null
    if (hasActiveFilters) {
      if (applied.matchLevel === 'mid') {
        return `已加载 ${storeBids.length} 条标讯，但没有匹配度在 60%–84% 的项目。多数公告仅解析出 1 项资质要求，匹配度通常为 0% 或 100%；「中匹配」多见于多项要求只满足一部分的情况。可切换「全部」「高匹配」或「低匹配」查看。`
      }
      return `已加载 ${storeBids.length} 条标讯，当前筛选条件下无结果。请尝试放宽匹配度、地市等条件，或点击「重置」。`
    }
    return `已加载 ${storeBids.length} 条标讯，但数据源设置导致列表为空。请前往「系统设置」检查数据源开关。`
  }, [
    bids.length,
    bidsLoading,
    enabledSourceCount,
    getEnrichedBids,
    hasActiveFilters,
    applied.matchLevel,
    storeBids.length,
  ])

  useEffect(() => {
    if (storeBids.length === 0 && !bidsLoading && !bidsRefreshing) void loadBids(false)
  }, [storeBids.length, bidsLoading, bidsRefreshing, loadBids])

  const handleExport = () => {
    const header = '信息类型,项目名称,类型,地市,预算(万),发布时间,开标时间,匹配度,招标人\n'
    const rows = bids
      .map(
        (b) =>
          `"${resolveNoticeType(b)}","${b.title}",${b.projectType},${b.region},${b.budget ?? ''},${b.publishDate},${resolveBidOpenDate(b) ?? ''},${b.matchScore ?? 0}%,"${b.publisher}"`,
      )
      .join('\n')
    const blob = new Blob(['\ufeff' + header + rows], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `标讯列表_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const statusText = bidsLoading
    ? '加载中…'
    : bidsRefreshing
      ? `后台刷新中… · 共 ${bids.length} 条标讯（平台总计 ${bidsMeta?.total ?? '—'} 条）`
      : [
          `共 ${bids.length} 条标讯（平台总计 ${bidsMeta?.total ?? '—'} 条）`,
          activeNoticeTab !== 'all'
            ? activeNoticeTab
            : `招标 ${noticeCounts.招标公告} · 变更 ${noticeCounts.变更公告}`,
          applied.matchLevel !== 'all'
            ? MATCH_LEVEL_FILTER_LABELS[applied.matchLevel]
            : null,
          applied.dateRange !== 'all'
            ? { today: '今日发布', week: '近7天', month: '近30天' }[applied.dateRange]
            : null,
          (bidsMeta?.enrichmentPending ?? 0) > 0
            ? `后台解析资质 ${bidsMeta!.enrichmentPending} 条`
            : null,
          '按发布时间排序',
        ]
          .filter(Boolean)
          .join(' · ')

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">标讯中心</h1>
        <p className="text-muted text-sm mt-0.5">
          福建省建筑行业招标/变更公告 · 数据来源：福建省公共资源交易电子公共服务平台 · 业务类型：工程建设
          {bidsMeta?.updatedAt && (
            <span> · 更新于 {new Date(bidsMeta.updatedAt).toLocaleString('zh-CN')}</span>
          )}
        </p>
      </div>

      {bidsError && (
        <div className="bg-red-50 border border-red-200 text-warning text-sm px-4 py-3 rounded-lg flex items-center justify-between">
          <span>{bidsError}（请确认后端 API 已启动：npm run dev）</span>
          <Button variant="secondary" onClick={() => loadBids(true)}>重试</Button>
        </div>
      )}

      {enabledSourceCount === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3 rounded-lg">
          所有数据源均已关闭，请前往「系统设置」启用至少一个数据源。
        </div>
      )}

      {emptyListHint && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3 rounded-lg">
          {emptyListHint}
        </div>
      )}

      {activePreset && (
        <div className="bg-primary-light border border-border rounded-lg px-4 py-2.5 flex items-center justify-between text-sm">
          <span>
            当前筛选：<span className="font-medium text-primary">{BID_PRESET_LABELS[activePreset]}</span>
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

      <div className="flex flex-wrap gap-2">
        {NOTICE_TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setNoticeTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              activeNoticeTab === key
                ? 'bg-primary text-white border-primary'
                : 'bg-surface text-muted border-border hover:border-primary/40'
            }`}
          >
            {label}
            <span className="ml-1.5 text-xs opacity-80">({noticeCounts[key]})</span>
          </button>
        ))}
      </div>

      <BidFiltersBar
        filters={filters}
        onChange={(next) => {
          setFilters(next)
          // 匹配度、发布时间变更后立即生效
          if (
            next.matchLevel !== filters.matchLevel ||
            next.dateRange !== filters.dateRange
          ) {
            setApplied(next)
            if (activePreset) setSearchParams({})
          }
        }}
        onSearch={() => {
          setApplied({ ...filters })
          if (activePreset) setSearchParams({})
        }}
        onReset={() => {
          setFilters(bidsPageDefaultFilters)
          setApplied(bidsPageDefaultFilters)
          if (activePreset) setSearchParams({})
        }}
      />

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{statusText}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => refreshBids()}
            disabled={bidsLoading || bidsRefreshing}
          >
            {bidsLoading || bidsRefreshing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            刷新标讯
          </Button>
          <Button variant="secondary" onClick={handleExport}>
            <Download className="w-4 h-4" />
            导出 CSV
          </Button>
        </div>
      </div>

      {bidsLoading && storeBids.length === 0 ? (
        <div className="bg-surface rounded-lg border border-border p-12 text-center text-muted text-sm">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-accent" />
          正在从福建省公共资源交易平台抓取标讯…
        </div>
      ) : (
        <BidTable bids={bids} showNoticeType={activeNoticeTab === 'all'} />
      )}
    </div>
  )
}
