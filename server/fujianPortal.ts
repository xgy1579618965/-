import crypto from 'crypto'
import CryptoJS from 'crypto-js'

const PORTAL_SIGN_SALT = 'B3978D054A72A7002063637CCDF6B2E5'
const AES_KEY = 'EB444973714E4A40876CE66BE45D5930'
const AES_IV = 'B5A8904209931867'
const BASE_URL = 'https://ggzyfw.fujian.gov.cn/FwPortalApi'

function keyCompare(a: string, b: string): number {
  return a.toUpperCase() > b.toUpperCase() ? 1 : a.toUpperCase() === b.toUpperCase() ? 0 : -1
}

function buildSignPayload(params: Record<string, unknown>): string {
  const keys = Object.keys(params).sort(keyCompare)
  let result = ''
  for (const key of keys) {
    const value = params[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'object') {
      result += key + JSON.stringify(value)
    } else {
      result += key + String(value)
    }
  }
  return result
}

export function createPortalSign(params: Record<string, unknown>): string {
  const cleaned: Record<string, unknown> = { ...params }
  for (const key of Object.keys(cleaned)) {
    if (cleaned[key] === '' || cleaned[key] === undefined || cleaned[key] === null) {
      delete cleaned[key]
    }
  }
  const raw = PORTAL_SIGN_SALT + buildSignPayload(cleaned)
  return crypto.createHash('md5').update(raw).digest('hex').toLowerCase()
}

export function decryptPortalData(encrypted: string): string {
  const key = CryptoJS.enc.Utf8.parse(AES_KEY)
  const iv = CryptoJS.enc.Utf8.parse(AES_IV)
  const decrypted = CryptoJS.AES.decrypt(encrypted, key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  })
  return decrypted.toString(CryptoJS.enc.Utf8)
}

export interface TradeListPayload {
  pageNo: number
  pageSize: number
  total: number
  AREACODE?: string
  M_PROJECT_TYPE?: string
  KIND: string
  GGTYPE: string
  PROTYPE?: string
  timeType: string
  BeginTime?: string
  EndTime?: string
  createTime: unknown[]
  ts: number
}

export interface FujianTradeRow {
  KIND: string
  TITLE: string
  GGTYPE: string
  NAME: string
  M_ID: number
  PLATFORM_CODE: string
  PLATFORM_NAME: string
  TM1: string
  AREACODE: string
  AREANAME: string
  PROTYPE_TEXT: string
  PROTYPE: string
  M_DATA_SOURCE: string
  M_TM: string
}

export interface TradeListResponse {
  PageTotal: number
  PageNo: number
  Total: number
  PageSize: number
  Table: FujianTradeRow[]
}

const PORTAL_FETCH_TIMEOUT_MS = 30_000

export async function postPortalApi<T>(
  path: string,
  payload: Record<string, unknown>,
  referer = 'https://ggzyfw.fujian.gov.cn/business/list',
): Promise<T> {
  const sign = createPortalSign(payload)
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/json;charset=UTF-8',
      Origin: 'https://ggzyfw.fujian.gov.cn',
      Referer: referer,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'portal-sign': sign,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(PORTAL_FETCH_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`平台 HTTP ${response.status}`)
  }

  const rawText = await response.text()
  if (!rawText.trim()) {
    throw new Error('平台返回空响应')
  }

  const json = JSON.parse(rawText) as {
    State: string
    Success: boolean
    Data: string | null
    Msg: string
  }

  if (!json.Success || !json.Data) {
    throw new Error(json.Msg || '监管平台请求失败')
  }

  return JSON.parse(decryptPortalData(json.Data)) as T
}

/** 平台信息类型：1=招标公告，2=变更公告（仅抓取这两类） */
export const PORTAL_GG_TYPES = {
  TENDER: '1',
  CHANGE: '2',
} as const

export async function fetchTradeListPage(
  pageNo: number,
  pageSize = 20,
  total = 0,
  ggType: string = PORTAL_GG_TYPES.TENDER,
): Promise<TradeListResponse> {
  const ts = Date.now()
  const payload: TradeListPayload = {
    pageNo,
    pageSize,
    total,
    AREACODE: '',
    M_PROJECT_TYPE: '',
    KIND: 'GCJS',
    GGTYPE: ggType,
    PROTYPE: '',
    timeType: '6',
    BeginTime: '',
    EndTime: '',
    createTime: [],
    ts,
  }

  return postPortalApi<TradeListResponse>('/Trade/TradeInfo', payload)
}

/** 纳入抓取的 GCJS 公告（工程建设 + 招标/变更公告 + 近半年） */
export function isGcjsTradeRow(row: FujianTradeRow): boolean {
  return row.KIND === 'GCJS'
}

/** @deprecated 请使用 isGcjsTradeRow */
export const isGcjsConstructionRow = isGcjsTradeRow

export interface TradeDetailBaseInfo {
  NOTICE_NAME?: string
  TENDER_PROJECT_NAME?: string
  TENDER_PROJECT_CODE?: string
  BID_SECTION_CODES?: string
  PLATFORM_CODE_NAME?: string
  TENDER_PROJECT_TYPE?: string
  TENDER_PROJECT_TYPE_CATEGORY?: string
  TENDER_PROJECT_TYPE_NAME?: string
  DOC_GET_END_TIME?: string | null
  M_ZY_TM?: string | null
  M_BZJ_TM?: string | null
  BID_DOC_REFER_END_TIME?: string | null
  BID_OPEN_TIME?: string | null
  M_TM?: string
  CONTRACT_RECKON_PRICE?: number | null
  PRICE_UNIT?: string
  AREANAME?: string
  TENDERER_NAME?: string
  TENDER_AGENCY_NAME?: string
  QUALIFICATION_NAME?: string | null
  QUALIFICATION_LEVEL?: string | null
  QUALIFICATION_CERTIFICATE_NAME?: string | null
  QUALIFICATION_DETAIL?: string | null
  QUALIFICATION_OTHER?: string | null
  DOC_PRICE?: number | null
  TENDER_MODE?: string
  TENDER_ORGANIZE_FORM?: string
}

export interface TradeDetailResponse {
  BaseInfo: TradeDetailBaseInfo
  Nodes: Array<{
    Children?: Array<{ Title?: string; Type?: number; M_ID?: string | number; Time?: string }>
  }>
}

export interface TradeContentResponse {
  Contents?: string
  Detail?: string | null
  Attachment?: unknown
  Type?: number
  M_TM?: string
}

export async function fetchTradeDetail(
  cid: number,
  kind: string,
  name: string,
): Promise<TradeDetailResponse> {
  const referer = buildDetailReferer(cid, kind, name)
  return postPortalApi<TradeDetailResponse>(
    '/Trade/TradeInfoDetail',
    { cid, type: kind, name, ts: Date.now() },
    referer,
  )
}

export async function fetchTradeContent(
  mId: number | string,
  type = 1,
  referer: string,
): Promise<TradeContentResponse> {
  return postPortalApi<TradeContentResponse>(
    '/Trade/TradeInfoContent',
    { type, m_id: mId, ts: Date.now() },
    referer,
  )
}

export function buildDetailReferer(cid: number, kind: string, name: string): string {
  const q = new URLSearchParams({
    cid: String(cid),
    type: kind,
    name,
  })
  return `https://ggzyfw.fujian.gov.cn/business/detail?${q.toString()}`
}

export function findAnnouncementNode(
  detail: TradeDetailResponse,
  listMId?: number | string,
): { mId: string | number; type: number } | null {
  if (listMId != null) {
    for (const group of detail.Nodes ?? []) {
      for (const child of group.Children ?? []) {
        if (child.M_ID != null && String(child.M_ID) === String(listMId)) {
          return { mId: child.M_ID, type: child.Type ?? 1 }
        }
      }
    }
  }
  for (const preferredType of [1, 2]) {
    for (const group of detail.Nodes ?? []) {
      for (const child of group.Children ?? []) {
        if (child.Type === preferredType && child.M_ID != null) {
          return { mId: child.M_ID, type: child.Type }
        }
      }
    }
  }
  return null
}
