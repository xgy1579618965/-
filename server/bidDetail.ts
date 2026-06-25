import type { BidNotice, QualificationRequirement } from '../src/types/index.js'
import { filterBidQualificationRequirements } from '../src/types/index.js'
import {
  parseBidQualificationRequirements,
} from './bidQualificationParser.js'
import {
  buildDetailReferer,
  fetchTradeContent,
  fetchTradeDetail,
  findAnnouncementNode,
  type TradeDetailBaseInfo,
} from './fujianPortal.js'

const TENDER_MODE: Record<string, string> = {
  '1': '公开招标',
  '2': '邀请招标',
  '9': '其他',
}

const TENDER_ORGANIZE: Record<string, string> = {
  '1': '自行招标',
  '2': '委托招标',
  '9': '其他',
}

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function parseBudgetYuan(base: TradeDetailBaseInfo): number | undefined {
  const price = base.CONTRACT_RECKON_PRICE
  if (price == null || price <= 0) return undefined
  return price
}

function parseQualificationsFromDetail(
  base: TradeDetailBaseInfo,
  contentText: string,
): { requirements: QualificationRequirement[]; lines: string[] } {
  const structured = [
    base.QUALIFICATION_CERTIFICATE_NAME,
    base.QUALIFICATION_NAME,
    base.QUALIFICATION_LEVEL,
    base.QUALIFICATION_DETAIL,
    base.QUALIFICATION_OTHER,
  ]
    .filter(Boolean)
    .join(' ')

  return parseBidQualificationRequirements(contentText, structured)
}

export async function enrichBidFromPlatform(bid: BidNotice): Promise<BidNotice> {
  const meta = bid.platformMeta
  if (!meta?.mId) return bid

  const referer = buildDetailReferer(meta.mId, meta.kind, bid.title)
  const detail = await fetchTradeDetail(meta.mId, meta.kind, bid.title)
  const base = detail.BaseInfo ?? {}

  let contentHtml = ''
  const node = findAnnouncementNode(detail, meta.mId)
  if (node) {
    const contentRes = await fetchTradeContent(node.mId, node.type, referer)
    contentHtml = contentRes.Contents ?? ''
  }

  const contentText = contentHtml ? htmlToText(contentHtml) : bid.content
  const budgetYuan = parseBudgetYuan(base)
  const { requirements: qualificationRequirements, lines: qualificationLines } =
    parseQualificationsFromDetail(base, contentText)

  const qualTextFromBase = [
    base.QUALIFICATION_CERTIFICATE_NAME,
    base.QUALIFICATION_NAME,
    base.QUALIFICATION_LEVEL,
    base.QUALIFICATION_DETAIL,
    base.QUALIFICATION_OTHER,
  ]
    .filter(Boolean)
    .join('；')

  return {
    ...bid,
    title: base.NOTICE_NAME || base.TENDER_PROJECT_NAME || bid.title,
    projectType: base.TENDER_PROJECT_TYPE_NAME || bid.projectType,
    publisher: base.TENDERER_NAME || bid.publisher,
    agency: base.TENDER_AGENCY_NAME || undefined,
    publishDate: (base.M_TM || bid.publishDate).slice(0, 10),
    bidDeadline: (base.BID_OPEN_TIME || base.BID_DOC_REFER_END_TIME || bid.bidDeadline).slice(0, 16),
    budget: budgetYuan != null ? Math.round((budgetYuan / 10000) * 100) / 100 : bid.budget,
    region: bid.region,
    district: base.AREANAME || bid.district,
    source: base.PLATFORM_CODE_NAME || bid.source,
    sourceUrl: referer,
    content: contentText || bid.content,
    contentHtml: contentHtml || undefined,
    qualificationRequirements: filterBidQualificationRequirements(qualificationRequirements),
    qualificationLines: qualificationLines.length > 0 ? qualificationLines : undefined,
    qualificationsEnriched: true,
    projectCode: base.TENDER_PROJECT_CODE,
    bidSectionCode: base.BID_SECTION_CODES,
    businessType: base.TENDER_PROJECT_TYPE_CATEGORY || '工程建设',
    bidOpenTime: base.BID_OPEN_TIME || undefined,
    docGetEndTime: base.DOC_GET_END_TIME || undefined,
    bidDocReferEndTime: base.BID_DOC_REFER_END_TIME || undefined,
    marginEndTime: base.M_BZJ_TM || undefined,
    questionEndTime: base.M_ZY_TM || undefined,
    docPrice: base.DOC_PRICE ?? undefined,
    tenderMode: base.TENDER_MODE ? TENDER_MODE[base.TENDER_MODE] ?? base.TENDER_MODE : undefined,
    tenderOrganizeForm: base.TENDER_ORGANIZE_FORM
      ? TENDER_ORGANIZE[base.TENDER_ORGANIZE_FORM] ?? base.TENDER_ORGANIZE_FORM
      : undefined,
    qualificationText:
      qualTextFromBase ||
      (qualificationLines.length > 0 ? qualificationLines.join('\n') : undefined),
  }
}

export { htmlToText, parseQualificationsFromDetail }

/** 仅拉详情概要，补全开标/投标截止时间（比完整 enrich 轻量） */
export async function enrichBidDeadlineFromDetail(bid: BidNotice): Promise<BidNotice> {
  const meta = bid.platformMeta
  if (!meta?.mId) return bid

  try {
    const detail = await fetchTradeDetail(meta.mId, meta.kind, bid.title)
    const base = detail.BaseInfo ?? {}
    const openRaw = base.BID_OPEN_TIME || base.BID_DOC_REFER_END_TIME
    if (!openRaw) return bid

    const budgetYuan = base.CONTRACT_RECKON_PRICE
    return {
      ...bid,
      publisher: base.TENDERER_NAME || bid.publisher,
      bidDeadline: openRaw.slice(0, 16),
      bidOpenTime: base.BID_OPEN_TIME || undefined,
      bidDocReferEndTime: base.BID_DOC_REFER_END_TIME || undefined,
      budget:
        budgetYuan != null && budgetYuan > 0
          ? Math.round((budgetYuan / 10000) * 100) / 100
          : bid.budget,
    }
  } catch {
    return bid
  }
}
