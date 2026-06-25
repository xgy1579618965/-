export interface DataSource {
  id: string
  name: string
  enabled: boolean
  /** bid.source 字段与此列表匹配时归属该数据源 */
  matchSources: string[]
}

export interface NotificationSettings {
  notifyEmail: boolean
  notifyHighMatch: boolean
  reminderDays: number
}

/** 福建省平台真实抓取时的 bid.source 名称（ggzyfw.fujian.gov.cn 各地市子平台） */
export const FUJIAN_GGZY_PLATFORM_SOURCES = [
  '福建省公共资源交易电子公共服务平台',
  '福州市公共资源交易服务中心',
  '厦门市公共资源交易中心',
  '三明市公共资源交易中心',
  '泉州市公共资源交易中心',
  '漳州市公共资源交易中心',
  '莆田市行政服务中心',
  '南平市公共资源交易中心',
  '龙岩市公共资源交易中心',
  '宁德市公共资源交易中心',
  '平潭综合实验区招标投标交易中心',
] as const

export const DEFAULT_DATA_SOURCES: DataSource[] = [
  {
    id: 'fujian-ggzy',
    name: '福建省公共资源交易电子公共服务平台',
    enabled: true,
    matchSources: [...FUJIAN_GGZY_PLATFORM_SOURCES],
  },
  {
    id: 'xm-zfcg',
    name: '厦门市政府采购网',
    enabled: true,
    matchSources: ['厦门市政府采购网'],
  },
  {
    id: 'qz-ggzy',
    name: '泉州市公共资源交易网',
    enabled: true,
    matchSources: ['泉州市公共资源交易网', '泉州市公共资源交易中心'],
  },
  {
    id: 'zz-ggzy',
    name: '漳州市公共资源交易中心',
    enabled: true,
    matchSources: ['漳州市公共资源交易中心'],
  },
  {
    id: 'gov-procurement',
    name: '中国政府采购网（福建）及各地市平台',
    enabled: true,
    matchSources: [
      '三明市公共资源交易网',
      '莆田市公共资源交易中心',
      '龙岩市公共资源交易网',
      '南平市公共资源交易中心',
      '宁德市公共资源交易网',
    ],
  },
]

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  notifyEmail: true,
  notifyHighMatch: true,
  reminderDays: 3,
}

/** 福建省公共资源交易平台下属子平台（名称含地市 + 公共资源/招标投标） */
function isFujianGgzySubPlatform(bidSource: string): boolean {
  if (FUJIAN_GGZY_PLATFORM_SOURCES.includes(bidSource as (typeof FUJIAN_GGZY_PLATFORM_SOURCES)[number])) {
    return true
  }
  return /(?:福州|厦门|三明|泉州|漳州|莆田|南平|龙岩|宁德|平潭).*(?:公共资源交易|招标投标)/.test(
    bidSource,
  )
}

/** 根据 bid.source 判断属于哪个数据源 */
export function getSourceIdForBid(bidSource: string, sources: DataSource[]): string | null {
  for (const source of sources) {
    if (source.matchSources.includes(bidSource)) return source.id
  }
  if (isFujianGgzySubPlatform(bidSource)) return 'fujian-ggzy'
  return null
}

/** 过滤出已启用数据源对应的标讯 */
export function isBidFromEnabledSource(
  bidSource: string,
  sources: DataSource[],
): boolean {
  const enabled = sources.filter((s) => s.enabled)
  if (enabled.length === 0) return false

  const sourceId = getSourceIdForBid(bidSource, sources)
  if (!sourceId) {
    // 未知来源：任一「各地市平台」类数据源启用则展示
    return enabled.some((s) => s.id === 'gov-procurement')
  }
  return enabled.some((s) => s.id === sourceId)
}
