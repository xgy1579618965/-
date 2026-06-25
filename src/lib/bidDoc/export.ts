import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  PageBreak,
  AlignmentType,
} from 'docx'
import { saveAs } from 'file-saver'
import type { BidDocProject, BidDocSection } from '@/types/bidDocument'

function headingLevel(level: number): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  if (level === 1) return HeadingLevel.HEADING_1
  if (level === 2) return HeadingLevel.HEADING_2
  return HeadingLevel.HEADING_3
}

function sectionParagraphs(section: BidDocSection): Paragraph[] {
  const paras: Paragraph[] = [
    new Paragraph({
      text: section.title,
      heading: headingLevel(section.level),
      spacing: { before: 240, after: 120 },
    }),
  ]

  if (section.content.trim()) {
    for (const line of section.content.split(/\n/)) {
      paras.push(
        new Paragraph({
          children: [new TextRun({ text: line || ' ', size: 24 })],
          spacing: { after: 120 },
        }),
      )
    }
  }

  if (section.attachments.length > 0) {
    paras.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `【附件】${section.attachments.map((a) => a.fileName).join('、')}`,
            italics: true,
            size: 22,
            color: '666666',
          }),
        ],
      }),
    )
  }

  return paras
}

export async function exportBidDocumentDocx(project: BidDocProject): Promise<void> {
  const sorted = [...project.sections].sort((a, b) => a.order - b.order)
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [new TextRun({ text: '投标文件', bold: true, size: 44 })],
    }),
  ]

  let lastVolume = ''
  for (const sec of sorted) {
    if (sec.volume !== lastVolume && sec.level === 1) {
      if (lastVolume) children.push(new Paragraph({ children: [new PageBreak()] }))
      lastVolume = sec.volume
    }
    children.push(...sectionParagraphs(sec))
  }

  const doc = new Document({
    creator: '闽建标讯 · 标书制作',
    title: project.projectName,
    sections: [{ properties: {}, children }],
  })

  const blob = await Packer.toBlob(doc)
  const safeName = project.projectName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40)
  saveAs(blob, `${safeName}_投标文件.docx`)
}

export function exportBidDocumentHtml(project: BidDocProject): void {
  const sorted = [...project.sections].sort((a, b) => a.order - b.order)
  const body = sorted
    .map((sec) => {
      const tag = sec.level === 1 ? 'h1' : sec.level === 2 ? 'h2' : 'h3'
      const content = sec.content
        .split(/\n/)
        .map((l) => `<p>${l.replace(/</g, '&lt;')}</p>`)
        .join('')
      const att =
        sec.attachments.length > 0
          ? `<p><em>附件：${sec.attachments.map((a) => a.fileName).join('、')}</em></p>`
          : ''
      return `<${tag}>${sec.title}</${tag}>${content}${att}`
    })
    .join('\n')

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${project.projectName}</title>
<style>body{font-family:SimSun,serif;max-width:800px;margin:2em auto;line-height:1.8}h1{text-align:center}h2{margin-top:1.5em}p{text-indent:2em;margin:0.5em 0}</style>
</head><body><h1>投标文件</h1><p>项目：${project.projectName}</p><p>招标人：${project.tenderer}</p><hr/>${body}</body></html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  saveAs(blob, `${project.projectName.slice(0, 30)}_预览.html`)
}
