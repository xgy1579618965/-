import { useEffect, useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Star, Bell, ExternalLink, Loader2, CheckCircle2, PenTool } from 'lucide-react'
import { MatchScore } from '@/components/MatchScore'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { fetchBidById } from '@/api/bids'
import { useAppStore } from '@/store/useAppStore'
import { useBidDocStore } from '@/store/useBidDocStore'
import { enrichAllBids, formatBudget } from '@/lib/matching'
import { daysUntilBidOpen, resolveBidOpenDate } from '@/lib/bidDates'
import { cn } from '@/lib/utils'
import type { BidNotice } from '@/types'

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null
  return (
    <div className="flex gap-2 sm:col-span-2">
      <dt className="text-muted w-28 shrink-0">{label}</dt>
      <dd className="flex-1">{value}</dd>
    </div>
  )
}

export function BidDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qualifications = useAppStore((s) => s.qualifications)
  const company = useAppStore((s) => s.company)
  const currentPhone = useAppStore((s) => s.currentPhone)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const setBidReminder = useAppStore((s) => s.setBidReminder)
  const fav = useAppStore((s) => {
    if (!id) return false
    const phone = s.currentPhone
    if (!phone) return false
    return (s.favoritesByUser[phone] ?? []).some((f) => f.bidId === id)
  })
  const getBidById = useAppStore((s) => s.getBidById)
  const createBidProject = useBidDocStore((s) => s.createProject)
  const getBidProjects = useBidDocStore((s) => s.getProjects)
  const patchBid = useAppStore((s) => s.patchBid)
  const notificationSettings = useAppStore((s) => s.notificationSettings)

  const [bidRaw, setBidRaw] = useState<BidNotice | null>(() =>
    id ? getBidById(id) ?? null : null,
  )
  const [loading, setLoading] = useState(() => !(id && getBidById(id)))
  const [error, setError] = useState<string | null>(null)
  const [reminderSaved, setReminderSaved] = useState(false)

  useEffect(() => {
    if (!id) return
    const cached = getBidById(id)
    if (cached) {
      setBidRaw(cached)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)
    fetchBidById(id)
      .then((data) => {
        setBidRaw(data)
        patchBid(data)
      })
      .catch((err) => setError(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [id, patchBid])

  const bid = useMemo(() => {
    if (!bidRaw) return undefined
    return enrichAllBids([bidRaw], qualifications)[0]
  }, [bidRaw, qualifications])

  const existingDocProject = useMemo(() => {
    if (!bidRaw || !currentPhone) return undefined
    return getBidProjects(currentPhone).find((p) => p.bidId === bidRaw.id)
  }, [getBidProjects, currentPhone, bidRaw?.id])

  if (loading) {
    return (
      <div className="text-center py-20 text-muted text-sm">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-accent" />
        正在加载招标公告详情…
      </div>
    )
  }

  if (error || !bid) {
    return (
      <div className="text-center py-20">
        <p className="text-muted">{error ?? '标讯不存在'}</p>
        <Link to="/bids" className="text-accent text-sm mt-2 inline-block hover:underline">
          返回标讯列表
        </Link>
      </div>
    )
  }

  const openDate = resolveBidOpenDate(bid)
  const days = daysUntilBidOpen(bid)

  const handleMakeBidDoc = () => {
    if (!currentPhone) return
    if (existingDocProject) {
      navigate(`/bid-maker/${existingDocProject.id}`)
      return
    }
    const projectId = createBidProject(currentPhone, {
      bid,
      company,
      qualifications,
      autofill: true,
    })
    navigate(`/bid-maker/${projectId}`)
  }

  const handleReminder = () => {
    setBidReminder(bid.id, notificationSettings.reminderDays)
    if (!fav) toggleFavorite(bid.id)
    setReminderSaved(true)
    setTimeout(() => setReminderSaved(false), 3000)
  }

  const basicInfo: Array<[string, string | undefined | null]> = [
    ['业务类型', bid.businessType ?? '工程建设'],
    ['项目类型', bid.projectType],
    ['招标人', bid.publisher],
    ['代理机构', bid.agency],
    ['招标编号', bid.projectCode],
    ['标段编号', bid.bidSectionCode],
    ['预算/控制价', formatBudget(bid.budget)],
    ['建设地点', `${bid.region}${bid.district ?? ''}`],
    ['招标方式', bid.tenderMode],
    ['组织形式', bid.tenderOrganizeForm],
    ['发布时间', bid.publishDate],
    ['招标文件获取截止', bid.docGetEndTime],
    ['投标截止时间', bid.bidDocReferEndTime],
    ['开标时间', bid.bidOpenTime ?? openDate ?? '—'],
    ['保证金截止', bid.marginEndTime],
    ['质疑截止', bid.questionEndTime],
    ['数据来源', bid.source],
  ]

  return (
    <div className="space-y-5">
      <Link
        to="/bids"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent"
      >
        <ArrowLeft className="w-4 h-4" />
        返回标讯列表
      </Link>

      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h1 className="text-xl font-semibold leading-snug">{bid.title}</h1>
          <div className="flex flex-wrap gap-2 mt-2">
            <Badge tone="info">{bid.projectType}</Badge>
            <Badge tone="neutral">
              {bid.region}
              {bid.district ? ` · ${bid.district}` : ''}
            </Badge>
            {bid.businessType && <Badge tone="neutral">{bid.businessType}</Badge>}
            {days != null && days >= 0 && days <= 3 && (
              <Badge tone="danger">开标剩 {days} 天</Badge>
            )}
          </div>
        </div>
        <MatchScore score={bid.matchScore ?? 0} size="lg" showLabel />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader>招标公告要点</CardHeader>
            <CardBody>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {basicInfo.map(([k, v]) => (
                  <InfoRow key={k} label={k} value={v} />
                ))}
              </dl>
              {bid.sourceUrl && (
                <a
                  href={bid.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-accent mt-4 hover:underline"
                >
                  查看福建省公共资源交易平台原文 <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>资质要求</CardHeader>
            <CardBody>
              {bid.qualificationRequirements.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {bid.qualificationRequirements.map((req, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-muted">·</span>
                      <span>
                        {req.name}
                        {req.level && req.level !== '—' ? ` ${req.level}及以上` : ''}
                        {!req.required && '（加分项）'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">暂无资质要求信息，请以公告正文及招标文件为准。</p>
              )}
              {bid.performanceRequirement && (
                <p className="text-sm mt-3 text-muted">业绩要求：{bid.performanceRequirement}</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>公告正文</CardHeader>
            <CardBody>
              {bid.contentHtml ? (
                <div
                  className="prose prose-sm max-w-none text-sm leading-relaxed [&_table]:w-full [&_td]:border [&_td]:border-border [&_td]:p-2"
                  dangerouslySetInnerHTML={{ __html: bid.contentHtml }}
                />
              ) : (
                <pre className="text-sm text-muted whitespace-pre-wrap font-sans leading-relaxed">
                  {bid.content}
                </pre>
              )}
            </CardBody>
          </Card>
        </div>

        <div>
          <Card className="sticky top-6">
            <CardHeader>资质匹配分析</CardHeader>
            <CardBody className="space-y-4">
              <div className="flex flex-col items-center py-2">
                <MatchScore score={bid.matchScore ?? 0} size="lg" />
                <p className="text-sm font-medium mt-2">综合匹配度 {bid.matchScore ?? 0}%</p>
              </div>

              <div className="h-2 bg-border rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    (bid.matchScore ?? 0) >= 85
                      ? 'bg-match-high'
                      : (bid.matchScore ?? 0) >= 60
                        ? 'bg-match-mid'
                        : 'bg-match-low',
                  )}
                  style={{ width: `${bid.matchScore ?? 0}%` }}
                />
              </div>

              <div className="space-y-4 pt-2">
                {bid.matchDetails?.length ? (
                  bid.matchDetails.map((detail, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex items-start gap-2">
                        <span
                          className={cn(
                            'text-sm font-bold mt-0.5',
                            detail.satisfied ? 'text-match-high' : 'text-warning',
                          )}
                        >
                          {detail.satisfied ? '✓' : '✗'}
                        </span>
                        <div>
                          <p className="text-sm font-medium">
                            {detail.requirement.name}
                            {detail.requirement.level &&
                              detail.requirement.level !== '—' &&
                              ` ${detail.requirement.level}`}
                          </p>
                          <p className="text-xs text-muted">
                            要求：{detail.requirement.level ?? '有效'} · 企业：
                            {detail.companyValue ?? '无'}
                          </p>
                          {detail.note && (
                            <p className="text-xs text-warning mt-0.5">{detail.note}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted">暂无资质对照项，请先在资质中心录入企业资质。</p>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                {reminderSaved && (
                  <p className="text-xs text-match-high flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已设置开标提醒（截止前 {notificationSettings.reminderDays} 天）
                  </p>
                )}
                <Button variant="primary" className="w-full" onClick={handleMakeBidDoc}>
                  <PenTool className="w-4 h-4" />
                  {existingDocProject ? '继续制作标书' : '制作标书'}
                </Button>
                <Button
                  variant={fav ? 'secondary' : 'primary'}
                  className="w-full"
                  onClick={() => toggleFavorite(bid.id)}
                >
                  <Star className={cn('w-4 h-4', fav && 'fill-amber-400 text-amber-400')} />
                  {fav ? '已收藏' : '加入收藏'}
                </Button>
                <Button variant="secondary" className="w-full" onClick={handleReminder}>
                  <Bell className="w-4 h-4" />
                  设置开标提醒（{notificationSettings.reminderDays} 天前）
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
