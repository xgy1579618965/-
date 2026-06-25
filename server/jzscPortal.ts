import { consumeJzscAccessTokenUse, getCachedJzscAccessToken } from './jzscGeetest.js'
import {
  JZSC_BASE,
  JZSC_DEFAULT_HEADERS,
  JzscTokenError,
  parseJzscResponse,
  unwrapJzscData,
} from './jzscHttp.js'

const API_PREFIX = '/APi/webApi/dataservice/query'

async function jzscGet<T>(
  path: string,
  params: Record<string, string | number> = {},
  accessToken?: string,
): Promise<T> {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString()
  const url = `${JZSC_BASE}${API_PREFIX}${path}${qs ? `?${qs}` : ''}`

  const headers: Record<string, string> = { ...JZSC_DEFAULT_HEADERS }
  const token = accessToken ?? getCachedJzscAccessToken()
  if (token) {
    headers.accessToken = token
  }

  const res = await fetch(url, { headers })
  const envelope = parseJzscResponse(await res.text())
  const data = unwrapJzscData<T>(envelope)

  if (token && !accessToken) {
    consumeJzscAccessTokenUse()
  }

  return data
}

export interface JzscCompanyListItem {
  QY_ID: string
  QY_ORG_CODE: string
  QY_NAME: string
  QY_REGION: string
  QY_REGION_NAME: string
  QY_ADDR?: string
  QY_FR_NAME: string
  QY_ZCZB?: string
  QY_ZCSJ?: string
  QY_OP_SCOPE?: string
}

export interface JzscPagedList<T> {
  list?: T[]
  total?: number
  pageNum?: number
  pageSize?: number
}

export interface JzscCertItem {
  QY_ID?: string
  APT_NAME: string
  APT_TYPE_NAME?: string
  APT_GRADE?: string
  APT_GRADE_NAME?: string
  APT_CERTNO?: string
  APT_EDATE?: string
  APT_SDATE?: string
  APT_GRANT_UNIT?: string
  APT_STATUS?: string
  APT_STATUS_NAME?: string
}

export interface JzscCompanyDetail {
  compMap?: JzscCompanyListItem
}

function extractList<T>(data: JzscPagedList<T>): T[] {
  return data.list ?? []
}

/** 按统一社会信用代码搜索企业 */
export async function searchCompanyByCreditCode(
  creditCode: string,
): Promise<JzscCompanyListItem[]> {
  const data = await jzscGet<JzscPagedList<JzscCompanyListItem>>('/comp/list', {
    pg: 0,
    pgsz: 15,
    total: 0,
    complexname: creditCode,
  })
  return extractList(data)
}

/** 按企业名称搜索 */
export async function searchCompanyByName(name: string): Promise<JzscCompanyListItem[]> {
  const data = await jzscGet<JzscPagedList<JzscCompanyListItem>>('/comp/list', {
    pg: 0,
    pgsz: 15,
    total: 0,
    complexname: name,
  })
  return extractList(data)
}

/** 获取企业详情（需 accessToken） */
export async function getCompanyDetail(
  qyId: string,
  accessToken?: string,
): Promise<JzscCompanyDetail> {
  const token = accessToken ?? getCachedJzscAccessToken()
  if (!token) {
    throw new JzscTokenError()
  }
  return jzscGet<JzscCompanyDetail>('/comp/compDetail', { qyId }, token)
}

/** 获取企业资质证书列表（需 accessToken） */
export async function getCompanyCertificates(
  qyId: string,
  accessToken?: string,
): Promise<JzscCertItem[]> {
  const token = accessToken ?? getCachedJzscAccessToken()
  if (!token) {
    throw new JzscTokenError()
  }
  const data = await jzscGet<JzscPagedList<JzscCertItem>>(
    '/comp/caDetailList',
    { qyId, pg: 0, pgsz: 50 },
    token,
  )
  return extractList(data)
}

export { JzscTokenError }
