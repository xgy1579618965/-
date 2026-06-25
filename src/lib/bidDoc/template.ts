import type { BidDocSection, BidDocVolume } from '@/types/bidDocument'

interface TemplateNode {
  title: string
  level: number
  volume: BidDocVolume
  required?: boolean
  children?: TemplateNode[]
}

/** 福建省房建/市政工程投标标准目录（对标新点制作软件默认结构） */
const FUJIAN_TEMPLATE: TemplateNode[] = [
  {
    title: '第一分册 商务标',
    level: 1,
    volume: '商务标',
    children: [
      { title: '一、投标函', level: 2, volume: '商务标', required: true },
      { title: '二、法定代表人身份证明', level: 2, volume: '商务标', required: true },
      { title: '三、授权委托书', level: 2, volume: '商务标', required: true },
      { title: '四、投标保证金', level: 2, volume: '商务标', required: true },
      {
        title: '五、资格审查资料',
        level: 2,
        volume: '商务标',
        required: true,
        children: [
          { title: '5.1 营业执照', level: 3, volume: '商务标', required: true },
          { title: '5.2 资质证书', level: 3, volume: '商务标', required: true },
          { title: '5.3 安全生产许可证', level: 3, volume: '商务标', required: true },
          { title: '5.4 项目经理资格证明', level: 3, volume: '商务标', required: true },
          { title: '5.5 其他资格审查材料', level: 3, volume: '商务标' },
        ],
      },
      { title: '六、联合体协议书', level: 2, volume: '商务标' },
      { title: '七、其他商务资料', level: 2, volume: '商务标' },
    ],
  },
  {
    title: '第二分册 技术标',
    level: 1,
    volume: '技术标',
    children: [
      {
        title: '一、施工组织设计',
        level: 2,
        volume: '技术标',
        required: true,
        children: [
          { title: '1.1 工程概况', level: 3, volume: '技术标', required: true },
          { title: '1.2 施工部署', level: 3, volume: '技术标', required: true },
          { title: '1.3 主要施工方法', level: 3, volume: '技术标', required: true },
          { title: '1.4 质量保证措施', level: 3, volume: '技术标', required: true },
          { title: '1.5 安全文明施工措施', level: 3, volume: '技术标', required: true },
          { title: '1.6 工期保障措施', level: 3, volume: '技术标', required: true },
          { title: '1.7 环境保护措施', level: 3, volume: '技术标' },
        ],
      },
      { title: '二、项目管理机构', level: 2, volume: '技术标', required: true },
      { title: '三、拟投入的主要施工机械设备', level: 2, volume: '技术标', required: true },
      { title: '四、劳动力安排计划', level: 2, volume: '技术标', required: true },
      { title: '五、类似工程业绩', level: 2, volume: '技术标' },
      { title: '六、其他技术资料', level: 2, volume: '技术标' },
    ],
  },
  {
    title: '第三分册 经济标',
    level: 1,
    volume: '经济标',
    children: [
      { title: '一、投标报价说明', level: 2, volume: '经济标', required: true },
      { title: '二、工程量清单报价', level: 2, volume: '经济标', required: true },
      { title: '三、其他经济资料', level: 2, volume: '经济标' },
    ],
  },
]

function flattenTemplate(
  nodes: TemplateNode[],
  parentId: string | null,
  orderStart: number,
): { sections: BidDocSection[]; nextOrder: number } {
  const sections: BidDocSection[] = []
  let order = orderStart

  for (const node of nodes) {
    const id = `sec-${crypto.randomUUID().slice(0, 8)}`
    sections.push({
      id,
      title: node.title,
      level: node.level,
      parentId,
      order: order++,
      volume: node.volume,
      content: '',
      attachments: [],
      required: node.required ?? false,
    })
    if (node.children?.length) {
      const child = flattenTemplate(node.children, id, order)
      sections.push(...child.sections)
      order = child.nextOrder
    }
  }

  return { sections, nextOrder: order }
}

export function createDefaultSections(): BidDocSection[] {
  return flattenTemplate(FUJIAN_TEMPLATE, null, 0).sections
}

export function detectVolumeFromTitle(title: string): BidDocVolume {
  if (/经济|报价|清单/.test(title)) return '经济标'
  if (/施工组织|技术|项目管理|机械|劳动力|业绩/.test(title)) return '技术标'
  return '商务标'
}
