import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell } from 'lucide-react'
import { StatCard } from '@/components/ui/StatCard'
import { MatchScore } from '@/components/MatchScore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { isPlaceholderCompanyName, useAppStore } from '@/store/useAppStore'
import { formatBudget } from '@/lib/matching'
import { daysUntilBidOpen } from '@/lib/bidDates'
import { FUJIAN_CITIES } from '@/types'

export function DashboardPage() {
  const navigate = useNavigate()
  const company = useAppStore((s) => s.company)
  const getEnrichedBids = useAppStore((s) => s.getEnrichedBids)
  const matchRevision = useAppStore((s) => s.matchRevision)
  const getUpcomingReminders = useAppStore((s) => s.getUpcomingReminders)
  const getFavorites = useAppStore((s) => s.getFavorites)
  const bidsMeta = useAppStore((s) => s.bidsMeta)
  const notificationSettings = useAppStore((s) => s.notificationSettings)

  const bids = useMemo(() => getEnrichedBids(), [getEnrichedBids, bidsMeta, matchRevision])
  const favorites = useMemo(() => getFavorites(), [getFavorites])
  const reminders = useMemo(() => getUpcomingReminders(), [getUpcomingReminders, bids, favorites])

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    const todayNew = bids.filter((b) => b.publishDate === today).length
    const highMatch = bids.filter((b) => (b.matchScore ?? 0) >= 85).length
    const urgent = bids.filter((b) => {
      const d = daysUntilBidOpen(b)
      return d != null && d >= 0 && d <= 7
    }).length
    return { todayNew, highMatch, urgent, favorites: favorites.length }
  }, [bids, favorites])

  const topMatches = useMemo(
    () =>
      bids
        .filter((b) => (b.matchScore ?? 0) >= 60)
        .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))
        .slice(0, 5),
    [bids],
  )

  const regionStats = useMemo(() => {
    const counts: Record<string, number> = {}
    FUJIAN_CITIES.forEach((c) => { counts[c] = 0 })
    bids.forEach((b) => { counts[b.region] = (counts[b.region] ?? 0) + 1 })
    return FUJIAN_CITIES.map((city) => ({ city, count: counts[city] ?? 0 }))
  }, [bids])

  const maxCount = Math.max(...regionStats.map((r) => r.count), 1)

  const today = new Date()
  const dateStr = `${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日`

  const displayName = isPlaceholderCompanyName(company.name)
    ? company.contact || '企业用户'
    : company.name

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">早上好，{displayName}</h1>
          <p className="text-muted text-sm mt-0.5">
            {dateStr}
            {bidsMeta?.updatedAt && (
              <span> · 标讯更新 {new Date(bidsMeta.updatedAt).toLocaleString('zh-CN')}</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/qualifications')}
          className="text-sm text-accent hover:underline"
        >
          完善资质 →
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="今日新增标讯"
          value={stats.todayNew}
          tone="info"
          onClick={() => navigate('/bids?preset=today')}
        />
        <StatCard
          label="高匹配项目"
          value={stats.highMatch}
          tone="success"
          onClick={() => navigate('/matching?preset=high-match')}
        />
        <StatCard
          label="7 日内截止"
          value={stats.urgent}
          tone="warning"
          onClick={() => navigate('/bids?preset=closing-7d')}
        />
        <StatCard label="已收藏" value={stats.favorites} onClick={() => navigate('/favorites')} />
      </div>

      {reminders.length > 0 && (
        <Card>
          <CardHeader className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-warning" />
            开标提醒（{notificationSettings.reminderDays} 天内截止的收藏项目）
          </CardHeader>
          <CardBody className="space-y-2">
            {reminders.map((bid) => (
              <button
                key={bid.id}
                type="button"
                onClick={() => navigate(`/bids/${bid.id}`)}
                className="w-full text-left text-sm flex justify-between hover:text-accent"
              >
                <span className="truncate flex-1">{bid.title}</span>
                <span className="text-warning shrink-0 ml-2">
                  {(() => {
                    const d = daysUntilBidOpen(bid)
                    return d != null && d >= 0 ? `剩 ${d} 天` : '—'
                  })()}
                </span>
              </button>
            ))}
          </CardBody>
        </Card>
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">高匹配推荐</h2>
          <button
            type="button"
            onClick={() => navigate('/matching')}
            className="text-sm text-accent flex items-center gap-1 hover:underline"
          >
            查看全部 <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="space-y-2">
          {topMatches.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">暂无匹配数据，请先完善资质或刷新标讯</p>
          ) : (
            topMatches.map((bid) => {
              const days = daysUntilBidOpen(bid)
              return (
                <button
                  key={bid.id}
                  type="button"
                  onClick={() => navigate(`/bids/${bid.id}`)}
                  className="w-full bg-surface rounded-lg border border-border p-4 flex items-center gap-4 hover:border-accent/40 transition-colors text-left"
                >
                  <MatchScore score={bid.matchScore ?? 0} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{bid.title}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {bid.projectType} · {bid.region}
                      {bid.district ? ` · ${bid.district}` : ''} · {formatBudget(bid.budget)}
                      {days != null ? ` · 开标剩 ${days} 天` : ''}
                    </p>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>福建省标讯分布（按地市）</CardHeader>
          <CardBody>
            <div className="flex items-end gap-2 h-32 pt-1">
              {regionStats.map(({ city, count }) => {
                const barHeight =
                  count > 0 ? Math.max(6, Math.round((count / maxCount) * 88)) : 0
                return (
                  <div
                    key={city}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-0 gap-1"
                  >
                    <span className="text-[10px] font-medium text-text tabular-nums leading-none">
                      {count}
                    </span>
                    <div
                      className="w-full max-w-10 bg-primary rounded-t opacity-85 transition-all"
                      style={{ height: barHeight }}
                      title={`${city}：${count} 条`}
                    />
                    <span className="text-[10px] text-muted truncate w-full text-center">
                      {city}
                    </span>
                  </div>
                )
              })}
            </div>
            <p className="text-xs text-muted/60 mt-3">来源：{bidsMeta?.source ?? '福建省公共资源交易平台'}</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader>匹配度分布</CardHeader>
          <CardBody>
            <div className="space-y-3">
              {[
                { label: '高匹配 ≥85%', count: bids.filter((b) => (b.matchScore ?? 0) >= 85).length, color: 'bg-match-high' },
                { label: '中匹配 60–84%', count: bids.filter((b) => { const s = b.matchScore ?? 0; return s >= 60 && s < 85 }).length, color: 'bg-match-mid' },
                { label: '低匹配 <60%', count: bids.filter((b) => (b.matchScore ?? 0) < 60).length, color: 'bg-match-low' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-3">
                  <span className="text-xs text-muted w-28 shrink-0">{item.label}</span>
                  <div className="flex-1 h-2 bg-border rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color} rounded-full`}
                      style={{ width: `${bids.length ? (item.count / bids.length) * 100 : 0}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium w-6 text-right">{item.count}</span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
