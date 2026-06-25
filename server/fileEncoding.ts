/** 修复 multer 将 UTF-8 中文文件名误读为 latin1 导致的乱码 */
export function decodeUploadedFileName(originalName: string, clientName?: string): string {
  if (clientName?.trim()) return clientName.trim()
  try {
    const fixed = Buffer.from(originalName, 'latin1').toString('utf8')
    if (fixed.includes('\uFFFD')) return originalName
    if (/[\u4e00-\u9fff]/.test(fixed)) return fixed
    return originalName
  } catch {
    return originalName
  }
}

export function htmlToPlainText(html: string): string {
  let s = html.replace(/^\uFEFF/, '')
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
  s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ')
  s = s.replace(/<!--[\s\S]*?-->/g, ' ')
  const bodyMatch = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch?.[1]) s = bodyMatch[1]
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<\/p>/gi, '\n')
  s = s.replace(/<\/tr>/gi, '\n')
  s = s.replace(/<\/td>/gi, ' ')
  s = s.replace(/<[^>]+>/g, ' ')
  s = s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim()
}
