import type { QualificationCategory, QualificationLevel, QualificationRequirement } from '../src/types/index.js'
import { filterBidQualificationRequirements } from '../src/types/index.js'

const LEVEL_ORDER: Record<string, QualificationLevel> = {
  特级: '特级',
  一级: '一级',
  壹级: '一级',
  壹: '一级',
  一: '一级',
  二级: '二级',
  贰级: '二级',
  贰: '二级',
  二: '二级',
  三级: '三级',
  叁级: '三级',
  叁: '三级',
  三: '三级',
}

/** 仅施工总承包、专业承包（公告中可能出现的名称） */
const KNOWN_QUAL_NAMES = [
  '建筑工程施工总承包',
  '市政公用工程施工总承包',
  '公路工程施工总承包',
  '铁路工程施工总承包',
  '水利水电工程施工总承包',
  '电力工程施工总承包',
  '矿山工程施工总承包',
  '冶金工程施工总承包',
  '石油化工工程施工总承包',
  '港口与航道工程施工总承包',
  '通信工程施工总承包',
  '机电工程施工总承包',
  '地基基础工程专业承包',
  '消防设施工程专业承包',
  '钢结构工程专业承包',
  '建筑装修装饰工程专业承包',
  '建筑幕墙工程专业承包',
  '防水防腐保温工程专业承包',
  '古建筑工程专业承包',
  '城市及道路照明工程专业承包',
  '公路路面工程专业承包',
  '公路路基工程专业承包',
  '环保工程专业承包',
  '建筑机电安装工程专业承包',
  '电子与智能化工程专业承包',
]

function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function compact(text: string): string {
  return text.replace(/\s+/g, '')
}

function parseLevel(raw: string | undefined): QualificationLevel | undefined {
  if (!raw) return undefined
  const t = raw.replace(/\s+/g, '').replace(/级$/, '')
  return LEVEL_ORDER[t] ?? LEVEL_ORDER[`${t}级`]
}

function parseCategory(name: string): QualificationCategory | null {
  if (/监理|安全生产许可|安许|营业执照|独立法人|设计|勘察/.test(name)) return null
  if (/专业承包|专业分包/.test(name)) return '专业承包'
  if (/施工总承包|总承包/.test(name)) return '施工总承包'
  return null
}

function findKnownQualName(text: string): string | null {
  const compacted = compact(text)
  let best: string | null = null
  for (const name of KNOWN_QUAL_NAMES) {
    if (compacted.includes(compact(name))) {
      if (!best || name.length > best.length) best = name
    }
  }
  return best
}

function normalizeQualName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '').trim()
  return findKnownQualName(cleaned) ?? cleaned
}

function isValidQualName(name: string): boolean {
  const n = name.replace(/\s+/g, '')
  if (n.length < 6) return false
  if (/建设行政|主管部门|核发|有效|合法|中华人民共和国|境内|制造商|营业执照|监理|设计|勘察/.test(n)) return false
  return /(?:施工总承包|专业承包|专业分包)/.test(n)
}

function levelRank(level?: QualificationLevel): number {
  if (!level || level === '—') return 9
  return { 特级: 0, 一级: 1, 二级: 2, 三级: 3 }[level]
}

function mergeRequirements(items: QualificationRequirement[]): QualificationRequirement[] {
  const map = new Map<string, QualificationRequirement>()
  for (const item of items) {
    const name = normalizeQualName(item.name)
    if (!isValidQualName(name)) continue
    const normalized = { ...item, name }
    const existing = map.get(name)
    if (!existing) {
      map.set(name, normalized)
      continue
    }
    const keepNew =
      levelRank(normalized.level) < levelRank(existing.level) ||
      (normalized.level && !existing.level)
    if (keepNew) map.set(name, normalized)
  }
  return [...map.values()]
}

function pushRequirement(
  items: QualificationRequirement[],
  name: string,
  level?: QualificationLevel,
) {
  const cleanName = normalizeQualName(name)
  if (!isValidQualName(cleanName)) return
  if (/营业执照|独立法人|联合体|信用等级|黑名单|控股|管理关系/.test(cleanName)) return

  const category = parseCategory(cleanName)
  if (!category) return

  items.push({
    name: cleanName,
    category,
    level,
    required: true,
  })
}

/** 截取「投标人资格要求」章节（第 3 章） */
export function extractQualificationSection(text: string): string {
  const normalized = normalizeText(text)
  const patterns = [
    /3[\.\、]?\s*投标人资格要求(?:及(?:资格)?审查(?:办法|标准)?)?[\s\S]*?(?=4[\.\、]\s*(?:招标文件|获取|投标))/,
    /3[\.\、]?\s*投标人资格要求(?:及(?:资格)?审查(?:办法|标准)?)?[\s\S]{0,8000}/,
    /投标人资格要求[\s\S]{0,4000}/,
    /资格审查条件[\s\S]{0,3000}/,
  ]
  for (const re of patterns) {
    const m = normalized.match(re)
    if (m?.[0] && m[0].length > 80) return m[0]
  }
  return normalized
}

/** 提取 3.1 资质条款正文 */
export function extractClause31(section: string): string | null {
  const m = section.match(/3\.1\.[\s\S]*?(?=3\.2\.|3\.2\s|3\.2、)/)
  return m?.[0]?.trim() ?? null
}

/** 从 3.1 条款解析资质（福建公共资源平台标准格式） */
export function parseSection31Clause(clause31: string): QualificationRequirement[] {
  const items: QualificationRequirement[] = []

  const qualBlock =
    clause31.match(
      /须具备(?:有效)?(?:的)?([^（]+?)(?:和《施工企业安全生产许可证》|和\s*《施工企业安全生产许可证》|。)/,
    )?.[1] ??
    clause31.match(/须具备(?:有效)?(?:的)?([^。；]+)/)?.[1]

  if (!qualBlock) return items

  const segments = qualBlock
    .split(/、/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4 && !/安全生产许可/.test(s))

  for (const seg of segments) {
    const patterns = [
      /(?:有效)?(?:的不)?低于\s*(壹|贰|叁|一|二|三|\d)\s*级?\s*([\u4e00-\u9fa5/（）()、]+?(?:施工总承包|专业承包|专业分包))/,
      /(?:须具备)?(?:有效)?(?:的)?(壹|贰|叁|一|二|三|\d)\s*级?\s*([\u4e00-\u9fa5/（）()、]+?(?:施工总承包|专业承包|专业分包))/,
      /(?:须具备)\s*([\u4e00-\u9fa5/（）()、]{4,60}?(?:施工总承包|专业承包|专业分包))(?:\s*(壹|贰|叁|一|二|三|\d)\s*级)?(?:及以上|以上)?(?:资质)?/,
    ]

    for (const re of patterns) {
      const m = seg.match(re)
      if (!m) continue

      let levelRaw: string | undefined
      let nameRaw: string | undefined

      if (m.length >= 3 && /(?:施工总承包|专业承包)/.test(m[2] ?? '')) {
        levelRaw = m[1]
        nameRaw = m[2]
      } else if (m[1] && /(?:施工总承包|专业承包)/.test(m[1])) {
        nameRaw = m[1]
        levelRaw = m[2]
      }

      if (!nameRaw) continue
      nameRaw = nameRaw.replace(/(?:及以上|以上|有效|合法|资质).*$/g, '').trim()
      pushRequirement(items, nameRaw, parseLevel(levelRaw))
      break
    }
  }

  return items
}

/** 提取章节内可读的资质条款行（展示用，仅 3.1/3.2） */
export function extractQualificationLines(section: string): string[] {
  const lines: string[] = []
  const clause31 = extractClause31(section)
  if (clause31) {
    const oneLine = clause31.replace(/\s+/g, ' ').trim()
    if (oneLine.length > 20) lines.push(oneLine)
  }

  const m32 = section.match(/3\.2\.[\s\S]*?(?=3\.3\.|3\.3\s|3\.3、)/)
  if (m32?.[0]) {
    lines.push(m32[0].replace(/\s+/g, ' ').trim())
  }

  return lines.slice(0, 4)
}

function parseFromStructuredHint(hint: string, items: QualificationRequirement[]) {
  if (!hint.trim()) return
  const compacted = compact(hint)
  for (const name of KNOWN_QUAL_NAMES) {
    if (!compacted.includes(compact(name))) continue
    const idx = compacted.indexOf(compact(name))
    const before = compacted.slice(Math.max(0, idx - 8), idx)
    const levelMatch = before.match(/(特级|一级|二级|三级|壹|贰|叁|一|二|三)(?:级)?(?:及以上|以上)?$/)
    pushRequirement(items, name, parseLevel(levelMatch?.[1]))
  }
}

/** 从招标公告正文解析资质要求（仅施工总承包、专业承包） */
export function parseBidQualificationRequirements(
  fullText: string,
  structuredHint = '',
): { requirements: QualificationRequirement[]; lines: string[] } {
  const section = extractQualificationSection(fullText)
  const clause31 = extractClause31(section)
  const items: QualificationRequirement[] = []

  if (clause31) {
    items.push(...parseSection31Clause(clause31))
  }

  if (items.length === 0 && structuredHint) {
    parseFromStructuredHint(structuredHint, items)
  }

  if (items.length === 0 && clause31) {
    const fallback = clause31.match(
      /(壹|贰|叁|一|二|三|\d)\s*级?\s*([\u4e00-\u9fa5]+?(?:施工总承包|专业承包))/g,
    )
    if (fallback) {
      for (const frag of fallback) {
        const m = frag.match(/(壹|贰|叁|一|二|三|\d)\s*级?\s*([\u4e00-\u9fa5]+?(?:施工总承包|专业承包))/)
        if (m) pushRequirement(items, m[2], parseLevel(m[1]))
      }
    }
  }

  const lines = extractQualificationLines(section)
  const requirements = filterBidQualificationRequirements(mergeRequirements(items))

  return { requirements, lines }
}
