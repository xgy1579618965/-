import type { PlatformCompany, PlatformQualification } from './platformTypes.js'
import type { JzscCertItem, JzscCompanyListItem } from './jzscPortal.js'

const LEVEL_MAP: Record<string, PlatformQualification['level']> = {
  特级: '特级',
  一级: '一级',
  二级: '二级',
  三级: '三级',
  壹级: '一级',
  贰级: '二级',
  叁级: '三级',
}

function parseLevel(name?: string, gradeName?: string): PlatformQualification['level'] {
  const text = `${name ?? ''}${gradeName ?? ''}`
  for (const [key, level] of Object.entries(LEVEL_MAP)) {
    if (text.includes(key)) return level
  }
  return '—'
}

function parseCategory(aptName: string, aptTypeName?: string): PlatformQualification['category'] | null {
  const text = `${aptName}${aptTypeName ?? ''}`
  if (/安全生产许可|监理|设计|勘察/.test(text)) return null
  if (/专业承包|专业分包/.test(text)) return '专业承包'
  if (/施工总承包|总承包/.test(text)) return '施工总承包'
  return null
}

function normalizeDate(raw?: string): string {
  if (!raw) return ''
  return raw.slice(0, 10).replace(/\./g, '-')
}

export function mapJzscToPlatformCompany(
  item: JzscCompanyListItem,
  creditCode: string,
): PlatformCompany {
  return {
    creditCode: item.QY_ORG_CODE || creditCode,
    name: item.QY_NAME,
    region: item.QY_REGION_NAME || item.QY_REGION || '',
    legalPerson: item.QY_FR_NAME || '',
    registeredCapital: item.QY_ZCZB ? `${item.QY_ZCZB} 万元` : '—',
    establishedDate: normalizeDate(item.QY_ZCSJ) || '—',
    address: item.QY_ADDR || '—',
  }
}

export function mapJzscCertsToQualifications(certs: JzscCertItem[]): PlatformQualification[] {
  return certs
    .filter((c) => c.APT_STATUS !== '0' && c.APT_STATUS_NAME !== '无效')
    .map((c) => {
      const category = parseCategory(c.APT_NAME, c.APT_TYPE_NAME)
      if (!category) return null
      return {
        name: c.APT_NAME,
        category,
        level: parseLevel(c.APT_NAME, c.APT_GRADE_NAME ?? c.APT_GRADE),
        certNo: c.APT_CERTNO || '—',
        issuer: c.APT_GRANT_UNIT || '住房和城乡建设主管部门',
        validFrom: normalizeDate(c.APT_SDATE) || '—',
        validTo: normalizeDate(c.APT_EDATE) || '—',
      }
    })
    .filter((q): q is PlatformQualification => q != null)
}
