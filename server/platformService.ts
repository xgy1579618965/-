import {
  getCachedJzscAccessToken,
  invalidateJzscAccessTokenCache,
  verifyGeetestLogin,
  type GeetestVerifyPayload,
} from './jzscGeetest.js'
import { mapJzscCertsToQualifications, mapJzscToPlatformCompany } from './jzscMapper.js'
import {
  getCompanyCertificates,
  JzscTokenError,
  searchCompanyByCreditCode,
  searchCompanyByName,
} from './jzscPortal.js'
import type { PlatformCompany, PlatformQualification } from './platformTypes.js'

export interface PlatformVerifyResult {
  company: PlatformCompany
  qyId: string
  source: string
}

export interface SyncQualificationsResult {
  qualifications: PlatformQualification[]
  qyId: string
  needCaptcha?: boolean
  message?: string
}

async function findCompanyByCreditCode(creditCode: string) {
  const code = creditCode.trim().toUpperCase()
  let list = await searchCompanyByCreditCode(code)
  let matched = list.find((c) => c.QY_ORG_CODE?.toUpperCase() === code)

  if (!matched && list.length === 0) {
    list = await searchCompanyByName(code)
    matched = list.find((c) => c.QY_ORG_CODE?.toUpperCase() === code)
  }

  return { code, matched }
}

/** 仅校验企业身份（注册用，不拉取资质） */
export async function verifyCompanyFromJzsc(creditCode: string): Promise<PlatformVerifyResult> {
  const { code, matched } = await findCompanyByCreditCode(creditCode)

  if (!matched) {
    throw new PlatformNotFoundError(
      `未在全国建筑市场监管公共服务平台（jzsc.mohurd.gov.cn）查询到信用代码 ${code}。` +
        '可能原因：企业尚未入库、无建筑业资质记录，或信用代码填写有误。',
    )
  }

  return {
    company: mapJzscToPlatformCompany(matched, code),
    qyId: matched.QY_ID,
    source: '全国建筑市场监管公共服务平台（jzsc.mohurd.gov.cn）',
  }
}

/** 同步企业资质（支持 Geetest 验证码换取 accessToken） */
export async function syncQualificationsFromJzsc(
  creditCode: string,
  options?: { qyId?: string; geetest?: GeetestVerifyPayload },
): Promise<SyncQualificationsResult> {
  const verified = await verifyCompanyFromJzsc(creditCode)
  const qyId = options?.qyId ?? verified.qyId

  let token = getCachedJzscAccessToken()
  if (!token && options?.geetest) {
    token = await verifyGeetestLogin(options.geetest)
  }

  if (!token) {
    return {
      qualifications: [],
      qyId,
      needCaptcha: true,
      message: '请完成四库一平台验证码后同步资质',
    }
  }

  try {
    const certs = await getCompanyCertificates(qyId, token)
    const qualifications = mapJzscCertsToQualifications(certs)
    return {
      qualifications,
      qyId,
      message:
        qualifications.length === 0
          ? '同步完成，但该企业在四库一平台暂无资质记录'
          : undefined,
    }
  } catch (err) {
    if (err instanceof JzscTokenError) {
      invalidateJzscAccessTokenCache()
      return {
        qualifications: [],
        qyId,
        needCaptcha: true,
        message: '访问令牌已失效，请重新完成验证码',
      }
    }
    throw err
  }
}

export class PlatformNotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PlatformNotFoundError'
  }
}

export type { GeetestVerifyPayload }
