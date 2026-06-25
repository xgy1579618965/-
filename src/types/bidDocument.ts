/** 标书制作（仿新点福建版）数据模型 */

export type BidDocVolume = '商务标' | '技术标' | '经济标'

export type BidDocAttachmentType = 'word' | 'pdf' | 'image' | 'cad' | 'excel' | 'other'

export interface BidDocAttachment {
  id: string
  fileName: string
  fileType: BidDocAttachmentType
  mimeType: string
  size: number
  uploadedAt: string
  /** 本地预览（图片）或下载标识 */
  dataUrl?: string
}

export interface BidDocSection {
  id: string
  title: string
  level: number
  parentId: string | null
  order: number
  volume: BidDocVolume
  content: string
  /** NDCF 导入的 HTML 表单正文（开标一览表等） */
  contentHtml?: string
  /** 正文类型（按 NDCF DisplayType 区分展示方式） */
  contentKind?:
    | 'text'
    | 'html'
    | 'word-template'
    | 'scan-upload'
    | 'scan-folder'
    | 'bill-quantity'
  /** 新点 DisplayType 原始值 */
  displayType?: string
  attachments: BidDocAttachment[]
  required: boolean
}

export type BidDocProjectStatus = 'draft' | 'checked' | 'ready' | 'submitted'

export type BidDocCheckSeverity = 'error' | 'warning' | 'info'

export interface BidDocCheckItem {
  id: string
  severity: BidDocCheckSeverity
  sectionId?: string
  title: string
  message: string
}

export interface BidDocCheckReport {
  checkedAt: string
  passed: boolean
  totalSections: number
  filledSections: number
  emptyRequired: number
  estimatedPages: number
  items: BidDocCheckItem[]
}

/** 导入的 NDCF/NDZF 招标文件元数据 */
export interface EpointTenderMeta {
  sourceFileName: string
  fileKind: 'NDCF' | 'NDTF' | 'NNDTF'
  projectName?: string
  tenderProjectCode?: string
  tenderer?: string
  region?: string
  importedAt: string
  packageDigest?: string
}

export interface BidDocProject {
  id: string
  bidId?: string
  bidTitle: string
  projectName: string
  tenderer: string
  region: string
  bidOpenDate?: string
  /** 关联的 NDCF 招标文件信息 */
  tenderMeta?: EpointTenderMeta
  status: BidDocProjectStatus
  sections: BidDocSection[]
  checkReport?: BidDocCheckReport
  createdAt: string
  updatedAt: string
  lastOpenedAt: string
}
