import mammoth from 'mammoth'
import type { BidDocSection } from '@/types/bidDocument'
import { detectVolumeFromTitle } from '@/lib/bidDoc/template'

interface ParsedHeading {
  title: string
  level: number
}

function parseHeadingsFromHtml(html: string): ParsedHeading[] {
  const headings: ParsedHeading[] = []
  const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) !== null) {
    const level = Number(match[1])
    const title = match[2].replace(/<[^>]+>/g, '').trim()
    if (title) headings.push({ title, level: Math.min(level, 3) })
  }
  return headings
}

function parseHeadingsFromPlainText(text: string): ParsedHeading[] {
  const lines = text.split(/\r?\n/)
  const headings: ParsedHeading[] = []
  for (const line of lines) {
    const t = line.trim()
    if (!t) continue
    if (/^第[一二三四五六七八九十]+[分册章卷节]/.test(t)) {
      headings.push({ title: t, level: 1 })
    } else if (/^[一二三四五六七八九十]+、/.test(t)) {
      headings.push({ title: t, level: 2 })
    } else if (/^\d+(\.\d+)*\s+\S/.test(t) && t.length < 80) {
      headings.push({ title: t, level: 3 })
    }
  }
  return headings
}

export async function importWordDirectory(file: File): Promise<BidDocSection[]> {
  const arrayBuffer = await file.arrayBuffer()
  const result = await mammoth.convertToHtml({ arrayBuffer })
  let headings = parseHeadingsFromHtml(result.value)
  if (headings.length === 0) {
    const textResult = await mammoth.extractRawText({ arrayBuffer })
    headings = parseHeadingsFromPlainText(textResult.value)
  }
  if (headings.length === 0) {
    throw new Error('未能从 Word 文档中识别目录结构，请使用标题样式（标题1/2/3）或标准章节编号。')
  }

  const sections: BidDocSection[] = []
  const stack: { id: string; level: number }[] = []

  headings.forEach((h, index) => {
    while (stack.length > 0 && stack[stack.length - 1].level >= h.level) {
      stack.pop()
    }
    const parentId = stack.length > 0 ? stack[stack.length - 1].id : null
    const id = `sec-${crypto.randomUUID().slice(0, 8)}`
    sections.push({
      id,
      title: h.title,
      level: h.level,
      parentId,
      order: index,
      volume: detectVolumeFromTitle(h.title),
      content: '',
      attachments: [],
      required: h.level <= 2,
    })
    stack.push({ id, level: h.level })
  })

  return sections
}

export async function importWordContentToSection(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer })
  return result.value.trim()
}
