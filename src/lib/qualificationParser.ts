import type { QualificationCategory, QualificationLevel } from '@/types'

export interface ParsedQualification {
  name: string
  category: QualificationCategory
  level: QualificationLevel
  certNo: string
  issuer: string
  validFrom: string
  validTo: string
}

const LEVEL_PATTERNS: Array<{ re: RegExp; level: QualificationLevel }> = [
  { re: /特级/, level: '特级' },
  { re: /一级|壹级/, level: '一级' },
  { re: /二级|贰级/, level: '二级' },
  { re: /三级|叁级/, level: '三级' },
]

const NAME_KEY =
  /(?:资质名称|证书名称|资质类别|资质类型|名称)[:：\s]*([^\n,，;；]+)/i
const CERT_KEY =
  /(?:证书编号|资质证书编号|编号|证书号|证号)[:：\s]*([A-Za-z0-9\u4e00-\u9fa5〔〕\[\]（）()\-—_]+)/i
const ISSUER_KEY =
  /(?:发证机关|发证单位|颁发机关|核发机关|审批机关)[:：\s]*([^\n,，;；]+)/i
const VALID_FROM_KEY =
  /(?:有效期起|有效期自|发证日期|起始日期|开始日期)[:：\s]*(\d{4}[.\-/年]\d{1,2}[.\-/月]\d{1,2}日?)/i
const VALID_TO_KEY =
  /(?:有效期至|有效期止|到期日期|截止日期|结束日期)[:：\s]*(\d{4}[.\-/年]\d{1,2}[.\-/月]\d{1,2}日?)/i
const VALID_RANGE_KEY =
  /(?:有效期)[:：\s]*(\d{4}[.\-/年]\d{1,2}[.\-/月]\d{1,2}日?)\s*(?:至|到|~|—|-)\s*(\d{4}[.\-/年]\d{1,2}[.\-/月]\d{1,2}日?)/i

const CERT_NO_INLINE =
  /(?:^|[\s,，;；])([DＤ][0-9A-Za-z]{10,18}|闽[A-Za-z\u4e00-\u9fa5]{0,6}安许〔\d{4}〕[\d]+|[A-Z]{1,3}\d{10,20})(?:$|[\s,，;；])/i

function normalizeDate(raw: string): string {
  const m = raw.match(/(\d{4})[.\-/年](\d{1,2})[.\-/月](\d{1,2})/)
  if (!m) return ''
  const [, y, mo, d] = m
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
}

function parseLevel(text: string): QualificationLevel {
  for (const { re, level } of LEVEL_PATTERNS) {
    if (re.test(text)) return level
  }
  return '—'
}

function parseCategory(name: string): QualificationCategory | null {
  if (/专业承包|专业分包/.test(name)) return '专业承包'
  if (/施工总承包|总承包/.test(name)) return '施工总承包'
  return null
}

function extractField(text: string, re: RegExp): string {
  const m = text.match(re)
  return m?.[1]?.trim() ?? ''
}

function guessName(text: string): string {
  const labeled = extractField(text, NAME_KEY)
  if (labeled) return labeled.replace(/\s+/g, '')

  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  for (const line of lines) {
    if (
      /(?:施工总承包|专业承包|专业分包|总承包|专业)/.test(line) &&
      !/(证书编号|发证机关|有效期)/.test(line)
    ) {
      return line.replace(/^[\d.、）)\s]+/, '').replace(/\s+/g, '')
    }
  }

  const inline = text.match(
    /([\u4e00-\u9fa5]{2,20}(?:施工总承包|专业承包|专业分包)[^\n,，;；]{0,12})/,
  )
  return inline?.[1]?.trim().replace(/\s+/g, '') ?? ''
}

function guessCertNo(text: string): string {
  const labeled = extractField(text, CERT_KEY)
  if (labeled) return labeled.replace(/\s+/g, '')

  const patterns = [
    /[DＤ]\d{10,18}/,
    /闽[A-Za-z\u4e00-\u9fa5]{0,6}安许〔\d{4}〕[\d]+/,
    /[A-Z]{1,3}\d{10,20}/,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m) return m[0].replace(/^Ｄ/, 'D')
  }

  const inline = text.match(CERT_NO_INLINE)
  return inline?.[1]?.replace(/\s+/g, '') ?? ''
}

function guessIssuer(text: string): string {
  const labeled = extractField(text, ISSUER_KEY)
  if (labeled) return labeled

  const m = text.match(
    /((?:中华人民共和国|福建省|厦门市|福州市|漳州市|泉州市|龙岩市|三明市|南平市|宁德市|莆田市)[^\n,，;；]{0,20}(?:住房和城乡建设厅|住房和城乡建设局|住房和建设局|建设局))/,
  )
  return m?.[1]?.trim() ?? ''
}

function guessDates(text: string): { validFrom: string; validTo: string } {
  const range = text.match(VALID_RANGE_KEY)
  if (range) {
    return {
      validFrom: normalizeDate(range[1]),
      validTo: normalizeDate(range[2]),
    }
  }

  const from = normalizeDate(extractField(text, VALID_FROM_KEY))
  const to = normalizeDate(extractField(text, VALID_TO_KEY))

  if (!from || !to) {
    const all = [...text.matchAll(/(\d{4})[.\-/年](\d{1,2})[.\-/月](\d{1,2})/g)].map(
      (m) => normalizeDate(m[0]),
    )
    if (all.length >= 2) {
      return { validFrom: all[0], validTo: all[all.length - 1] }
    }
    if (all.length === 1) {
      return { validFrom: all[0], validTo: all[0] }
    }
  }

  return { validFrom: from, validTo: to }
}

function parseBlock(block: string): ParsedQualification | null {
  const text = block.trim()
  if (!text || text.length < 4) return null

  const name = guessName(text)
  const certNo = guessCertNo(text)
  const { validFrom, validTo } = guessDates(text)

  if (!name) return null

  const fullName = name
  const category = parseCategory(fullName)
  if (!category) return null

  return {
    name: fullName.replace(/(特级|一级|二级|三级|壹级|贰级|叁级)$/, '').trim() || fullName,
    category,
    level: parseLevel(fullName + text),
    certNo: certNo || '',
    issuer: guessIssuer(text) || '—',
    validFrom: validFrom || '',
    validTo: validTo || '',
  }
}

function splitBlocks(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const bySeparator = normalized.split(/\n-{3,}\n|\n={3,}\n|\n(?=\d+[.、]\s*)/)
  if (bySeparator.length > 1) {
    return bySeparator.map((b) => b.replace(/^\d+[.、]\s*/, '').trim()).filter(Boolean)
  }

  const byBlank = normalized.split(/\n{2,}/).filter((b) => b.trim())
  if (byBlank.length > 1) return byBlank

  return [normalized]
}

/** 从粘贴文本或文件内容中识别资质信息，支持多项批量识别 */
export function parseQualificationText(text: string): ParsedQualification[] {
  const blocks = splitBlocks(text)
  const results: ParsedQualification[] = []
  const seen = new Set<string>()

  for (const block of blocks) {
    const parsed = parseBlock(block)
    if (!parsed) continue
    const key = parsed.certNo ? `${parsed.certNo}|${parsed.name}` : parsed.name
    if (seen.has(key)) continue
    seen.add(key)
    results.push(parsed)
  }

  return results
}
