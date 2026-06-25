import type { BidNotice } from '@/types'
import { daysUntil } from '@/lib/matching'

/** 列表阶段曾误用发布时间填充 bidDeadline，需排除 */
export function isLegacyPublishAsDeadline(bid: BidNotice): boolean {
  if (bid.bidOpenTime || bid.bidDocReferEndTime) return false
  const deadline = bid.bidDeadline?.slice(0, 10)
  const published = bid.publishDate?.slice(0, 10)
  return Boolean(deadline && published && deadline === published)
}

/** 真实开标/投标截止时间（列表未拉详情时可能为空） */
export function resolveBidOpenDate(bid: BidNotice): string | null {
  if (isLegacyPublishAsDeadline(bid)) return null
  const raw = bid.bidOpenTime || bid.bidDocReferEndTime || bid.bidDeadline
  if (!raw?.trim()) return null
  return raw.slice(0, 10)
}

/** 投标文件递交截止时间（仅使用平台 BID_DOC_REFER_END_TIME 字段） */
export function resolveBidSubmissionDeadline(bid: BidNotice): Date | null {
  const raw = bid.bidDocReferEndTime?.trim()
  if (!raw) return null
  return parseBidDateTime(raw)
}

function parseBidDateTime(raw: string): Date | null {
  const s = raw.trim().replace('T', ' ')
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s(\d{2}):(\d{2})(?::(\d{2}))?)?/)
  if (!match) return null
  const [, y, mo, d, h, mi, se] = match
  if (h != null) {
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se ?? 0))
  }
  return new Date(Number(y), Number(mo) - 1, Number(d), 23, 59, 59)
}

/** 递交截止已过的标讯不在列表展示；未解析到截止时间的仍展示 */
export function isBidSubmissionExpired(bid: BidNotice, now = new Date()): boolean {
  const deadline = resolveBidSubmissionDeadline(bid)
  if (!deadline) return false
  return deadline.getTime() < now.getTime()
}

export function formatBidMonthDay(dateStr: string): string {
  if (!dateStr) return '—'
  return dateStr.length >= 10 ? dateStr.slice(5, 10) : dateStr
}

export function daysUntilBidOpen(bid: BidNotice): number | null {
  const open = resolveBidOpenDate(bid)
  if (!open) return null
  return daysUntil(open)
}
