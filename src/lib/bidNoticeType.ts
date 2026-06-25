import type { BidNotice, NoticeType } from '@/types'

export function resolveNoticeType(bid: Pick<BidNotice, 'noticeType' | 'title'>): NoticeType {
  if (bid.noticeType) return bid.noticeType
  if (/变更公告/.test(bid.title)) return '变更公告'
  return '招标公告'
}

export const NOTICE_TYPE_LABELS: Record<NoticeType, string> = {
  招标公告: '招标公告',
  变更公告: '变更公告',
}
