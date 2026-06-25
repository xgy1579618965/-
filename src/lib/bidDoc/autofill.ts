import type { BidNotice, CompanyProfile, CompanyQualification } from '@/types'
import type { BidDocProject, BidDocSection } from '@/types/bidDocument'
import { formatBudget } from '@/lib/matching'
import { resolveBidOpenDate } from '@/lib/bidDates'

function sectionContentMap(
  bid: BidNotice | undefined,
  company: CompanyProfile,
  qualifications: CompanyQualification[],
): Record<string, string> {
  const openDate = bid ? resolveBidOpenDate(bid) ?? bid.bidOpenTime ?? '—' : '—'
  const projectName = bid?.title ?? '（项目名称）'
  const tenderer = bid?.publisher ?? '（招标人）'
  const today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const mainQual = qualifications.find((q) => q.category === '施工总承包') ?? qualifications[0]
  const qualLines = qualifications
    .map((q) => `${q.name} ${q.level}（证书编号：${q.certNo}，有效期至 ${q.validTo}）`)
    .join('\n')

  return {
    投标函: `致：${tenderer}

1. 我方已仔细研究了 ${projectName} 招标文件的全部内容，愿意按招标文件要求完成上述工程的施工、竣工并移交，工程质量达到招标文件规定标准。

2. 我方承诺在投标有效期内不修改、撤销投标文件。

3. 随同本投标函提交投标保证金一份。

4. 如我方中标，我方承诺在收到中标通知书后，在中标通知书规定的期限内与你方签订合同。

5. 我方在此声明，所递交的投标文件及有关资料内容完整、真实和准确。

投 标 人：${company.name}（盖单位章）
法定代表人或其委托代理人：________（签字）
日    期：${today}`,

    法定代表人身份证明: `${company.name}：

兹证明 ${company.legalPerson ?? '________'} 系我单位法定代表人，身份证号：________________。

特此证明。

单位名称：${company.name}（盖单位章）
日    期：${today}`,

    授权委托书: `本人 ${company.legalPerson ?? '________'} 系 ${company.name} 的法定代表人，现委托 ${company.contact} 为我方代理人。代理人根据授权，以我方名义签署、递交 ${projectName} 投标文件及处理有关事宜，其法律后果由我方承担。

委托期限：自本委托书签署之日起至投标有效期结束。

投 标 人：${company.name}（盖单位章）
法定代表人：________（签字）
委托代理人：________（签字）
日    期：${today}
联系电话：${company.phone}`,

    投标保证金: `项目名称：${projectName}
招标人：${tenderer}
投标人：${company.name}
统一社会信用代码：${company.creditCode}

我方已按招标文件要求提交投标保证金，详见附件。`,

    营业执照: `投标人名称：${company.name}
统一社会信用代码：${company.creditCode}
注册地址：${company.address ?? '—'}
法定代表人：${company.legalPerson ?? '—'}

（请导入营业执照扫描件）`,

    资质证书: `投标人：${company.name}

企业资质情况：
${qualLines || '请在资质中心同步企业资质。'}

${mainQual ? `主项资质：${mainQual.name} ${mainQual.level}，证书编号 ${mainQual.certNo}，有效期至 ${mainQual.validTo}。` : ''}`,

    安全生产许可证: `投标人：${company.name}

（请导入安全生产许可证扫描件）`,

    项目经理资格证明: `拟派项目经理：________
注册专业：________
注册证书编号：________
安全生产考核合格证书（B证）编号：________`,

    工程概况: `1. 工程名称：${projectName}
2. 建设地点：${bid ? `${bid.region}${bid.district ?? ''}` : '—'}
3. 招标人：${tenderer}
4. 工程类型：${bid?.projectType ?? '—'}
5. 招标控制价：${bid ? formatBudget(bid.budget) : '—'}
6. 计划开标时间：${openDate}
7. 资质要求：${bid?.qualificationRequirements.map((r) => `${r.name}${r.level ? ` ${r.level}` : ''}`).join('；') || '见招标文件'}`,

    施工部署: `1. 质量目标：达到国家现行工程施工质量验收规范合格标准。
2. 安全目标：杜绝重大安全事故。
3. 工期目标：按招标文件要求，确保 ${openDate !== '—' ? `${openDate} 前竣工` : '按期完成'}。`,

    主要施工方法: `（根据 ${projectName} 工程特点，分部位、分工序阐述主要施工方法与工艺流程。）`,

    质量保证措施: `1. 建立质量管理体系，项目经理为第一责任人。
2. 严格执行材料进场检验制度。
3. 做好隐蔽工程验收记录。`,

    安全文明施工措施: `1. 建立安全生产责任制，配备专职安全员。
2. 进场人员三级安全教育。
3. 文明施工：围挡、冲洗、降尘、垃圾分类。`,

    工期保障措施: `1. 编制详细施工进度计划。
2. 合理配置人力、材料、机械设备。
3. 关键线路工序重点监控。`,

    项目管理机构: `| 职务 | 姓名 | 职称 | 执业资格 | 备注 |
|------|------|------|----------|------|
| 项目经理 | | | 建造师 | |
| 技术负责人 | | | | |`,

    拟投入的主要施工机械设备: `| 序号 | 设备名称 | 型号规格 | 数量 | 备注 |
|------|----------|----------|------|------|
| 1 | | | | |`,

    劳动力安排计划: `| 工种 | 各施工阶段投入人数 |
|------|-------------------|
| 合计 | |`,

    类似工程业绩: `| 项目名称 | 发包人 | 合同价格 | 开竣工日期 | 工程质量 |
|----------|--------|----------|------------|----------|
| | | | | |`,

    投标报价说明: `项目名称：${projectName}
投标人：${company.name}

本报价已包含完成招标文件规定全部工作内容所需费用。`,

    工程量清单报价: `（请导入工程量清单报价 Excel 或造价软件导出文件）

项目名称：${projectName}`,
  }
}

function matchSectionKey(title: string): string | null {
  const keys = [
    '投标函',
    '法定代表人身份证明',
    '授权委托书',
    '投标保证金',
    '营业执照',
    '资质证书',
    '安全生产许可证',
    '项目经理资格证明',
    '工程概况',
    '施工部署',
    '主要施工方法',
    '质量保证措施',
    '安全文明施工措施',
    '工期保障措施',
    '项目管理机构',
    '拟投入的主要施工机械设备',
    '劳动力安排计划',
    '类似工程业绩',
    '投标报价说明',
    '工程量清单报价',
  ]
  for (const key of keys) {
    if (title.includes(key)) return key
  }
  return null
}

export function autofillBidDocumentSections(
  sections: BidDocSection[],
  bid: BidNotice | undefined,
  company: CompanyProfile,
  qualifications: CompanyQualification[],
): BidDocSection[] {
  const contentMap = sectionContentMap(bid, company, qualifications)
  return sections.map((sec) => {
    const key = matchSectionKey(sec.title)
    if (!key || sec.content.trim()) return sec
    const content = contentMap[key]
    if (!content) return sec
    return { ...sec, content }
  })
}

export function createProjectMetaFromBid(bid: BidNotice) {
  return {
    bidId: bid.id,
    bidTitle: bid.title,
    projectName: bid.title,
    tenderer: bid.publisher,
    region: bid.region,
    bidOpenDate: resolveBidOpenDate(bid) ?? undefined,
  }
}

export function touchProject(project: BidDocProject): BidDocProject {
  const now = new Date().toISOString()
  return { ...project, updatedAt: now, lastOpenedAt: now }
}
