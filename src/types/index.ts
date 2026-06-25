export type QualificationCategory = '施工总承包' | '专业承包'

export const QUALIFICATION_CATEGORIES: QualificationCategory[] = ['施工总承包', '专业承包']

export function isMaintainedQualificationCategory(
  category: string,
): category is QualificationCategory {
  return category === '施工总承包' || category === '专业承包'
}

/** 标讯结构化资质：仅施工总承包、专业承包 */
export function filterBidQualificationRequirements(
  requirements: QualificationRequirement[],
): QualificationRequirement[] {
  return requirements.filter((r) => isMaintainedQualificationCategory(r.category))
}
export type QualificationLevel = '特级' | '一级' | '二级' | '三级' | '—'

export type QualificationStatus = 'valid' | 'expiring' | 'expired'

export interface QualificationRequirement {
  name: string
  category: QualificationCategory
  level?: QualificationLevel
  required: boolean
}

export interface CompanyQualification {
  id: string
  name: string
  category: QualificationCategory
  level: QualificationLevel
  certNo: string
  issuer: string
  validFrom: string
  validTo: string
  status: QualificationStatus
}

export interface MatchDetail {
  requirement: QualificationRequirement
  satisfied: boolean
  companyValue?: string
  note?: string
}

export type NoticeType = '招标公告' | '变更公告'

export const NOTICE_TYPES: NoticeType[] = ['招标公告', '变更公告']

export interface BidNotice {
  id: string
  title: string
  region: string
  district?: string
  projectType: string
  budget?: number
  qualificationRequirements: QualificationRequirement[]
  publisher: string
  agency?: string
  publishDate: string
  bidDeadline: string
  source: string
  sourceUrl: string
  content: string
  contentHtml?: string
  performanceRequirement?: string
  projectCode?: string
  bidSectionCode?: string
  businessType?: string
  /** 信息类型：招标公告 / 变更公告 */
  noticeType?: NoticeType
  bidOpenTime?: string
  docGetEndTime?: string
  bidDocReferEndTime?: string
  marginEndTime?: string
  questionEndTime?: string
  docPrice?: number
  tenderMode?: string
  tenderOrganizeForm?: string
  qualificationText?: string
  qualificationLines?: string[]
  /** 是否已从公告正文解析真实资质要求（列表阶段为 false） */
  qualificationsEnriched?: boolean
  matchScore?: number
  matchDetails?: MatchDetail[]
  /** 福建省平台原始元数据（真实抓取） */
  platformMeta?: {
    mId: number
    kind: string
    platformCode: string
    dataSource: string
    ggType?: string
  }
}

export interface CompanyProfile {
  name: string
  creditCode: string
  region: string
  contact: string
  phone: string
  legalPerson?: string
  registeredCapital?: string
  establishedDate?: string
  address?: string
}

export interface UserAccount {
  phone: string
  password: string
  creditCode: string
  contact: string
  /** 注册时保存，供登录恢复企业档案 */
  companyName?: string
  region?: string
  legalPerson?: string
  registeredCapital?: string
  establishedDate?: string
  address?: string
}

/** 按手机号保存的企业档案（登录时恢复，无需重复请求监管平台） */
export interface UserProfileSnapshot {
  company: CompanyProfile
  qualifications: CompanyQualification[]
}

export type BidStatus = 'pending' | 'submitted' | 'skipped'

export interface FavoriteItem {
  bidId: string
  addedAt: string
  status: BidStatus
  reminderDays?: number
}

export type MatchLevel = 'high' | 'mid' | 'low'

/** 标讯列表匹配度筛选：与 getMatchLevel 分档一致 */
export type MatchLevelFilter = 'all' | MatchLevel

export interface BidFilters {
  keyword: string
  regions: string[]
  projectTypes: string[]
  matchLevel: MatchLevelFilter
  /** 信息类型筛选（标讯中心分 tab 展示） */
  noticeType: 'all' | NoticeType
  minBudget: number | null
  maxBudget: number | null
  dateRange: 'all' | 'today' | 'week' | 'month'
  /** 开标/投标截止在 N 天内（含当天） */
  bidOpenWithinDays?: number | null
}

export const FUJIAN_CITIES = [
  '福州',
  '厦门',
  '泉州',
  '漳州',
  '莆田',
  '龙岩',
  '三明',
  '南平',
  '宁德',
] as const

export const PROJECT_TYPES = [
  '房建',
  '市政',
  '公路',
  '水利',
  '电力',
  '装修装饰',
  '钢结构',
] as const

export const QUALIFICATION_LEVEL_ORDER: Record<string, number> = {
  特级: 4,
  一级: 3,
  二级: 2,
  三级: 1,
  '—': 0,
}
