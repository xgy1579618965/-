/** 模拟全国建筑市场监管公共服务平台企业库 */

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

const PLATFORM_DB: Record<
  string,
  { company: PlatformCompany; qualifications: PlatformQualification[] }
> = {
  '91350000MA2XN3AB1C': {
    company: {
      creditCode: '91350000MA2XN3AB1C',
      name: '福建建工集团有限公司',
      region: '福建省福州市',
      legalPerson: '林志强',
      registeredCapital: '150000 万元',
      establishedDate: '1995-03-18',
      address: '福州市鼓楼区五四路 111 号',
    },
    qualifications: [
      {
        name: '建筑工程施工总承包',
        category: '施工总承包',
        level: '一级',
        certNo: 'D135012345678',
        issuer: '中华人民共和国住房和城乡建设部',
        validFrom: '2023-12-31',
        validTo: '2028-12-31',
      },
      {
        name: '市政公用工程施工总承包',
        category: '施工总承包',
        level: '二级',
        certNo: 'D135098765432',
        issuer: '福建省住房和城乡建设厅',
        validFrom: '2021-08-15',
        validTo: '2026-08-15',
      },
      {
        name: '钢结构工程专业承包',
        category: '专业承包',
        level: '二级',
        certNo: 'D135011122233',
        issuer: '福建省住房和城乡建设厅',
        validFrom: '2022-06-30',
        validTo: '2027-06-30',
      },
    ],
  },
  '91350200MA8RXXXXXX': {
    company: {
      creditCode: '91350200MA8RXXXXXX',
      name: '厦门鹭江建设工程有限公司',
      region: '福建省厦门市',
      legalPerson: '陈海波',
      registeredCapital: '8000 万元',
      establishedDate: '2010-06-22',
      address: '厦门市思明区湖滨南路 88 号',
    },
    qualifications: [
      {
        name: '建筑工程施工总承包',
        category: '施工总承包',
        level: '二级',
        certNo: 'D235012345678',
        issuer: '福建省住房和城乡建设厅',
        validFrom: '2022-05-01',
        validTo: '2027-05-01',
      },
      {
        name: '市政公用工程施工总承包',
        category: '施工总承包',
        level: '三级',
        certNo: 'D235098765432',
        issuer: '福建省住房和城乡建设厅',
        validFrom: '2022-05-01',
        validTo: '2027-05-01',
      },
    ],
  },
  /** 福建巨宇建设有限公司 — 公开工商信息，资质需企业在资质中心核对/补充 */
  '91350623MA2YAG3B9U': {
    company: {
      creditCode: '91350623MA2YAG3B9U',
      name: '福建巨宇建设有限公司',
      region: '福建省漳州市',
      legalPerson: '林金铃',
      registeredCapital: '1000 万元',
      establishedDate: '2017-06-08',
      address: '福建省漳州市芗城区南市场51-1号',
    },
    qualifications: [
      {
        name: '建筑工程施工总承包',
        category: '施工总承包',
        level: '三级',
        certNo: 'D235099999999',
        issuer: '福建省住房和城乡建设厅',
        validFrom: '2024-01-01',
        validTo: '2027-12-31',
      },
    ],
  },
}

export function lookupCompany(creditCode: string): PlatformCompany | null {
  return PLATFORM_DB[creditCode.toUpperCase()]?.company ?? null
}

export function lookupQualifications(creditCode: string): PlatformQualification[] {
  return PLATFORM_DB[creditCode.toUpperCase()]?.qualifications ?? []
}

export function isKnownCreditCode(creditCode: string): boolean {
  return creditCode.toUpperCase() in PLATFORM_DB
}
