import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import type { BidNotice } from '@/types'
import { MatchScore, MatchBadge } from '@/components/MatchScore'
import { Badge } from '@/components/ui/Badge'
import { formatBudget } from '@/lib/matching'
import { daysUntilBidOpen, formatBidMonthDay, resolveBidOpenDate } from '@/lib/bidDates'
import { useAppStore } from '@/store/useAppStore'
import { resolveNoticeType } from '@/lib/bidNoticeType'
import { cn } from '@/lib/utils'

interface BidTableProps {
  bids: BidNotice[]
  showFavorite?: boolean
  showNoticeType?: boolean
}

export function BidTable({ bids, showFavorite = true, showNoticeType = false }: BidTableProps) {
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const favorites = useAppStore((s) =>
    s.currentPhone ? (s.favoritesByUser[s.currentPhone] ?? []) : [],
  )
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.bidId)), [favorites])

  if (bids.length === 0) {
    return (
      <div className="bg-surface rounded-lg border border-border p-12 text-center">
        <p className="text-muted text-sm">暂无符合条件的标讯</p>
        <p className="text-muted/60 text-xs mt-1">请尝试调整筛选条件</p>
      </div>
    )
  }

  return (
    <div className="bg-surface rounded-lg border border-border overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-muted w-16">匹配度</th>
            <th className="text-left px-4 py-3 font-medium text-muted">项目名称</th>
            {showNoticeType && (
              <th className="text-left px-4 py-3 font-medium text-muted w-20">信息类型</th>
            )}
            <th className="text-left px-4 py-3 font-medium text-muted w-16">类型</th>
            <th className="text-left px-4 py-3 font-medium text-muted w-16">地市</th>
            <th className="text-left px-4 py-3 font-medium text-muted w-24">预算</th>
            <th className="text-left px-4 py-3 font-medium text-muted w-20">发布时间</th>
            <th className="text-left px-4 py-3 font-medium text-muted w-24">开标时间</th>
            <th className="text-left px-4 py-3 font-medium text-muted w-20">状态</th>
            {showFavorite && <th className="w-12" />}
          </tr>
        </thead>
        <tbody>
          {bids.map((bid) => {
            const openDate = resolveBidOpenDate(bid)
            const days = daysUntilBidOpen(bid)
            const urgent = days != null && days <= 3 && days >= 0
            const favorited = favoriteIds.has(bid.id)
            return (
              <tr
                key={bid.id}
                className="border-b border-border last:border-0 hover:bg-primary-light/40 transition-colors"
              >
                <td className="px-4 py-3">
                  {bid.qualificationsEnriched ? (
                    <MatchScore score={bid.matchScore ?? 0} size="sm" />
                  ) : (
                    <span
                      className="text-[10px] text-muted whitespace-nowrap"
                      title="匹配度需从公告解析，请打开详情或等待后台补全"
                    >
                      待解析
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link
                    to={`/bids/${bid.id}`}
                    className="font-medium text-text hover:text-accent line-clamp-2"
                  >
                    {bid.title}
                  </Link>
                  <p className="text-xs text-muted mt-0.5">{bid.publisher}</p>
                </td>
                {showNoticeType && (
                  <td className="px-4 py-3">
                    <Badge tone={resolveNoticeType(bid) === '变更公告' ? 'warning' : 'neutral'}>
                      {resolveNoticeType(bid)}
                    </Badge>
                  </td>
                )}
                <td className="px-4 py-3 text-muted">{bid.projectType}</td>
                <td className="px-4 py-3 text-muted">{bid.region}</td>
                <td className="px-4 py-3">{formatBudget(bid.budget)}</td>
                <td className="px-4 py-3 text-muted whitespace-nowrap">
                  {formatBidMonthDay(bid.publishDate)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {openDate ? (
                    <>
                      <span className={cn(urgent && 'text-warning font-medium')}>
                        {formatBidMonthDay(openDate)}
                      </span>
                      {days != null && days >= 0 && (
                        <p className={cn('text-xs', urgent ? 'text-warning' : 'text-muted')}>
                          剩 {days} 天
                        </p>
                      )}
                    </>
                  ) : (
                    <Link
                      to={`/bids/${bid.id}`}
                      className="text-xs text-accent hover:underline"
                    >
                      见详情
                    </Link>
                  )}
                </td>
                <td className="px-4 py-3">
                  {bid.qualificationsEnriched ? (
                    <MatchBadge score={bid.matchScore ?? 0} />
                  ) : (
                    <Badge tone="neutral">待解析</Badge>
                  )}
                </td>
                {showFavorite && (
                  <td className="px-2 py-3">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(bid.id)}
                      className="p-1.5 rounded hover:bg-primary-light transition-colors"
                      title={favorited ? '取消收藏' : '收藏'}
                    >
                      <Star
                        className={cn(
                          'w-4 h-4',
                          favorited
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-muted',
                        )}
                      />
                    </button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
