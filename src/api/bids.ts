import type { BidNotice } from '@/types'

interface BidListResponse {
  success: true
  data: BidNotice[]
  meta: {
    count: number
    total: number
    totalsByNoticeType?: { 招标公告: number; 变更公告: number }
    updatedAt: string | null
    source: string
    enrichmentPending?: number
  }
}

interface BidDetailResponse {
  success: true
  data: BidNotice
  meta: BidListResponse['meta']
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) })
  const json = await res.json()
  if (!res.ok || json.success === false) {
    throw new Error(json.message ?? `请求失败 (${res.status})`)
  }
  return json as T
}

export async function fetchBids(refresh = false): Promise<BidListResponse> {
  const query = refresh ? '?refresh=1' : ''
  return request<BidListResponse>(`/api/bids${query}`)
}

export async function fetchBidById(id: string): Promise<BidNotice> {
  const res = await request<BidDetailResponse>(`/api/bids/${encodeURIComponent(id)}`)
  return res.data
}

export async function refreshBidsFromPlatform(): Promise<BidListResponse['meta']> {
  const res = await request<{ success: true; meta: BidListResponse['meta'] }>(
    '/api/bids/refresh',
    { method: 'POST' },
  )
  return res.meta
}

export type { BidListResponse }
