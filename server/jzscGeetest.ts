import { decryptJzscJson, parseJzscResponse } from './jzscHttp.js'

const BASE = 'https://jzsc.mohurd.gov.cn'
const GEETEST_PREFIX = '/APi/webApi/geetest'

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  Referer: `${BASE}/data/company`,
  Origin: BASE,
  'X-Requested-With': 'XMLHttpRequest',
  v: '231012',
}

export interface GeetestInitData {
  gt: string
  challenge: string
  randomId: string
  new_captcha?: boolean
  success?: number
}

export interface GeetestVerifyPayload {
  geetest_challenge: string
  geetest_validate: string
  geetest_seccode: string
  randomId: string
}

interface TokenCache {
  token: string
  remainingUses: number
}

let tokenCache: TokenCache | null = null
const MAX_TOKEN_USES = 40

export function getCachedJzscAccessToken(): string | undefined {
  if (process.env.JZSC_ACCESS_TOKEN?.trim()) {
    return process.env.JZSC_ACCESS_TOKEN.trim()
  }
  if (tokenCache && tokenCache.remainingUses > 0) {
    return tokenCache.token
  }
  return undefined
}

export function invalidateJzscAccessTokenCache(): void {
  tokenCache = null
}

export function consumeJzscAccessTokenUse(): void {
  if (tokenCache && tokenCache.remainingUses > 0) {
    tokenCache.remainingUses -= 1
    if (tokenCache.remainingUses <= 0) {
      tokenCache = null
    }
  }
}

async function geetestRequest<T>(path: string, params?: Record<string, string>): Promise<T> {
  const qs = params
    ? `?${new URLSearchParams(params).toString()}`
    : ''
  const res = await fetch(`${BASE}${GEETEST_PREFIX}${path}${qs}`, {
    headers: DEFAULT_HEADERS,
  })
  const envelope = parseJzscResponse(await res.text())
  if (envelope.code !== undefined && envelope.code !== 200 && envelope.code !== 2000) {
    throw new Error(envelope.message || `Geetest 请求失败 (${envelope.code})`)
  }
  const data = envelope.data
  if (typeof data === 'string') {
    return decryptJzscJson<T>(data)
  }
  return data as T
}

/** 初始化 Geetest 验证码 */
export async function startGeetestCaptcha(): Promise<GeetestInitData> {
  const data = await geetestRequest<{
    randomId: string
    challenge: string
    gt: string
    new_captcha?: boolean
    success?: number
  }>('/startCaptcha')

  return {
    gt: data.gt,
    challenge: data.challenge,
    randomId: String(data.randomId),
    new_captcha: data.new_captcha,
    success: data.success,
  }
}

/** 提交 Geetest 验证结果，换取 accessToken */
export async function verifyGeetestLogin(payload: GeetestVerifyPayload): Promise<string> {
  const data = await geetestRequest<{ accessToken?: string; token?: string }>(
    '/verifyLoginCode',
    {
      geetest_challenge: payload.geetest_challenge,
      geetest_validate: payload.geetest_validate,
      geetest_seccode: payload.geetest_seccode,
      randomId: payload.randomId,
    },
  )

  const token = data.accessToken ?? data.token
  if (!token) {
    throw new Error('验证码校验通过但未获取到 accessToken，请重试')
  }

  tokenCache = { token, remainingUses: MAX_TOKEN_USES }
  return token
}
