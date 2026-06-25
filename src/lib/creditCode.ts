/** 统一社会信用代码校验（GB 32100-2015 简化版：18 位字符） */
const CREDIT_CODE_REGEX = /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/

export function isValidCreditCode(code: string): boolean {
  return CREDIT_CODE_REGEX.test(code.trim().toUpperCase())
}

export function normalizeCreditCode(code: string): string {
  return code.trim().toUpperCase()
}

export function isValidPhone(phone: string): boolean {
  return /^1\d{10}$/.test(phone.trim())
}

export function isValidPassword(password: string): boolean {
  return password.length >= 6
}
