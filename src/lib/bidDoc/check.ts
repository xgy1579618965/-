import type { BidNotice, CompanyQualification } from '@/types'
import type { BidDocCheckItem, BidDocCheckReport, BidDocSection } from '@/types/bidDocument'

function isSectionFilled(section: BidDocSection): boolean {
  return section.content.trim().length > 0 || section.attachments.length > 0
}

function estimatePages(sections: BidDocSection[]): number {
  let chars = 0
  for (const sec of sections) {
    chars += sec.content.length
    chars += sec.attachments.length * 1200
  }
  return Math.max(1, Math.ceil(chars / 1800))
}

export function runBidDocumentCheck(
  sections: BidDocSection[],
  bid?: BidNotice,
  qualifications: CompanyQualification[] = [],
): BidDocCheckReport {
  const items: BidDocCheckItem[] = []
  const requiredSections = sections.filter((s) => s.required)
  const emptyRequired = requiredSections.filter((s) => !isSectionFilled(s))

  for (const sec of emptyRequired) {
    items.push({
      id: `empty-${sec.id}`,
      severity: 'error',
      sectionId: sec.id,
      title: '目录节点未对应内容',
      message: `「${sec.title}」为必填节点，尚未填写正文或导入附件。`,
    })
  }

  if (bid?.qualificationRequirements.length) {
    for (const req of bid.qualificationRequirements) {
      if (!req.required) continue
      const hasQual = qualifications.some(
        (q) => q.name.includes(req.name.slice(0, 4)) || req.name.includes(q.name.slice(0, 4)),
      )
      if (!hasQual) {
        items.push({
          id: `qual-${req.name}`,
          severity: 'warning',
          title: '资格审查响应',
          message: `招标要求「${req.name}${req.level ? ` ${req.level}` : ''}」，企业资质库中未找到对应项。`,
        })
      }
    }
  }

  const bidLetter = sections.find((s) => s.title.includes('投标函'))
  if (bidLetter?.content && !/盖单位章|盖章/.test(bidLetter.content)) {
    items.push({
      id: 'bid-letter-seal',
      severity: 'warning',
      sectionId: bidLetter.id,
      title: '签章提醒',
      message: '导出后请完成电子签章（单位公章、法人章）。',
    })
  }

  const filledSections = sections.filter(isSectionFilled).length
  const errors = items.filter((i) => i.severity === 'error').length

  return {
    checkedAt: new Date().toISOString(),
    passed: errors === 0,
    totalSections: sections.length,
    filledSections,
    emptyRequired: emptyRequired.length,
    estimatedPages: estimatePages(sections),
    items,
  }
}
