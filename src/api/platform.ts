import type { CompanyQualification } from '@/types'

export interface PlatformCompanyInfo {
  creditCode: string
  name: string
  region: string
  legalPerson: string
  registeredCapital: string
  establishedDate: string
  address: string
}

export interface PlatformQualificationDto {
  name: string
  category: CompanyQualification['category']
  level: CompanyQualification['level']
  certNo: string
  issuer: string
  validFrom: string
  validTo: string
}

export interface GeetestSyncPayload {
  geetest_challenge: string
  geetest_validate: string
  geetest_seccode: string
  randomId: string
}

interface ApiSuccess<T> {
  success: true
  data: T
  source: string
  queriedAt?: string
  syncedAt?: string
  qyId?: string
  needCaptcha?: boolean
  message?: string
}

interface ApiError {
  success: false
  message: string
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  const json = (await res.json()) as T | ApiError
  if (!res.ok || (json as ApiError).success === false) {
    throw new Error((json as ApiError).message ?? `请求失败 (${res.status})`)
  }
  return json as T
}

/** 校验信用代码并查询企业信息（监管平台） */
export async function verifyCompanyByCreditCode(creditCode: string) {
  return request<ApiSuccess<PlatformCompanyInfo>>('/api/platform/company/verify', {
    method: 'POST',
    body: JSON.stringify({ creditCode }),
  })
}

export interface SyncQualificationsResponse extends ApiSuccess<PlatformQualificationDto[]> {
  needCaptcha: boolean
  message?: string
  qyId?: string
}

/** 同步企业资质（可选 Geetest 验证参数） */
export async function syncQualificationsFromPlatform(
  creditCode: string,
  options?: { qyId?: string; geetest?: GeetestSyncPayload },
) {
  return request<SyncQualificationsResponse>('/api/platform/qualifications/sync', {
    method: 'POST',
    body: JSON.stringify({
      creditCode,
      qyId: options?.qyId,
      geetest: options?.geetest,
    }),
  })
}

export function mapPlatformQualifications(
  items: PlatformQualificationDto[],
): Omit<CompanyQualification, 'id' | 'status'>[] {
  return items.map((q) => ({
    name: q.name,
    category: q.category,
    level: q.level,
    certNo: q.certNo,
    issuer: q.issuer,
    validFrom: q.validFrom,
    validTo: q.validTo,
  }))
}
