import type { BidDocProject, BidDocSection, EpointTenderMeta } from '@/types/bidDocument'

export interface ParseNdcfResponse {
  success: true
  data: {
    tenderMeta: EpointTenderMeta
    sections: BidDocSection[]
    projectName: string
    tenderer: string
    region: string
  }
}

export interface ExportNdtfResponse {
  success: true
  fileName: string
  fileData: string
  kind: 'NDTF' | 'NNDTF'
}

async function parseJson<T>(res: Response): Promise<T> {
  const json = await res.json()
  if (!res.ok || json.success === false) {
    const msg = json.message ?? `请求失败 (${res.status})`
    const diag = json.diagnostic as Record<string, unknown> | undefined
    if (diag) {
      const extra = [
        diag.isOle ? 'OLE 复合文档' : null,
        diag.isZip ? '含 ZIP 头' : null,
        Array.isArray(diag.xmlHints) && diag.xmlHints.length
          ? `XML 特征: ${(diag.xmlHints as string[]).join('、')}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
      throw new Error(extra ? `${msg}\n\n[诊断] ${extra}` : msg)
    }
    throw new Error(msg)
  }
  return json as T
}

export async function parseNdcfFile(file: File): Promise<ParseNdcfResponse['data']> {
  const form = new FormData()
  form.append('file', file)
  form.append('fileName', file.name)
  let res: Response
  try {
    res = await fetch('/api/bid-documents/parse-ndcf', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120_000),
    })
  } catch {
    throw new Error(
      '无法连接后端服务（Failed to fetch）。请确认已在项目目录运行 npm run dev，且 API 服务 http://localhost:3001 正常启动后再试。',
    )
  }
  const json = await parseJson<ParseNdcfResponse>(res)
  return json.data
}

export async function exportNdtfPackage(
  project: BidDocProject,
  creditCode: string,
  kind: 'NDTF' | 'NNDTF',
): Promise<{ fileName: string; blob: Blob }> {
  const res = await fetch('/api/bid-documents/export-ndtf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind,
      projectId: project.id,
      projectName: project.projectName,
      tenderer: project.tenderer,
      region: project.region,
      bidOpenDate: project.bidOpenDate,
      creditCode,
      tenderMeta: project.tenderMeta,
      sections: project.sections,
    }),
    signal: AbortSignal.timeout(120_000),
  })
  const json = await parseJson<ExportNdtfResponse>(res)
  const bytes = Uint8Array.from(atob(json.fileData), (c) => c.charCodeAt(0))
  return {
    fileName: json.fileName,
    blob: new Blob([bytes], { type: 'application/octet-stream' }),
  }
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
