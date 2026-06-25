import type { CompanyProfile } from '@/types'

export const emptyCompany: CompanyProfile = {
  name: '',
  creditCode: '',
  region: '',
  contact: '',
  phone: '',
}

/** 可在注册页输入以下信用代码体验（四库一平台实时查询） */
export const DEMO_CREDIT_CODES = [
  { code: '91350623MA2YAG3B9U', name: '福建巨宇建设有限公司' },
  { code: '913500001581431832', name: '福建建工集团有限责任公司' },
]
