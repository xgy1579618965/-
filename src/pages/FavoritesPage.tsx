import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { MatchScore, MatchBadge } from '@/components/MatchScore'
import { useAppStore } from '@/store/useAppStore'
import { formatBudget } from '@/lib/matching'
import { daysUntilBidOpen } from '@/lib/bidDates'
import { cn } from '@/lib/utils'
import { defaultFilters } from '@/components/BidFiltersBar'
import type { BidStatus } from '@/types'

const statusOptions: { value: BidStatus; label: string }[] = [
  { value: 'pending', label: '待投标' },
  { value: 'submitted', label: '已投标' },
  { value: 'skipped', label: '已放弃' },
]

export function FavoritesPage() {
  const filterBids = useAppStore((s) => s.filterBids)
  const matchRevision = useAppStore((s) => s.matchRevision)
  const currentPhone = useAppStore((s) => s.currentPhone)
  const favoritesByUser = useAppStore((s) => s.favoritesByUser)
  const setFavoriteStatus = useAppStore((s) => s.setFavoriteStatus)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)

  const favorites = currentPhone ? (favoritesByUser[currentPhone] ?? []) : []

  const favBids = useMemo(
    () =>
      filterBids(defaultFilters, { favoritesOnly: true }),
    [filterBids, favorites, matchRevision],
  )

  const missingBidIds = useMemo(() => {
    const loadedIds = new Set(favBids.map((b) => b.id))
    return favorites.filter((f) => !loadedIds.has(f.bidId))
  }, [favorites, favBids])

  if (favorites.length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-semibold">我的收藏</h1>
        <div className="bg-surface rounded-lg border border-border p-16 text-center">
          <Star className="w-10 h-10 text-muted/30 mx-auto mb-3" />
          <p className="text-muted text-sm">还没有收藏的项目</p>
          <Link to="/bids" className="text-accent text-sm mt-2 inline-block hover:underline">
            去标讯中心看看 →
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">我的收藏</h1>
        <p className="text-muted text-sm mt-0.5">
          共 {favorites.length} 个收藏项目
          {favBids.length < favorites.length &&
            `（${favBids.length} 个可展示，${missingBidIds.length} 个暂不在当前标讯列表）`}
        </p>
      </div>

      <div className="space-y-3">
        {favBids.map((bid) => {
          const fav = favorites.find((f) => f.bidId === bid.id)
          const days = daysUntilBidOpen(bid)
          const urgent = days != null && days >= 0 && days <= 3

          return (
            <div
              key={bid.id}
              className="bg-surface rounded-lg border border-border p-4 flex items-center gap-4"
            >
              <MatchScore score={bid.matchScore ?? 0} size="sm" />
              <div className="flex-1 min-w-0">
                <Link
                  to={`/bids/${bid.id}`}
                  className="font-medium hover:text-accent line-clamp-1"
                >
                  {bid.title}
                </Link>
                <p className="text-xs text-muted mt-0.5">
                  {bid.projectType} · {bid.region} · {formatBudget(bid.budget)} · 收藏于{' '}
                  {fav?.addedAt}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className={cn('text-xs', urgent ? 'text-warning font-medium' : 'text-muted')}>
                  {days != null && days >= 0 ? `开标剩 ${days} 天` : days != null ? '已截止' : '开标见详情'}
                </span>
                <MatchBadge score={bid.matchScore ?? 0} />
                <select
                  value={fav?.status ?? 'pending'}
                  onChange={(e) =>
                    setFavoriteStatus(bid.id, e.target.value as BidStatus)
                  }
                  className="h-8 text-xs border border-border rounded-md px-2 bg-surface"
                >
                  {statusOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => toggleFavorite(bid.id)}
                  className="p-1.5 rounded hover:bg-red-50"
                  title="取消收藏"
                >
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                </button>
              </div>
            </div>
          )
        })}
        {missingBidIds.map((fav) => (
          <div
            key={fav.bidId}
            className="bg-surface rounded-lg border border-dashed border-border p-4 flex items-center justify-between gap-4"
          >
            <div className="flex-1 min-w-0">
              <p className="font-medium text-muted line-clamp-1">项目已下架或不在当前数据源</p>
              <p className="text-xs text-muted mt-0.5">收藏于 {fav.addedAt}</p>
            </div>
            <button
              type="button"
              onClick={() => toggleFavorite(fav.bidId)}
              className="p-1.5 rounded hover:bg-red-50 shrink-0"
              title="取消收藏"
            >
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
