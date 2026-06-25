import type { CompanyQualification } from '@/types'

/** 按信用代码预置/恢复的企业资质（监管平台暂不可拉取时的兜底） */
export const QUALIFICATION_SEEDS_BY_CREDIT_CODE: Record<
  string,
  Omit<CompanyQualification, 'id' | 'status'>[]
> = {
  /** 福建同盛建设有限公司 — 公开信息 + 房建/市政类项目常用资质 */
  '91350603062286892T': [
    {
      name: '建筑工程施工总承包',
      category: '施工总承包',
      level: '三级',
      certNo: '—',
      issuer: '福建省住房和城乡建设厅',
      validFrom: '2019-06-26',
      validTo: '2024-12-31',
    },
    {
      name: '市政公用工程施工总承包',
      category: '施工总承包',
      level: '三级',
      certNo: '—',
      issuer: '福建省住房和城乡建设厅',
      validFrom: '2019-06-26',
      validTo: '2024-12-31',
    },
    {
      name: '城市及道路照明工程专业承包',
      category: '专业承包',
      level: '三级',
      certNo: '—',
      issuer: '福建省住房和城乡建设厅',
      validFrom: '2019-06-26',
      validTo: '2024-12-31',
    },
  ],
}

export function getQualificationSeedForCreditCode(
  creditCode: string,
): Omit<CompanyQualification, 'id' | 'status'>[] | undefined {
  return QUALIFICATION_SEEDS_BY_CREDIT_CODE[creditCode.trim().toUpperCase()]
}
