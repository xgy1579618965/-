import { randomUUID } from 'crypto'
import { unlink, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import WordExtractor from 'word-extractor'
import type { Request, Response } from 'express'

const MAX_BYTES = 10 * 1024 * 1024

/** 解析旧版 .doc 文件为纯文本 */
export async function extractLegacyDocHandler(req: Request, res: Response): Promise<void> {
  const file = req.file
  if (!file) {
    res.status(400).json({ success: false, message: '请上传文件' })
    return
  }

  if (file.size > MAX_BYTES) {
    res.status(400).json({ success: false, message: '文件大小不能超过 10MB' })
    return
  }

  const ext = file.originalname.toLowerCase().split('.').pop()
  if (ext !== 'doc') {
    res.status(400).json({ success: false, message: '该接口仅支持 .doc 格式' })
    return
  }

  const tmpPath = join(tmpdir(), `qual-${randomUUID()}.doc`)

  try {
    await writeFile(tmpPath, file.buffer)
    const extractor = new WordExtractor()
    const doc = await extractor.extract(tmpPath)
    const text = doc.getBody()?.trim() ?? ''

    if (!text) {
      res.status(422).json({ success: false, message: '未能从 Word 文档中提取文字' })
      return
    }

    res.json({ success: true, text })
  } catch {
    res.status(500).json({ success: false, message: 'Word 文件解析失败，请尝试另存为 .docx 后上传' })
  } finally {
    await unlink(tmpPath).catch(() => undefined)
  }
}
