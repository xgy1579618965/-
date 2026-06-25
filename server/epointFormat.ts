import crypto from 'crypto'
import zlib from 'zlib'
import CFB from 'cfb'
import JSZip from 'jszip'
import WordExtractor from 'word-extractor'
import { XMLParser } from 'fast-xml-parser'
import type { BidDocAttachment, BidDocAttachmentType, BidDocSection, BidDocVolume } from '../src/types/bidDocument.js'
import { detectVolumeFromTitle } from '../src/lib/bidDoc/template.js'
import { htmlToPlainText } from './fileEncoding.js'
import { prepareEpointHtmlForm, type KbFormRow } from './epointHtmlForm.js'

/** 闽建标讯 · 福建新点兼容容器魔数 (EPFJ = EPoint Fujian) */
export const EPOINT_MAGIC = Buffer.from('EPFJND01', 'ascii')

export type EpointFileKind = 'NDCF' | 'NDTF' | 'NNDTF'

export interface EpointTenderMeta {
  sourceFileName: string
  fileKind: EpointFileKind
  projectName?: string
  tenderProjectCode?: string
  tenderer?: string
  region?: string
  importedAt: string
  packageDigest?: string
}

export interface ParsedNdcfResult {
  tenderMeta: EpointTenderMeta
  sections: BidDocSection[]
  projectName: string
  tenderer: string
  region: string
}

export interface BidDocExportInput {
  projectId: string
  projectName: string
  tenderer: string
  region: string
  bidOpenDate?: string
  creditCode?: string
  tenderMeta?: EpointTenderMeta
  sections: BidDocSection[]
}

export interface NdcfDiagnostic {
  fileName: string
  size: number
  magicHex: string
  isOle: boolean
  isZip: boolean
  is7z: boolean
  zipOffsets: number[]
  zlibOffsets: number[]
  xmlHints: string[]
  epointStrings: string[]
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  isArray: (name) =>
    [
      'Chapter',
      'Section',
      'Item',
      'Node',
      'CatalogItem',
      'FileItem',
      'BidFile',
      'MenuItem',
      'TreeNode',
      'FileNode',
      'BidFileItem',
      'TBFileMx',
    ].includes(name),
})

const EPOINT_STRINGS = [
  'ZBProject',
  'TBProject',
  'BidFileCatalog',
  'FileCatalog',
  'Epoint',
  'BidProject',
  'Catalog',
  '投标',
  '招标',
]

function deriveEncryptionKey(creditCode: string, projectId: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`minjian-bid-ndTF:${creditCode}:${projectId}`)
    .digest()
}

function encryptPayload(payload: Buffer, key: Buffer): Buffer {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, encrypted])
}

function decryptPayload(payload: Buffer, key: Buffer): Buffer {
  const iv = payload.subarray(0, 12)
  const tag = payload.subarray(12, 28)
  const data = payload.subarray(28)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()])
}

function normalizeTitle(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object' && '#text' in (value as object)) {
    return String((value as { '#text': string })['#text']).trim()
  }
  return ''
}

function mapVolume(raw?: string): BidDocVolume {
  if (!raw) return '商务标'
  if (/技术|施工组织|项目管理/.test(raw)) return '技术标'
  if (/经济|报价|清单/.test(raw)) return '经济标'
  return detectVolumeFromTitle(raw)
}

function isZipBuffer(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b
}

function isOleBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0
  )
}

function is7zBuffer(buf: Buffer): boolean {
  return buf.length >= 6 && buf.subarray(0, 6).equals(Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]))
}

function findAllOffsets(buffer: Buffer, needle: Buffer, limit = 32): number[] {
  const offsets: number[] = []
  let idx = 0
  while (offsets.length < limit) {
    const found = buffer.indexOf(needle, idx)
    if (found < 0) break
    offsets.push(found)
    idx = found + 1
  }
  return offsets
}

export function diagnoseNdcfBuffer(buffer: Buffer, fileName: string): NdcfDiagnostic {
  const scanLen = Math.min(buffer.length, 2_000_000)
  const scan = buffer.subarray(0, scanLen)
  const xmlHints: string[] = []
  for (const tag of ['ZBProject', 'TBProject', 'BidFileCatalog', 'FileCatalog', 'Catalog', 'DYFile', 'PBZB', 'XiangMuInfo', 'TBFileMx']) {
    if (scan.includes(Buffer.from(tag, 'utf-8'))) xmlHints.push(tag)
    const utf16 = Buffer.from(tag, 'utf16le')
    if (scan.includes(utf16)) xmlHints.push(`${tag}(UTF-16)`)
  }
  const epointStrings = EPOINT_STRINGS.filter(
    (s) => scan.includes(Buffer.from(s, 'utf-8')) || scan.includes(Buffer.from(s, 'utf16le')),
  )
  return {
    fileName,
    size: buffer.length,
    magicHex: buffer.subarray(0, Math.min(16, buffer.length)).toString('hex'),
    isOle: isOleBuffer(buffer),
    isZip: isZipBuffer(buffer),
    is7z: is7zBuffer(buffer),
    zipOffsets: findAllOffsets(scan, Buffer.from('PK\x03\x04')),
    zlibOffsets: findAllOffsets(scan, Buffer.from([0x78, 0x9c])).concat(
      findAllOffsets(scan, Buffer.from([0x78, 0x01])),
    ),
    xmlHints,
    epointStrings,
  }
}

function extractXmlFromUtf8(buffer: Buffer): string | null {
  const text = buffer.toString('utf-8', 0, Math.min(buffer.length, 4_000_000))
  const patterns = [
    /<(ZBProject|TBProject|BidProject|BidFileCatalog)[\s\S]*?<\/\1>/i,
    /<(ZBProject|TBProject|BidProject)[\s\S]*$/i,
  ]
  for (const re of patterns) {
    const match = text.match(re)
    if (match?.[0] && match[0].length > 80) return match[0]
  }
  return null
}

function extractXmlFromUtf16(buffer: Buffer): string | null {
  const tags = ['ZBProject', 'TBProject', 'BidProject', 'BidFileCatalog', 'FileCatalog']
  for (const tag of tags) {
    const open = Buffer.from(`<${tag}`, 'utf16le')
    const idx = buffer.indexOf(open)
    if (idx < 0) continue
    const slice = buffer.subarray(idx, Math.min(buffer.length, idx + 2_000_000))
    try {
      const text = slice.toString('utf16le')
      const close = `</${tag}>`
      const end = text.indexOf(close)
      if (end > 0) return text.slice(0, end + close.length)
      if (text.length > 100) return text
    } catch {
      /* ignore */
    }
  }
  return null
}

function sectionsFromFlatItems(doc: Record<string, unknown>): BidDocSection[] {
  const items: Array<Record<string, unknown>> = []
  const collect = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(collect)
      return
    }
    const o = node as Record<string, unknown>
    const name =
      normalizeTitle(o['@_Name']) ||
      normalizeTitle(o['@_Title']) ||
      normalizeTitle(o['@_Text']) ||
      normalizeTitle(o.Name) ||
      normalizeTitle(o.Title)
    if (name && name.length >= 2 && name.length <= 120) {
      items.push(o)
    }
    for (const [k, v] of Object.entries(o)) {
      if (!k.startsWith('@_')) collect(v)
    }
  }
  collect(doc)

  const idMap = new Map<number, string>()
  const sections: BidDocSection[] = []
  let order = 0

  for (const item of items) {
    const title =
      normalizeTitle(item['@_Name']) ||
      normalizeTitle(item['@_Title']) ||
      normalizeTitle(item['@_Text']) ||
      normalizeTitle(item.Name) ||
      normalizeTitle(item.Title)
    if (!title) continue
    if (/^[\d.]+$/.test(title)) continue

    const id = `sec-${crypto.randomUUID().slice(0, 8)}`
    const rawParent =
      item['@_ParentID'] ?? item['@_ParentId'] ?? item['@_PID'] ?? item.ParentID ?? item.ParentId
    const parentNum = rawParent != null ? Number(rawParent) : NaN
    const levelRaw = Number(item['@_Level'] ?? item.Level ?? 2)
    const level = Number.isFinite(levelRaw) && levelRaw > 0 ? Math.min(levelRaw, 4) : 2

    let parentId: string | null = null
    if (Number.isFinite(parentNum) && parentNum > 0 && idMap.has(parentNum)) {
      parentId = idMap.get(parentNum) ?? null
    }

    const volume = mapVolume(String(item['@_Volume'] ?? item.Volume ?? title))
    const required =
      String(item['@_Required'] ?? item['@_MustUpload'] ?? item.Required ?? '0') === '1' ||
      /必填|必须/.test(title)

    sections.push({
      id,
      title,
      level,
      parentId,
      order: order++,
      volume,
      content: '',
      attachments: [],
      required,
    })

    const selfId = Number(item['@_ID'] ?? item['@_Id'] ?? item.ID ?? item.Id)
    if (Number.isFinite(selfId)) idMap.set(selfId, id)
  }

  return sections.filter((s) => !/^[.\s]+$/.test(s.title))
}

function sectionsFromXmlCatalog(xml: string): BidDocSection[] {
  const doc = xmlParser.parse(xml)
  const root = doc.ZBProject ?? doc.TBProject ?? doc.BidProject ?? doc.Project ?? doc
  const catalog =
    root?.BidFileCatalog ??
    root?.FileCatalog ??
    root?.Catalog ??
    root?.BidCatalog ??
    root?.Chapters ??
    root?.BidFileStructure

  const chapters =
    catalog?.Chapter ??
    catalog?.Section ??
    catalog?.Item ??
    catalog?.Node ??
    catalog?.MenuItem ??
    catalog?.TreeNode ??
    []
  const chapterList = Array.isArray(chapters) ? chapters : chapters ? [chapters] : []

  const sections: BidDocSection[] = []
  let order = 0

  const walk = (
    nodes: unknown[],
    parentId: string | null,
    level: number,
    volumeHint: BidDocVolume,
  ) => {
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue
      const n = node as Record<string, unknown>
      const title =
        normalizeTitle(n['@_Name']) ||
        normalizeTitle(n['@_Title']) ||
        normalizeTitle(n['@_Text']) ||
        normalizeTitle(n.Name) ||
        normalizeTitle(n.Title)
      if (!title) continue

      const id = `sec-${crypto.randomUUID().slice(0, 8)}`
      const volume = mapVolume(String(n['@_Volume'] ?? n.Volume ?? volumeHint))
      const required =
        String(n['@_Required'] ?? n.Required ?? '0') === '1' ||
        String(n['@_MustUpload'] ?? '0') === '1'

      sections.push({
        id,
        title,
        level,
        parentId,
        order: order++,
        volume,
        content: '',
        attachments: [],
        required,
      })

      const children =
        n.Section ?? n.Item ?? n.Children ?? n.Child ?? n.SubItem ?? n.FileItem ?? []
      const childList = Array.isArray(children) ? children : children ? [children] : []
      if (childList.length > 0) walk(childList, id, level + 1, volume)
    }
  }

  if (chapterList.length > 0) {
    walk(chapterList, null, 1, '商务标')
  }

  if (sections.length === 0) {
    return sectionsFromFlatItems(doc as Record<string, unknown>)
  }

  return sections
}

async function loadZipPayload(
  buffer: Buffer,
): Promise<{ xml?: string; files: Map<string, Buffer> }> {
  const zip = await JSZip.loadAsync(buffer)
  const files = new Map<string, Buffer>()
  let xml: string | undefined

  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue
    const data = await entry.async('nodebuffer')
    files.set(path.replace(/\\/g, '/'), data)
    const lower = path.toLowerCase()
    if (
      !xml &&
      (lower.endsWith('.xml') ||
        lower.includes('zbproject') ||
        lower.includes('tbproject') ||
        lower.includes('catalog') ||
        lower.includes('project'))
    ) {
      const asText = data.toString('utf-8')
      if (asText.includes('<') && asText.length > 50) xml = asText
    }
  }
  return { xml, files }
}

function extractFromOle(buffer: Buffer): { xml?: string; files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>()
  let xml: string | undefined
  try {
    const cfb = CFB.read(buffer, { type: 'buffer' })
    for (const entry of cfb.FileIndex) {
      if (!entry || entry.type !== 2) continue
      const name = entry.name
      if (!name) continue
      const content = CFB.find(cfb, name)
      if (!content || !(content.content instanceof Buffer)) continue
      const data = content.content as Buffer
      files.set(name, data)
      const lower = name.toLowerCase()
      if (lower.endsWith('.xml') || /catalog|project/i.test(lower)) {
        const text = data.toString('utf-8')
        if (text.includes('<') && text.length > 80) xml = text
      }
      if (!xml) {
        xml = extractXmlFromUtf8(data) ?? extractXmlFromUtf16(data) ?? undefined
      }
    }
  } catch {
    /* ignore */
  }
  return { xml, files }
}

async function tryZlibExtract(buffer: Buffer, offset: number): Promise<Buffer | null> {
  for (const len of [buffer.length - offset, 512_000, 128_000, 32_000]) {
    if (len <= 0) continue
    try {
      return zlib.inflateSync(buffer.subarray(offset, offset + len))
    } catch {
      try {
        return zlib.inflateRawSync(buffer.subarray(offset, offset + len))
      } catch {
        /* next */
      }
    }
  }
  return null
}

function isDyFileXml(buffer: Buffer): boolean {
  const head = buffer.subarray(0, Math.min(2048, buffer.length)).toString('utf-8').replace(/^\uFEFF/, '')
  return head.includes('<DYFile') && (head.includes('DYFileContent') || head.includes('<DYGuid'))
}

function catalogLevel(catalog: string): number {
  if (!catalog || catalog === '-1') return 1
  const parts = catalog.split('.').filter(Boolean)
  return Math.min(Math.max(parts.length, 1), 4)
}

function parentCatalog(catalog: string): string | null {
  if (!catalog || !catalog.includes('.')) return catalog === '1' || catalog === '-1' ? null : '1'
  const parts = catalog.split('.')
  parts.pop()
  return parts.join('.') || null
}

const FUJIAN_AREA_MAP: Record<string, string> = {
  NingDe: '宁德',
  FuZhou: '福州',
  XiaMen: '厦门',
  QuanZhou: '泉州',
  ZhangZhou: '漳州',
  PuTian: '莆田',
  SanMing: '三明',
  NanPing: '南平',
  LongYan: '龙岩',
  PingTan: '平潭',
}

function normalizeRegion(raw: string): string {
  const cleaned = raw.replace(/^DQ/i, '').trim()
  return FUJIAN_AREA_MAP[cleaned] ?? (cleaned || '福建')
}

function mapVolumeFromFileName(name: string, fileLx?: string): BidDocVolume {
  if (/技术|施工组织|项目管理/.test(name)) return '技术标'
  if (/清单|报价|经济|造价/.test(name)) return '经济标'
  if (fileLx === '7') return '技术标'
  if (fileLx === '12' && /商务/.test(name)) return '商务标'
  if (/商务|资格|投标函|开标|扫描|企业|业绩/.test(name)) return '商务标'
  return detectVolumeFromTitle(name)
}

function isHtmlBuffer(buf: Buffer): boolean {
  const head = buf.subarray(0, Math.min(buf.length, 4096)).toString('utf-8').replace(/^\uFEFF/, '')
  return /<!DOCTYPE\s+html|<html[\s>]|<body[\s>]/i.test(head)
}

const wordExtractor = new WordExtractor()

function makeDataAttachment(
  buf: Buffer,
  fileName: string,
  fileType: BidDocAttachmentType,
  mimeType: string,
): BidDocAttachment {
  return {
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    fileName,
    fileType,
    mimeType,
    size: buf.length,
    uploadedAt: new Date().toISOString(),
    dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
  }
}

function resolveContentKind(displayType: string, fileLx: string): BidDocSection['contentKind'] {
  switch (displayType) {
    case '19':
      return 'html'
    case '23':
      return 'scan-folder'
    case '24':
      return 'scan-upload'
    case '25':
      return 'word-template'
    case '3':
      return 'bill-quantity'
    default:
      if (fileLx === '7') return 'word-template'
      return 'text'
  }
}

interface DecodeContext {
  displayType: string
  fileLx: string
  title: string
  kbRows: KbFormRow[]
  projectNo: string
  projectName: string
  zipFiles: Map<string, Buffer>
}

async function decodeFileBase64Content(
  raw: unknown,
  ctx: DecodeContext,
): Promise<{
  text: string
  html?: string
  kind: NonNullable<BidDocSection['contentKind']>
  attachments: BidDocAttachment[]
}> {
  const kind = resolveContentKind(ctx.displayType, ctx.fileLx)
  const attachments: BidDocAttachment[] = []

  if (kind === 'scan-folder') {
    return {
      text: '此节点为扫描件汇总目录，请展开左侧子节点分别上传对应扫描件。',
      kind,
      attachments,
    }
  }

  if (kind === 'bill-quantity') {
    for (const [path, data] of ctx.zipFiles) {
      if (/清单.*\.xml$/i.test(path) || /招标清单/i.test(path)) {
        attachments.push(makeDataAttachment(data, path.split('/').pop() ?? path, 'excel', 'application/xml'))
      }
      if (/工程量清单.*\.pdf$/i.test(path)) {
        attachments.push(makeDataAttachment(data, path.split('/').pop() ?? path, 'pdf', 'application/pdf'))
      }
    }
    return {
      text: '该节点为工程量清单报价。请下载招标清单 XML 原文，在造价软件中编制后导入本系统。',
      kind,
      attachments,
    }
  }

  const text =
    typeof raw === 'string'
      ? raw.trim()
      : raw && typeof raw === 'object' && '#text' in (raw as object)
        ? String((raw as { '#text': string })['#text']).trim()
        : ''

  if (!text || text.length < 4 || text === ' ') {
    if (kind === 'scan-upload') {
      return {
        text: `请上传「${ctx.title}」扫描件（PDF / JPG / PNG），可使用下方「导入附件」。`,
        kind,
        attachments,
      }
    }
    return { text: '', kind: kind === 'text' ? 'text' : kind, attachments }
  }

  try {
    const buf = Buffer.from(text, 'base64')

    if (isOleBuffer(buf)) {
      attachments.push(
        makeDataAttachment(buf, `${ctx.title}.doc`, 'word', 'application/msword'),
      )
      if (kind === 'scan-upload') {
        return {
          text: `请上传「${ctx.title}」扫描件（PDF / JPG / PNG）。已保留新点原文 Word 模板供参考，可下载查看格式要求。`,
          kind,
          attachments,
        }
      }
      try {
        const doc = await wordExtractor.extract(buf)
        const body = doc.getBody()?.trim() ?? ''
        if (body.length > 20) {
          return { text: body.slice(0, 12000), kind: 'word-template', attachments }
        }
      } catch {
        /* ignore */
      }
      return {
        text: `该节点原文为新点 Word 模板（${ctx.title}）。请下载 Word 原文编辑后，通过「导入 Word 正文」回填；或直接在此填写内容。`,
        kind: 'word-template',
        attachments,
      }
    }

    const asUtf8 = buf.toString('utf-8').replace(/^\uFEFF/, '')
    if (isHtmlBuffer(buf)) {
      const prepared = prepareEpointHtmlForm(
        asUtf8,
        ctx.kbRows,
        ctx.projectNo,
        ctx.projectName,
      )
      return {
        text: htmlToPlainText(prepared),
        html: prepared,
        kind: 'html',
        attachments,
      }
    }
    if (asUtf8.includes('<?xml')) return { text: '', kind: 'text', attachments }
    if (/^[\x20-\x7E\u4e00-\u9fff\s\r\n]+$/.test(asUtf8.slice(0, 500))) {
      return { text: asUtf8.slice(0, 8000), kind: 'text', attachments }
    }
    return { text: '', kind: 'text', attachments }
  } catch {
    return { text: '', kind: 'text', attachments }
  }
}

function organizeVolumeSections(sections: BidDocSection[]): BidDocSection[] {
  const root = sections.find((s) => s.parentId === null && s.level === 1)
  if (!root) return sections

  const rootChildren = sections.filter((s) => s.parentId === root.id)
  if (rootChildren.length === 0) return sections

  const usedVolumes = [...new Set(rootChildren.map((c) => c.volume))]
  if (usedVolumes.length <= 1) return sections

  const volumeOrder: BidDocVolume[] = ['商务标', '经济标', '技术标']
  const volumeLabels: Record<BidDocVolume, string> = {
    商务标: '商务标',
    经济标: '经济标',
    技术标: '技术标',
  }

  const subtreeIds = new Set<string>()
  const collectDescendants = (parentId: string) => {
    for (const s of sections) {
      if (s.parentId === parentId && !subtreeIds.has(s.id)) {
        subtreeIds.add(s.id)
        collectDescendants(s.id)
      }
    }
  }
  for (const child of rootChildren) {
    subtreeIds.add(child.id)
    collectDescendants(child.id)
  }

  let order = Math.max(...sections.map((s) => s.order), 0) + 1
  const volumeIds = new Map<BidDocVolume, string>()
  const extra: BidDocSection[] = []

  for (const vol of volumeOrder) {
    if (!usedVolumes.includes(vol)) continue
    const volId = `vol-${crypto.randomUUID().slice(0, 8)}`
    volumeIds.set(vol, volId)
    extra.push({
      id: volId,
      title: volumeLabels[vol],
      level: 2,
      parentId: root.id,
      order: order++,
      volume: vol,
      content: '',
      attachments: [],
      required: true,
    })
  }

  const updated = sections.map((s) => {
    if (!subtreeIds.has(s.id)) return s
    const bumped = { ...s, level: s.level + 1 }
    if (s.parentId === root.id) {
      const volId = volumeIds.get(s.volume)
      if (volId) bumped.parentId = volId
    }
    return bumped
  })

  return [...updated, ...extra].sort((a, b) => a.order - b.order)
}

async function sectionsFromPbzbXml(
  xml: string,
  zipFiles: Map<string, Buffer> = new Map(),
): Promise<{
  sections: BidDocSection[]
  projectName: string
  tenderer: string
  region: string
  tenderProjectCode?: string
}> {
  const clean = xml.replace(/^\uFEFF/, '')
  const doc = xmlParser.parse(clean)
  const info = doc.XiangMuInfo ?? doc.ZBProject ?? doc
  const attrs = info as Record<string, unknown>

  const projectName =
    normalizeTitle(attrs['@_BiaoDuanMC']) ||
    normalizeTitle(attrs['@_XiangMuMC']) ||
    normalizeTitle(info?.ProjectName) ||
    '招标项目'

  const tenderer =
    normalizeTitle(attrs['@_JianSheDW']) ||
    normalizeTitle(attrs['@_TendererName']) ||
    '—'

  const region =
    normalizeRegion(normalizeTitle(attrs['@_AreaName'])) ||
    normalizeTitle(info?.Region) ||
    '福建'

  const tenderProjectCode =
    normalizeTitle(attrs['@_BiaoDuanBM']) ||
    normalizeTitle(attrs['@_XiangMuBM']) ||
    undefined

  const kbRaw = info?.JingJiBiao?.KBInfo?.KBInfoMX
  const kbList = Array.isArray(kbRaw) ? kbRaw : kbRaw ? [kbRaw] : []
  const kbRows: KbFormRow[] = kbList.map((row: Record<string, unknown>) => ({
    label: normalizeTitle(row['@_MC']),
    unit: normalizeTitle(row['@_DW']),
    numeric: String(row['@_Type'] ?? '1') === '0',
  }))

  const zbRaw = info?.BiaoShu?.ZBInfo?.ZBInfoMx
  const zbList = Array.isArray(zbRaw) ? zbRaw : zbRaw ? [zbRaw] : []
  const zbMap = new Map<string, string>()
  for (const z of zbList) {
    if (!z || typeof z !== 'object') continue
    const zn = z as Record<string, unknown>
    zbMap.set(normalizeTitle(zn['@_BookMarkName']), normalizeTitle(zn['@_MarkValue']))
  }
  const zbProjectNo = zbMap.get('FaBaoNo') || tenderProjectCode || ''
  const zbProjectName = zbMap.get('FaBaoName') || projectName

  const tender = info?.BiaoShu?.TBFileTender?.TBFileMx
  const items = Array.isArray(tender) ? tender : tender ? [tender] : []

  const catalogToId = new Map<string, string>()
  const sections: BidDocSection[] = []
  let order = 0

  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const n = item as Record<string, unknown>
    const title = normalizeTitle(n['@_FileName'])
    if (!title) continue

    const catalog = normalizeTitle(n['@_FileCatalog']) || String(order + 1)
    const fileLx = normalizeTitle(n['@_FileLx'])
    const displayType = normalizeTitle(n['@_DisplayType']) || ''
    const id = `sec-${crypto.randomUUID().slice(0, 8)}`
    catalogToId.set(catalog, id)

    const parentCat = parentCatalog(catalog)
    const parentId =
      parentCat != null && catalogToId.has(parentCat) ? (catalogToId.get(parentCat) ?? null) : null

    const level = parentId ? catalogLevel(catalog) : catalog === '1' || fileLx === '-1' ? 1 : catalogLevel(catalog)
    const volume = mapVolumeFromFileName(title, fileLx)
    const required =
      String(n['@_IsNeedQianZhang'] ?? '0') === '1' ||
      /必填|必须|一览表|资格审查|商务文件|技术文件|清单/.test(title)

    const decoded = await decodeFileBase64Content(n['@_FileBase64'] ?? n.FileBase64, {
      displayType,
      fileLx,
      title,
      kbRows,
      projectNo: zbProjectNo,
      projectName: zbProjectName,
      zipFiles,
    })

    sections.push({
      id,
      title,
      level: fileLx === '-1' ? 1 : level,
      parentId: fileLx === '-1' ? null : parentId,
      order: order++,
      volume,
      content: decoded.text,
      contentHtml: decoded.html,
      contentKind: decoded.kind,
      displayType: displayType || undefined,
      attachments: decoded.attachments,
      required,
    })
  }

  return {
    sections: organizeVolumeSections(sections),
    projectName,
    tenderer,
    region,
    tenderProjectCode,
  }
}

async function extractFromDyFile(buffer: Buffer): Promise<ExtractedPackage & {
  projectName?: string
  tenderer?: string
  region?: string
  tenderProjectCode?: string
}> {
  const outerXml = buffer.toString('utf-8').replace(/^\uFEFF/, '')
  const outer = xmlParser.parse(outerXml)
  const dy = outer.DYFile ?? outer
  const contentRaw = dy.DYFileContent
  const b64 =
    typeof contentRaw === 'string'
      ? contentRaw.trim()
      : contentRaw && typeof contentRaw === 'object' && '#text' in contentRaw
        ? String((contentRaw as { '#text': string })['#text']).trim()
        : ''
  if (!b64) throw new Error('EPOINT_ENCRYPTED')

  let zipBuf: Buffer
  try {
    zipBuf = Buffer.from(b64, 'base64')
  } catch {
    throw new Error('EPOINT_ENCRYPTED')
  }

  if (!isZipBuffer(zipBuf)) throw new Error('EPOINT_ENCRYPTED')

  const zipResult = await loadZipPayload(zipBuf)
  let pbzbXml = zipResult.xml
  if (!pbzbXml) {
    const pbzb = zipResult.files.get('PBZB.xml') ?? zipResult.files.get('pbzb.xml')
    if (pbzb) pbzbXml = pbzb.toString('utf-8').replace(/^\uFEFF/, '')
  }
  for (const [path, data] of zipResult.files) {
    if (/pbzb\.xml$/i.test(path)) {
      pbzbXml = data.toString('utf-8').replace(/^\uFEFF/, '')
      break
    }
  }

  if (!pbzbXml) {
    throw new Error('EPOINT_ENCRYPTED')
  }

  const parsed = await sectionsFromPbzbXml(pbzbXml, zipResult.files)
  const outerName = normalizeTitle(dy.BiaoDuanName) || normalizeTitle(dy['@_BiaoDuanName'])
  if (outerName) parsed.projectName = outerName
  return {
    xml: pbzbXml,
    files: zipResult.files,
    method: 'dyfile+pbzb',
    ...parsed,
  }
}


interface ExtractedPackage {
  xml?: string
  files: Map<string, Buffer>
  method: string
  projectName?: string
  tenderer?: string
  region?: string
  tenderProjectCode?: string
  sections?: BidDocSection[]
}

async function extractPackage(buffer: Buffer): Promise<ExtractedPackage> {
  if (isDyFileXml(buffer)) {
    return extractFromDyFile(buffer)
  }

  if (isZipBuffer(buffer)) {
    const r = await loadZipPayload(buffer)
    return { ...r, method: 'zip-direct' }
  }

  if (isOleBuffer(buffer)) {
    const r = extractFromOle(buffer)
    if (r.xml || r.files.size > 0) return { ...r, method: 'ole' }
  }

  for (const off of findAllOffsets(buffer, Buffer.from('PK\x03\x04'))) {
    try {
      const r = await loadZipPayload(buffer.subarray(off))
      if (r.xml || r.files.size > 0) return { ...r, method: `zip@${off}` }
    } catch {
      /* next */
    }
  }

  for (const off of [
    ...findAllOffsets(buffer, Buffer.from([0x78, 0x9c])),
    ...findAllOffsets(buffer, Buffer.from([0x78, 0x01])),
    ...findAllOffsets(buffer, Buffer.from([0x78, 0xda])),
  ]) {
    const inflated = await tryZlibExtract(buffer, off)
    if (!inflated) continue
    if (isZipBuffer(inflated)) {
      try {
        const r = await loadZipPayload(inflated)
        if (r.xml || r.files.size > 0) return { ...r, method: `zlib+zip@${off}` }
      } catch {
        /* next */
      }
    }
    const xml = extractXmlFromUtf8(inflated) ?? extractXmlFromUtf16(inflated)
    if (xml) return { xml, files: new Map(), method: `zlib+xml@${off}` }
  }

  const xml =
    extractXmlFromUtf8(buffer) ??
    extractXmlFromUtf16(buffer) ??
    undefined
  if (xml) return { xml, files: new Map(), method: 'embedded-xml' }

  if (isOleBuffer(buffer)) {
    const r = extractFromOle(buffer)
    if (r.xml) return { ...r, method: 'ole-xml' }
  }

  throw new Error('EPOINT_ENCRYPTED')
}

function buildFriendlyParseError(diag: NdcfDiagnostic): string {
  const lines = [
    '无法解析该 NDCF 文件：这是新点软件生成的专有加密/压缩格式，当前未能从中提取目录 XML。',
    '',
    '建议按以下方式操作：',
    '1. 在新点「投标文件制作软件（福建版）」中打开该 NDCF，确认能正常显示目录；',
    '2. 在新点软件中使用「导出 Word」或「导出目录」，再在本系统用「导入 Word 目录」；',
    '3. 若新点支持导出 XML/工程文件，可将导出文件发给我们以完善解析；',
    '4. 也可跳过 NDCF，直接使用「一键编标」基于默认福建目录模板编制。',
    '',
    `文件信息：${Math.round(diag.size / 1024)} KB，文件头 ${diag.magicHex.slice(0, 24)}…`,
  ]
  if (diag.isOle) lines.push('检测到：Microsoft OLE 复合文档（需新点或 CA 组件解密内嵌流）。')
  if (diag.zipOffsets.length === 0 && !diag.xmlHints.length) {
    lines.push('未在文件中发现 ZIP/XML 特征，判断为全量加密包。')
  } else if (diag.xmlHints.length) {
    lines.push(`发现 XML 特征：${diag.xmlHints.join('、')}，但未能完整解压。`)
  }
  return lines.join('\n')
}

export async function parseNdcfBuffer(
  buffer: Buffer,
  sourceFileName: string,
): Promise<ParsedNdcfResult> {
  let payload = buffer
  let fileKind: EpointFileKind = 'NDCF'

  if (buffer.subarray(0, EPOINT_MAGIC.length).equals(EPOINT_MAGIC)) {
    fileKind = buffer[8] === 0x02 ? 'NDTF' : buffer[8] === 0x03 ? 'NNDTF' : 'NDCF'
    const encrypted = buffer[9] === 0x01
    const zipLen = buffer.readUInt32BE(10)
    let zipBuf = buffer.subarray(14, 14 + zipLen)
    if (encrypted) {
      const key = deriveEncryptionKey('import', sourceFileName)
      zipBuf = decryptPayload(zipBuf, key)
    }
    payload = zipBuf
  }

  let extracted: ExtractedPackage
  try {
    extracted = await extractPackage(payload)
  } catch (e) {
    if (e instanceof Error && e.message === 'EPOINT_ENCRYPTED') {
      const diag = diagnoseNdcfBuffer(buffer, sourceFileName)
      throw new Error(buildFriendlyParseError(diag))
    }
    throw e
  }

  let catalogXml = extracted.xml
  if (!catalogXml) {
    for (const [, data] of extracted.files) {
      catalogXml =
        extractXmlFromUtf8(data) ?? extractXmlFromUtf16(data) ?? catalogXml
      if (catalogXml) break
    }
  }

  let sections: BidDocSection[] = extracted.sections ?? []
  if (sections.length === 0 && catalogXml) {
    sections = sectionsFromXmlCatalog(catalogXml)
  }

  if (sections.length === 0) {
    const diag = diagnoseNdcfBuffer(buffer, sourceFileName)
    throw new Error(
      `${buildFriendlyParseError(diag)}\n\n（已用 ${extracted.method} 方式解压，但未识别到有效目录节点。）`,
    )
  }

  const doc = catalogXml ? xmlParser.parse(catalogXml) : {}
  const root = doc.ZBProject ?? doc.TBProject ?? doc.BidProject ?? {}
  const info = root.ProjectInfo ?? root.TenderInfo ?? root

  const projectName =
    extracted.projectName ||
    normalizeTitle(info?.ProjectName) ||
    normalizeTitle(info?.TenderProjectName) ||
    normalizeTitle(root?.ProjectName) ||
    sourceFileName.replace(/\.(ndcf|ndzf)$/i, '')

  const tenderer =
    extracted.tenderer ||
    normalizeTitle(info?.TendererName) ||
    normalizeTitle(info?.Tenderer) ||
    normalizeTitle(root?.TendererName) ||
    '—'

  const region = extracted.region || normalizeTitle(info?.Region) || normalizeTitle(info?.AreaName) || '福建'

  const sectionContentMap = new Map<string, string>()
  for (const [path, data] of extracted.files) {
    if (/\.(txt|xml|html|rtf)$/i.test(path) && !/catalog|project/i.test(path)) {
      const base = path.split('/').pop()?.replace(/\.[^.]+$/, '') ?? ''
      sectionContentMap.set(base, data.toString('utf-8'))
    }
  }

  sections = sections.map((sec) => {
    const key = sec.title.replace(/^[一二三四五六七八九十\d、.\s]+/, '').trim()
    for (const [name, content] of sectionContentMap) {
      if (name.includes(key.slice(0, 4)) || key.includes(name.slice(0, 4))) {
        return { ...sec, content }
      }
    }
    return sec
  })

  const tenderMeta: EpointTenderMeta = {
    sourceFileName,
    fileKind,
    projectName,
    tenderProjectCode:
      extracted.tenderProjectCode ||
      normalizeTitle(info?.TenderProjectCode) ||
      undefined,
    tenderer,
    region,
    importedAt: new Date().toISOString(),
    packageDigest: crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16),
  }

  return { tenderMeta, sections, projectName, tenderer, region }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildTbProjectXml(input: BidDocExportInput): string {
  const sorted = [...input.sections].sort((a, b) => a.order - b.order)
  const chapters = sorted.filter((s) => s.level === 1)
  const childrenOf = (pid: string) => sorted.filter((s) => s.parentId === pid)

  const renderSection = (sec: BidDocSection, indent: string): string => {
    const kids = childrenOf(sec.id)
    const hasContent = sec.content.trim().length > 0 || sec.attachments.length > 0
    let xml = `${indent}<Section ID="${sec.id}" Name="${escapeXml(sec.title)}" Level="${sec.level}" Volume="${sec.volume}" Required="${sec.required ? 1 : 0}" HasContent="${hasContent ? 1 : 0}" />\n`
    for (const kid of kids) xml += renderSection(kid, indent + '  ')
    return xml
  }

  let catalogXml = ''
  for (const ch of chapters) {
    catalogXml += `    <Chapter ID="${ch.id}" Name="${escapeXml(ch.title)}" Volume="${ch.volume}">\n`
    for (const sec of childrenOf(ch.id)) {
      catalogXml += renderSection(sec, '      ')
    }
    catalogXml += '    </Chapter>\n'
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<TBProject Region="Fujian" Generator="闽建标讯" Version="1.0">
  <ProjectInfo>
    <ProjectName>${escapeXml(input.projectName)}</ProjectName>
    <TendererName>${escapeXml(input.tenderer)}</TendererName>
    <Region>${escapeXml(input.region)}</Region>
    <BidOpenDate>${escapeXml(input.bidOpenDate ?? '')}</BidOpenDate>
    <TenderProjectCode>${escapeXml(input.tenderMeta?.tenderProjectCode ?? '')}</TenderProjectCode>
    <SourceNdcfDigest>${escapeXml(input.tenderMeta?.packageDigest ?? '')}</SourceNdcfDigest>
  </ProjectInfo>
  <BidFileCatalog>
${catalogXml}  </BidFileCatalog>
</TBProject>`
}

async function buildInnerZip(input: BidDocExportInput): Promise<Buffer> {
  const zip = new JSZip()
  zip.file('TBProject.xml', buildTbProjectXml(input))

  const sorted = [...input.sections].sort((a, b) => a.order - b.order)
  for (const sec of sorted) {
    if (sec.content.trim()) {
      zip.file(`Files/${sec.id}.txt`, sec.content)
    }
    for (const att of sec.attachments) {
      if (att.dataUrl?.startsWith('data:')) {
        const base64 = att.dataUrl.split(',')[1]
        if (base64) zip.file(`Attachments/${sec.id}/${att.fileName}`, Buffer.from(base64, 'base64'))
      }
    }
  }

  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format: 'Fujian-Epoint-Compatible',
        version: 1,
        exportedAt: new Date().toISOString(),
        projectId: input.projectId,
      },
      null,
      2,
    ),
  )

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

function wrapContainer(
  zipBuffer: Buffer,
  kind: EpointFileKind,
  encrypted: boolean,
  encryptKey?: Buffer,
): Buffer {
  let payload = zipBuffer
  if (encrypted) {
    if (!encryptKey) throw new Error('缺少加密密钥')
    payload = encryptPayload(payload, encryptKey)
  }

  const header = Buffer.alloc(14)
  EPOINT_MAGIC.copy(header, 0)
  header[8] = kind === 'NDTF' ? 0x02 : kind === 'NNDTF' ? 0x03 : 0x01
  header[9] = encrypted ? 0x01 : 0x00
  header.writeUInt32BE(payload.length, 10)

  return Buffer.concat([header, payload])
}

export async function exportBidPackage(
  input: BidDocExportInput,
  kind: 'NDTF' | 'NNDTF',
): Promise<Buffer> {
  const zipBuffer = await buildInnerZip(input)
  if (kind === 'NNDTF') {
    return wrapContainer(zipBuffer, 'NNDTF', false)
  }
  const key = deriveEncryptionKey(input.creditCode ?? 'default', input.projectId)
  return wrapContainer(zipBuffer, 'NDTF', true, key)
}

export function suggestExportFileName(projectName: string, kind: 'NDTF' | 'NNDTF'): string {
  const safe = projectName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 50)
  return `${safe}.${kind === 'NDTF' ? 'ndTF' : 'nndTF'}`
}

export { diagnoseNdcfBuffer as diagnoseNdcfFile }
