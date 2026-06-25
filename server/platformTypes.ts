/** 全国建筑市场监管公共服务平台企业/资质数据结构 */

export interface PlatformCompany {
  creditCode: string
  name: string
  region: string
  legalPerson: string
  registeredCapital: string
  establishedDate: string
  address: string
}

export interface PlatformQualification {
  name: string
  category: '施工总承包' | '专业承包'
  level: '特级' | '一级' | '二级' | '三级' | '—'
  certNo: string
  issuer: string
  validFrom: string
  validTo: string
}
