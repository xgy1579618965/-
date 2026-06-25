import type {
  BidNotice,
  CompanyQualification,
  MatchDetail,
  MatchLevel,
  MatchLevelFilter,
  QualificationRequirement,
} from '@/types'
import { filterBidQualificationRequirements, QUALIFICATION_LEVEL_ORDER } from '@/types'
function isQualificationValid(q: CompanyQualification): boolean {
  if (q.status === 'expired') return false
  return new Date(q.validTo) >= new Date()
}

function findMatchingQualification(
  req: QualificationRequirement,
  qualifications: CompanyQualification[],
): CompanyQualification | undefined {
  return qualifications.find((q) => {
    const nameMatch =
      q.name === req.name ||
      q.name.includes(req.name) ||
      req.name.includes(q.name)

    if (!nameMatch) return false
    if (q.category !== req.category) return false

    if (req.level && req.level !== '—') {
      const reqLevel = QUALIFICATION_LEVEL_ORDER[req.level] ?? 0
      const companyLevel = QUALIFICATION_LEVEL_ORDER[q.level] ?? 0
      return companyLevel >= reqLevel
    }

    return true
  })
}

export function matchBidToQualifications(
  bid: BidNotice,
  qualifications: CompanyQualification[],
): { score: number; details: MatchDetail[] } {
  const requirements = filterBidQualificationRequirements(bid.qualificationRequirements)
  if (requirements.length === 0) {
    return { score: 0, details: [] }
  }

  const details: MatchDetail[] = requirements.map((req) => {
    const match = findMatchingQualification(req, qualifications)
    const valid = match ? isQualificationValid(match) : false
    const satisfied = !!match && valid

    return {
      requirement: req,
      satisfied,
      companyValue: match
        ? `${match.level}${valid ? '' : '（已过期）'}`
        : '无',
      note:
        match && !valid
          ? '资质已过期，请及时续期'
          : !match
            ? `缺少：${req.name}${req.level ? ` ${req.level}` : ''}`
            : undefined,
    }
  })

  const requiredItems = details.filter((d) => d.requirement.required)
  const items = requiredItems.length > 0 ? requiredItems : details
  const satisfiedCount = items.filter((d) => d.satisfied).length
  const score = Math.round((satisfiedCount / items.length) * 100)

  return { score, details }
}

export function enrichBidWithMatch(
  bid: BidNotice,
  qualifications: CompanyQualification[],
): BidNotice {
  const filteredBid = {
    ...bid,
    qualificationRequirements: filterBidQualificationRequirements(bid.qualificationRequirements),
  }
  const { score, details } = matchBidToQualifications(filteredBid, qualifications)
  return { ...filteredBid, matchScore: score, matchDetails: details }
}

/** 批量写入匹配度（不改变列表顺序） */
export function applyBidMatches(
  bids: BidNotice[],
  qualifications: CompanyQualification[],
): BidNotice[] {
  return bids.map((bid) => enrichBidWithMatch(bid, qualifications))
}

export function enrichAllBids(
  bids: BidNotice[],
  qualifications: CompanyQualification[],
): BidNotice[] {
  return bids
    .map((bid) => enrichBidWithMatch(bid, qualifications))
    .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))
}

export function getMatchLevel(score: number): MatchLevel {
  if (score >= 85) return 'high'
  if (score >= 60) return 'mid'
  return 'low'
}

export function bidMatchesLevelFilter(score: number, filter: MatchLevelFilter): boolean {
  if (filter === 'all') return true
  return getMatchLevel(score) === filter
}

export const MATCH_LEVEL_FILTER_LABELS: Record<MatchLevelFilter, string> = {
  all: '全部',
  high: '高匹配 ≥85%',
  mid: '中匹配 60–84%',
  low: '低匹配 <60%',
}

export function getMatchLabel(score: number): string {
  const level = getMatchLevel(score)
  if (level === 'high') return '高匹配'
  if (level === 'mid') return '中匹配'
  return '低匹配'
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
}

export function formatBudget(wan: number | undefined): string {
  if (wan == null) return '—'
  if (wan >= 10000) return `${(wan / 10000).toFixed(1)} 亿`
  return `${wan.toLocaleString()} 万`
}
