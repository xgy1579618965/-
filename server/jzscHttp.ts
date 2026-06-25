import CryptoJS from 'crypto-js'

const KEY_WORDS = [1148467306, 964118391, 624314466, 2019968622]
const IV_WORDS = [808530483, 875902519, 943276354, 1128547654]

function wordsToWordArray(words: number[], sigBytes = 16): CryptoJS.lib.WordArray {
  return CryptoJS.lib.WordArray.create(words as unknown as number[], sigBytes)
}

const AES_KEY = wordsToWordArray(KEY_WORDS)
const AES_IV = wordsToWordArray(IV_WORDS)

export function decryptJzscHex(hexString: string): string {
  const hexParsed = CryptoJS.enc.Hex.parse(hexString.trim())
  const base64Str = CryptoJS.enc.Base64.stringify(hexParsed)
  const decrypted = CryptoJS.AES.decrypt(base64Str, AES_KEY, {
    iv: AES_IV,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  })
  return decrypted.toString(CryptoJS.enc.Utf8)
}

export function decryptJzscJson<T>(hexString: string): T {
  const plain = decryptJzscHex(hexString)
  if (!plain) throw new Error('四库一平台数据解密失败')
  return JSON.parse(plain) as T
}

export interface JzscEnvelope<T = unknown> {
  code?: number
  data?: T | string
  message?: string
  success?: boolean
}

export function parseJzscResponse(text: string): JzscEnvelope {
  const trimmed = text.trim()

  if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    throw new Error('四库一平台访问受限，请稍后重试')
  }

  if (/^[0-9a-fA-F]+$/.test(trimmed)) {
    return decryptJzscJson<JzscEnvelope>(trimmed)
  }

  let parsed: JzscEnvelope
  try {
    parsed = JSON.parse(trimmed) as JzscEnvelope
  } catch {
    throw new Error(`四库一平台响应格式异常: ${trimmed.slice(0, 120)}`)
  }

  if (typeof parsed.data === 'string' && /^[0-9a-fA-F]+$/.test(parsed.data)) {
    return decryptJzscJson<JzscEnvelope>(parsed.data)
  }

  return parsed
}

export class JzscTokenError extends Error {
  constructor(message = '四库一平台 accessToken 失效或未配置') {
    super(message)
    this.name = 'JzscTokenError'
  }
}

export function unwrapJzscData<T>(envelope: JzscEnvelope<T>): T {
  if (envelope.code === 408) {
    throw new JzscTokenError(envelope.message || 'token失效')
  }
  if (envelope.code !== undefined && envelope.code !== 200) {
    throw new Error(envelope.message || `四库一平台查询失败 (${envelope.code})`)
  }
  if (envelope.data === undefined) {
    throw new Error('四库一平台返回空数据')
  }
  return envelope.data
}

export const JZSC_BASE = 'https://jzsc.mohurd.gov.cn'
export const JZSC_DEFAULT_HEADERS: Record<string, string> = {
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  Referer: `${JZSC_BASE}/data/company`,
  Origin: JZSC_BASE,
  'X-Requested-With': 'XMLHttpRequest',
  v: '231012',
}
