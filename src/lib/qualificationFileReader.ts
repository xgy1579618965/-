import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import mammoth from 'mammoth'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = pdfWorker

/** 资质导入支持的文件扩展名 */
export const QUALIFICATION_IMPORT_EXTENSIONS = [
  '.txt',
  '.csv',
  '.pdf',
  '.doc',
  '.docx',
] as const

export const QUALIFICATION_IMPORT_ACCEPT =
  '.txt,.csv,.pdf,.doc,.docx,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsText(file, 'utf-8')
  })
}

function normalizeExtractedText(text: string): string {
  return text
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function extractPdfText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const pdf = await getDocument({ data: buffer }).promise
  const parts: string[] = []

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .trim()
    if (line) parts.push(line)
  }

  const text = normalizeExtractedText(parts.join('\n'))
  if (!text) {
    throw new Error('PDF 未提取到文字，可能是扫描件图片，请粘贴文本或改用手动填写')
  }
  return text
}

async function extractDocxText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  const text = normalizeExtractedText(result.value)
  if (!text) {
    throw new Error('Word 文档内容为空，请确认文件未加密且包含文字')
  }
  return text
}

async function extractLegacyDocText(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch('/api/qualifications/extract-text', {
    method: 'POST',
    body: formData,
  })
  const json = (await res.json()) as { success: boolean; text?: string; message?: string }
  if (!res.ok || !json.success || !json.text) {
    throw new Error(json.message ?? '旧版 .doc 文件解析失败')
  }
  const text = normalizeExtractedText(json.text)
  if (!text) {
    throw new Error('Word 文档内容为空')
  }
  return text
}

function getExtension(file: File): string {
  const name = file.name.toLowerCase()
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? name.slice(dot) : ''
}

/** 从资质导入文件中提取纯文本（支持 txt / csv / pdf / doc / docx） */
export async function extractTextFromQualificationFile(file: File): Promise<string> {
  const ext = getExtension(file)

  switch (ext) {
    case '.pdf':
      return extractPdfText(file)
    case '.docx':
      return extractDocxText(file)
    case '.doc':
      return extractLegacyDocText(file)
    case '.txt':
    case '.csv':
      return normalizeExtractedText(await readTextFile(file))
    default:
      if (file.type === 'application/pdf') return extractPdfText(file)
      if (
        file.type ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        return extractDocxText(file)
      }
      if (file.type === 'application/msword') return extractLegacyDocText(file)
      throw new Error('不支持的文件格式，请上传 txt、csv、pdf、doc 或 docx')
  }
}

export function getQualificationImportFormatHint(): string {
  return '支持 .txt、.csv、.pdf、.doc、.docx（PDF/Word 需为可选中文字，扫描件请改粘贴文本）'
}
