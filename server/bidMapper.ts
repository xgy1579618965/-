import type { BidNotice, NoticeType, QualificationRequirement } from '../src/types/index.js'
import type { FujianTradeRow } from './fujianPortal.js'
import { buildDetailReferer, PORTAL_GG_TYPES } from './fujianPortal.js'

const AREA_CODE_CITY: Record<string, string> = {
  '3501': '福州',
  '3502': '厦门',
  '3503': '莆田',
  '3504': '三明',
  '3505': '泉州',
  '3506': '漳州',
  '3507': '南平',
  '3508': '龙岩',
  '3509': '宁德',
  '3510': '平潭',
}

const PROTYPE_MAP: Record<string, string> = {
  A01: '房建',
  A02: '市政',
  A03: '公路',
  A04: '铁路',
  A05: '水利',
  A06: '电力',
  A07: '装修装饰',
  A08: '钢结构',
  A99: '其他',
}

const PROTYPE_DEFAULT_QUAL: Record<string, { name: string; level: QualificationRequirement['level'] }> = {
  A01: { name: '建筑工程施工总承包', level: '二级' },
  A02: { name: '市政公用工程施工总承包', level: '二级' },
  A03: { name: '公路工程施工总承包', level: '二级' },
  A04: { name: '铁路工程施工总承包', level: '二级' },
  A05: { name: '水利水电工程施工总承包', level: '二级' },
  A06: { name: '电力工程施工总承包', level: '二级' },
  A07: { name: '建筑装修装饰工程专业承包', level: '二级' },
  A08: { name: '钢结构工程专业承包', level: '二级' },
}

function resolveRegion(row: FujianTradeRow): string {
  const fromPlatform = row.PLATFORM_NAME?.match(/(.+?)市/)?.[1]
  if (fromPlatform) return fromPlatform

  const prefix = row.AREACODE?.slice(0, 4)
  if (prefix && AREA_CODE_CITY[prefix]) return AREA_CODE_CITY[prefix]

  return row.AREANAME || '福建'
}

function resolveProjectType(row: FujianTradeRow): string {
  if (/监理/.test(row.NAME)) return '监理'
  if (/勘察|设计招标|设计项目/.test(row.NAME)) return '勘察设计'
  if (row.PROTYPE && PROTYPE_MAP[row.PROTYPE]) return PROTYPE_MAP[row.PROTYPE]
  return row.PROTYPE_TEXT || '房建'
}

/** 列表阶段：仅根据项目类型给出粗略资质（详情页会从公告正文重新解析） */
export function listQualificationRequirements(row: FujianTradeRow): QualificationRequirement[] {
  const hint = PROTYPE_DEFAULT_QUAL[row.PROTYPE]
  if (!hint) return []

  return [
    {
      name: hint.name,
      category: hint.name.includes('专业承包') ? '专业承包' : '施工总承包',
      level: hint.level,
      required: true,
    },
  ]
}

/** 从公告正文中提取资质要求 */
export function parseQualificationRequirements(
  text: string,
  options: { allowDefault?: boolean } = {},
): QualificationRequirement[] {
  const allowDefault = options.allowDefault ?? true
  const requirements: QualificationRequirement[] = []
  const normalized = text.replace(/\s+/g, '')

  const levelPatterns: Array<{ pattern: RegExp; name: string; category: QualificationRequirement['category'] }> = [
    { pattern: /建筑工程施工总承包(特级|一级|二级|三级)/, name: '建筑工程施工总承包', category: '施工总承包' },
    { pattern: /市政公用工程施工总承包(特级|一级|二级|三级)/, name: '市政公用工程施工总承包', category: '施工总承包' },
    { pattern: /公路工程施工总承包(特级|一级|二级|三级)/, name: '公路工程施工总承包', category: '施工总承包' },
    { pattern: /水利水电工程施工总承包(特级|一级|二级|三级)/, name: '水利水电工程施工总承包', category: '施工总承包' },
    { pattern: /钢结构工程专业承包(一级|二级|三级)/, name: '钢结构工程专业承包', category: '专业承包' },
    { pattern: /建筑装修装饰工程专业承包(一级|二级)/, name: '建筑装修装饰工程专业承包', category: '专业承包' },
  ]

  for (const { pattern, name, category } of levelPatterns) {
    const match = normalized.match(pattern)
    if (match) {
      requirements.push({
        name,
        category,
        level: match[1] as QualificationRequirement['level'],
        required: true,
      })
    }
  }

  if (/施工总承包(特级|一级|二级|三级)/.test(normalized) && requirements.length === 0) {
    const match = normalized.match(/施工总承包(特级|一级|二级|三级)/)
    requirements.push({
      name: '工程施工总承包',
      category: '施工总承包',
      level: (match?.[1] ?? '二级') as QualificationRequirement['level'],
      required: true,
    })
  }

  return dedupeRequirements(requirements)
}

function dedupeRequirements(items: QualificationRequirement[]): QualificationRequirement[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = `${item.name}-${item.level ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function resolveNoticeTypeFromRow(row: Pick<FujianTradeRow, 'GGTYPE' | 'TITLE' | 'NAME'>): NoticeType {
  if (row.GGTYPE === PORTAL_GG_TYPES.CHANGE || row.TITLE === '变更公告' || /变更公告/.test(row.NAME)) {
    return '变更公告'
  }
  return '招标公告'
}

export function mapTradeRowToBid(row: FujianTradeRow): BidNotice {
  const region = resolveRegion(row)
  const projectType = resolveProjectType(row)
  const publishDate = (row.M_TM || row.TM1 || '').slice(0, 10)
  const id = `fj-${row.M_ID}`

  return {
    id,
    title: row.NAME,
    region,
    district: row.AREANAME !== '市本级' ? row.AREANAME : undefined,
    projectType,
    qualificationRequirements: [],
    qualificationsEnriched: false,
    publisher: '详见招标公告',
    publishDate: publishDate || new Date().toISOString().slice(0, 10),
    /** 列表接口无开标时间，详情拉取后填充 */
    bidDeadline: '',
    source: row.PLATFORM_NAME || '福建省公共资源交易平台',
    sourceUrl: buildDetailReferer(row.M_ID, row.KIND, row.NAME),
    content: '加载详情后将展示完整招标公告内容。',
    businessType: '工程建设',
    noticeType: resolveNoticeTypeFromRow(row),
    platformMeta: {
      mId: row.M_ID,
      kind: row.KIND,
      platformCode: row.PLATFORM_CODE,
      dataSource: row.M_DATA_SOURCE,
      ggType: row.GGTYPE,
    },
  }
}
