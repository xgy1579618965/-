import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import type { BidNotice } from '../src/types/index.js'
import { mapTradeRowToBid } from './bidMapper.js'
import { enrichBidFromPlatform } from './bidDetail.js'
import { parseBidQualificationRequirements } from './bidQualificationParser.js'
import {
  fetchTradeListPage,
  isGcjsTradeRow,
  PORTAL_GG_TYPES,
  type FujianTradeRow,
} from './fujianPortal.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CACHE_FILE = path.join(__dirname, '.bid-cache.json')
const CACHE_TTL_MS = 60 * 60 * 1000 // 1 小时
const PAGE_SIZE = 20
/** 全量抓取后优先同步补全最近 N 条，其余在后台队列补全 */
const DETAIL_ENRICH_LIMIT = 200
const BACKGROUND_ENRICH_BATCH = 8

interface BidCache {
  updatedAt: string
  total: number
  totalsByNoticeType?: { 招标公告: number; 变更公告: number }
  bids: BidNotice[]
}

let memoryCache: BidCache | null = null
let refreshPromise: Promise<BidCache> | null = null
let backgroundEnrichPromise: Promise<void> | null = null

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 修正旧缓存：开标时间误用发布时间 */
function sanitizeCachedBid(bid: BidNotice): BidNotice {
  const deadline = bid.bidDeadline?.slice(0, 10)
  const published = bid.publishDate?.slice(0, 10)
  let next = bid
  if (
    deadline &&
    published &&
    deadline === published &&
    !bid.bidOpenTime &&
    !bid.bidDocReferEndTime
  ) {
    next = { ...next, bidDeadline: '' }
  }
  if (!next.qualificationsEnriched && next.qualificationRequirements.length > 0) {
    next = { ...next, qualificationRequirements: [] }
  }
  if (!next.noticeType) {
    next = {
      ...next,
      noticeType: /变更公告/.test(next.title) ? '变更公告' : '招标公告',
    }
  }
  if (next.content && next.content.length > 200) {
    const { requirements, lines } = parseBidQualificationRequirements(
      next.content,
      next.qualificationText ?? '',
    )
    if (requirements.length > 0) {
      next = {
        ...next,
        qualificationRequirements: requirements,
        qualificationLines: lines.length > 0 ? lines : next.qualificationLines,
        qualificationsEnriched: true,
      }
    }
  }
  return next
}

async function enrichBidsFromDetailBatch(
  bids: BidNotice[],
  concurrency = 3,
): Promise<BidNotice[]> {
  const out = [...bids]
  for (let i = 0; i < out.length; i += concurrency) {
    const slice = out.slice(i, i + concurrency)
    const enriched = await Promise.all(slice.map((b) => enrichBidFromPlatform(b)))
    for (let j = 0; j < enriched.length; j++) out[i + j] = enriched[j]
    if (i + concurrency < out.length) await sleep(200)
  }
  return out
}

function loadCacheFromDisk(): BidCache | null {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null
    const raw = fs.readFileSync(CACHE_FILE, 'utf-8')
    const cache = JSON.parse(raw) as BidCache
    return {
      ...cache,
      bids: cache.bids.map(sanitizeCachedBid),
    }
  } catch {
    return null
  }
}

function saveCacheToDisk(cache: BidCache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf-8')
}

function isCacheFresh(cache: BidCache | null): boolean {
  if (!cache) return false
  return Date.now() - new Date(cache.updatedAt).getTime() < CACHE_TTL_MS
}

const GG_TYPES_TO_FETCH = [
  { ggType: PORTAL_GG_TYPES.TENDER, label: '招标公告' },
  { ggType: PORTAL_GG_TYPES.CHANGE, label: '变更公告' },
] as const

async function fetchAllPagesForGgType(
  ggType: string,
  label: string,
  maxPages?: number,
): Promise<{ rows: FujianTradeRow[]; total: number }> {
  const rows: FujianTradeRow[] = []
  let total = 0
  let pageTotal = 1

  for (let pageNo = 1; pageNo <= pageTotal; pageNo++) {
    if (maxPages != null && pageNo > maxPages) break

    const result = await fetchTradeListPage(pageNo, PAGE_SIZE, total, ggType)
    total = result.Total
    pageTotal = result.PageTotal
    rows.push(...result.Table.filter(isGcjsTradeRow))

    if (pageNo % 10 === 0 || pageNo === pageTotal) {
      console.log(`[标讯抓取] ${label} ${pageNo}/${pageTotal} 页，已收录 ${rows.length} 条`)
    }

    if (pageNo >= pageTotal) break
    await sleep(200)
  }

  return { rows, total }
}

export async function refreshBids(options?: { maxPages?: number }): Promise<BidCache> {
  const allRows: FujianTradeRow[] = []
  const totalsByNoticeType = { 招标公告: 0, 变更公告: 0 }

  for (const { ggType, label } of GG_TYPES_TO_FETCH) {
    const { rows, total } = await fetchAllPagesForGgType(ggType, label, options?.maxPages)
    allRows.push(...rows)
    totalsByNoticeType[label] = total
  }

  const seenIds = new Set<number>()
  const uniqueRows = allRows.filter((row) => {
    if (seenIds.has(row.M_ID)) return false
    seenIds.add(row.M_ID)
    return true
  })

  const mapped = uniqueRows.map(mapTradeRowToBid)
  const recentIds = new Set(
    [...mapped]
      .sort((a, b) => b.publishDate.localeCompare(a.publishDate))
      .slice(0, DETAIL_ENRICH_LIMIT)
      .map((b) => b.id),
  )
  const toEnrich = mapped.filter((b) => recentIds.has(b.id))
  console.log(`[标讯抓取] 正在从详情补全最近 ${toEnrich.length} 条（开标时间+资质要求）…`)
  const enrichedMap = new Map(
    (await enrichBidsFromDetailBatch(toEnrich)).map((b) => [b.id, b]),
  )
  const bids = mapped.map((b) => enrichedMap.get(b.id) ?? b)

  const platformTotal = totalsByNoticeType.招标公告 + totalsByNoticeType.变更公告
  const cache: BidCache = {
    updatedAt: new Date().toISOString(),
    total: platformTotal,
    totalsByNoticeType,
    bids,
  }

  memoryCache = cache
  saveCacheToDisk(cache)
  console.log(
    `[标讯抓取] 已更新 ${bids.length} 条（招标公告 ${totalsByNoticeType.招标公告} + 变更公告 ${totalsByNoticeType.变更公告}）`,
  )
  scheduleBackgroundQualificationEnrichment()
  return cache
}

function countPendingQualificationEnrichment(cache: BidCache | null): number {
  return cache?.bids.filter((b) => !b.qualificationsEnriched).length ?? 0
}

/** 后台逐批从公告详情解析资质要求（供匹配度计算） */
export async function enrichPendingBidsInBackground(): Promise<number> {
  memoryCache = memoryCache ?? loadCacheFromDisk()
  if (!memoryCache) return 0

  let enrichedTotal = 0
  while (true) {
    const pending = memoryCache.bids.filter((b) => !b.qualificationsEnriched)
    if (pending.length === 0) break

    const batch = pending.slice(0, BACKGROUND_ENRICH_BATCH)
    const enriched = await enrichBidsFromDetailBatch(batch, 2)
    for (const bid of enriched) {
      mergeBidInCache(bid)
      if (bid.qualificationsEnriched) enrichedTotal++
    }

    const remaining = countPendingQualificationEnrichment(memoryCache)
    console.log(
      `[标讯抓取] 后台资质补全 +${enriched.filter((b) => b.qualificationsEnriched).length} 条，剩余 ${remaining} 条`,
    )
    if (remaining === 0) break
    await sleep(400)
  }
  return enrichedTotal
}

export function scheduleBackgroundQualificationEnrichment() {
  if (backgroundEnrichPromise) return
  const pending = countPendingQualificationEnrichment(memoryCache ?? loadCacheFromDisk())
  if (pending === 0) return

  backgroundEnrichPromise = enrichPendingBidsInBackground()
    .then((n) => {
      if (n > 0) console.log(`[标讯抓取] 后台资质补全完成，共 ${n} 条`)
    })
    .catch((err) => console.error('[标讯抓取] 后台资质补全失败:', err))
    .finally(() => {
      backgroundEnrichPromise = null
    })
}

export async function getBids(options?: { force?: boolean; maxPages?: number }): Promise<BidCache> {
  memoryCache = memoryCache ?? loadCacheFromDisk()

  if (!options?.force && isCacheFresh(memoryCache)) return memoryCache!

  // 有过期缓存时先返回，避免前端长时间卡在「抓取中」
  const stale = memoryCache?.bids.length ? memoryCache : null

  if (!refreshPromise) {
    refreshPromise = refreshBids(
      options?.maxPages != null ? { maxPages: options.maxPages } : undefined,
    )
      .catch((err) => {
        if (stale) {
          console.warn('[标讯抓取] 刷新失败，使用过期缓存:', err)
          return stale
        }
        throw err
      })
      .finally(() => {
        refreshPromise = null
      })
  }

  if (!options?.force && stale) return stale

  return refreshPromise
}

export function getBidByIdFromCache(id: string): BidNotice | undefined {
  const cache = memoryCache ?? loadCacheFromDisk()
  return cache?.bids.find((b) => b.id === id)
}

export function mergeBidInCache(bid: BidNotice) {
  memoryCache = memoryCache ?? loadCacheFromDisk()
  if (!memoryCache) return
  const index = memoryCache.bids.findIndex((b) => b.id === bid.id)
  if (index < 0) return
  memoryCache.bids[index] = bid
  saveCacheToDisk(memoryCache)
}

export function getCacheMeta() {
  const cache = memoryCache ?? loadCacheFromDisk()
  const bids = cache?.bids ?? []
  const totalsByNoticeType = cache?.totalsByNoticeType ?? {
    招标公告: bids.filter((b) => (b.noticeType ?? '招标公告') === '招标公告').length,
    变更公告: bids.filter((b) => b.noticeType === '变更公告').length,
  }
  return {
    count: bids.length,
    total: cache?.total ?? 0,
    totalsByNoticeType,
    updatedAt: cache?.updatedAt ?? null,
    source: '福建省公共资源交易电子公共服务平台',
    enrichmentPending: countPendingQualificationEnrichment(cache),
  }
}

/** 服务启动时预热缓存 */
export async function initBidService() {
  try {
    memoryCache = loadCacheFromDisk()
    if (isCacheFresh(memoryCache)) {
      console.log(`[标讯抓取] 使用缓存 ${memoryCache!.bids.length} 条，更新于 ${memoryCache!.updatedAt}`)
      scheduleBackgroundQualificationEnrichment()
      return
    }
    await getBids()
  } catch (err) {
    console.error('[标讯抓取] 启动预热失败，将在首次请求时重试:', err)
  }
}

// 每小时自动刷新
setInterval(() => {
  refreshBids().catch((err) => console.error('[标讯抓取] 定时刷新失败:', err))
}, CACHE_TTL_MS)
