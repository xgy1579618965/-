import type { BidNotice } from '@/types'

export const mockBids: BidNotice[] = [
  {
    id: 'bid-001',
    title: '福州市某医院改扩建工程施工总承包',
    region: '福州',
    district: '鼓楼区',
    projectType: '房建',
    budget: 12000,
    qualificationRequirements: [
      { name: '建筑工程施工总承包', category: '施工总承包', level: '一级', required: true },
    ],
    publisher: '福州市卫生健康委员会',
    agency: '福建省招标采购集团',
    publishDate: '2026-06-14',
    bidDeadline: '2026-06-24',
    source: '福建省公共资源交易电子公共服务平台',
    sourceUrl: 'https://ggzyfw.fujian.gov.cn',
    performanceRequirement: '近 5 年完成过单项合同额 ≥8000 万元的类似业绩',
    content: `招标公告

一、招标条件
本项目福州市某医院改扩建工程已由福州市发展和改革委员会批准建设，项目业主为福州市卫生健康委员会，建设资金来自财政拨款，项目出资比例为 100%，招标人为福州市卫生健康委员会。

二、项目概况
建设地点：福州市鼓楼区。建设规模：总建筑面积约 85000 平方米。计划工期：730 日历天。

三、投标人资格要求
1. 具有有效的建筑工程施工总承包一级及以上资质；
2. 具有有效的安全生产许可证；
3. 拟派项目经理须具备建筑工程专业一级注册建造师执业资格；
4. 近 5 年承担过单项合同额 8000 万元以上的类似公共建筑工程业绩。`,
  },
  {
    id: 'bid-002',
    title: '厦门市轨道交通配套市政工程施工',
    region: '厦门',
    district: '集美区',
    projectType: '市政',
    budget: 8600,
    qualificationRequirements: [
      { name: '市政公用工程施工总承包', category: '施工总承包', level: '二级', required: true },
    ],
    publisher: '厦门轨道交通集团有限公司',
    agency: '厦门市政府采购中心',
    publishDate: '2026-06-13',
    bidDeadline: '2026-06-28',
    source: '厦门市政府采购网',
    sourceUrl: 'https://cz.xm.gov.cn',
    content: `招标公告

项目名称：厦门市轨道交通配套市政工程施工
建设地点：厦门市集美区。投标人须具备市政公用工程施工总承包二级及以上资质及有效安全生产许可证。`,
  },
  {
    id: 'bid-003',
    title: '泉州市某产业园区标准厂房建设项目',
    region: '泉州',
    district: '晋江市',
    projectType: '房建',
    budget: 4200,
    qualificationRequirements: [
      { name: '建筑工程施工总承包', category: '施工总承包', level: '二级', required: true },
    ],
    publisher: '晋江产业园区开发投资有限公司',
    publishDate: '2026-06-12',
    bidDeadline: '2026-06-22',
    source: '泉州市公共资源交易网',
    sourceUrl: 'https://ggzy.quanzhou.gov.cn',
    content: '建设标准厂房 3 栋，总建筑面积约 32000 平方米。资质要求：建筑工程施工总承包二级及以上。',
  },
  {
    id: 'bid-004',
    title: '漳州市城市道路改造及排水工程',
    region: '漳州',
    district: '芗城区',
    projectType: '市政',
    budget: 3100,
    qualificationRequirements: [
      { name: '市政公用工程施工总承包', category: '施工总承包', level: '二级', required: true },
    ],
    publisher: '漳州市住房和城乡建设局',
    publishDate: '2026-06-11',
    bidDeadline: '2026-07-02',
    source: '漳州市公共资源交易中心',
    sourceUrl: 'https://ggzy.zhangzhou.gov.cn',
    content: '道路改造长度约 5.2 公里，同步实施雨污分流排水工程。资质要求：市政公用工程施工总承包二级及以上。',
  },
  {
    id: 'bid-005',
    title: '三明市水利枢纽除险加固工程',
    region: '三明',
    projectType: '水利',
    budget: 5800,
    qualificationRequirements: [
      { name: '水利水电工程施工总承包', category: '施工总承包', level: '二级', required: true },
    ],
    publisher: '三明市水利局',
    publishDate: '2026-06-10',
    bidDeadline: '2026-07-10',
    source: '三明市公共资源交易网',
    sourceUrl: 'https://ggzy.sm.gov.cn',
    content: '对现有水利枢纽进行除险加固，包括大坝防渗、溢洪道改造等。资质要求：水利水电工程施工总承包二级及以上。',
  },
  {
    id: 'bid-006',
    title: '莆田市学校综合楼及运动场改造工程',
    region: '莆田',
    district: '城厢区',
    projectType: '房建',
    budget: 2800,
    qualificationRequirements: [
      { name: '建筑工程施工总承包', category: '施工总承包', level: '二级', required: true },
    ],
    publisher: '莆田市教育局',
    publishDate: '2026-06-15',
    bidDeadline: '2026-06-26',
    source: '莆田市公共资源交易中心',
    sourceUrl: 'https://ggzy.pt.gov.cn',
    content: '综合楼改造面积约 12000 平方米，新建塑胶运动场。资质要求：建筑工程施工总承包二级及以上。',
  },
  {
    id: 'bid-007',
    title: '龙岩市高速公路连接线桥梁工程',
    region: '龙岩',
    projectType: '公路',
    budget: 9500,
    qualificationRequirements: [
      { name: '公路工程施工总承包', category: '施工总承包', level: '一级', required: true },
    ],
    publisher: '龙岩市交通运输局',
    publishDate: '2026-06-09',
    bidDeadline: '2026-07-05',
    source: '龙岩市公共资源交易网',
    sourceUrl: 'https://ggzy.longyan.gov.cn',
    content: '新建桥梁 2 座，总长约 1.8 公里。资质要求：公路工程施工总承包一级及以上。',
  },
  {
    id: 'bid-008',
    title: '南平市政务中心装修装饰工程',
    region: '南平',
    projectType: '装修装饰',
    budget: 1500,
    qualificationRequirements: [
      { name: '建筑装修装饰工程专业承包', category: '专业承包', level: '一级', required: true },
    ],
    publisher: '南平市机关事务管理局',
    publishDate: '2026-06-14',
    bidDeadline: '2026-06-30',
    source: '南平市公共资源交易中心',
    sourceUrl: 'https://ggzy.np.gov.cn',
    content: '政务中心内部装修装饰，面积约 8000 平方米。资质要求：建筑装修装饰工程专业承包一级。',
  },
  {
    id: 'bid-009',
    title: '宁德市沿海防潮堤加固工程',
    region: '宁德',
    projectType: '水利',
    budget: 4600,
    qualificationRequirements: [
      { name: '水利水电工程施工总承包', category: '施工总承包', level: '三级', required: true },
    ],
    publisher: '宁德市海洋与渔业局',
    publishDate: '2026-06-08',
    bidDeadline: '2026-07-08',
    source: '宁德市公共资源交易网',
    sourceUrl: 'https://ggzy.nd.gov.cn',
    content: '沿海防潮堤加固长度约 3.5 公里。资质要求：水利水电工程施工总承包三级及以上。',
  },
  {
    id: 'bid-010',
    title: '福州市地铁站点钢结构工程',
    region: '福州',
    district: '仓山区',
    projectType: '钢结构',
    budget: 3200,
    qualificationRequirements: [
      { name: '钢结构工程专业承包', category: '专业承包', level: '二级', required: true },
    ],
    publisher: '福州地铁集团有限公司',
    publishDate: '2026-06-16',
    bidDeadline: '2026-07-01',
    source: '福建省公共资源交易电子公共服务平台',
    sourceUrl: 'https://ggzyfw.fujian.gov.cn',
    content: '地铁站点钢结构制作与安装，总吨位约 4500 吨。资质要求：钢结构工程专业承包二级及以上。',
  },
]
