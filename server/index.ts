import express from 'express'

import cors from 'cors'

import multer from 'multer'
import { decodeUploadedFileName } from './fileEncoding.js'

import {

  getBidByIdFromCache,

  getBids,

  getCacheMeta,

  initBidService,

  mergeBidInCache,

} from './bidService.js'
import { enrichBidFromPlatform } from './bidDetail.js'

import {

  PlatformNotFoundError,

  syncQualificationsFromJzsc,

  verifyCompanyFromJzsc,

} from './platformService.js'

import { startGeetestCaptcha } from './jzscGeetest.js'

import { extractLegacyDocHandler } from './qualificationExtract.js'
import {
  exportBidPackage,
  parseNdcfBuffer,
  diagnoseNdcfFile,
  suggestExportFileName,
  type BidDocExportInput,
} from './epointFormat.js'



const app = express()

const PORT = 3001

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
})

const uploadNdcf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
})



app.use(cors())

app.use(express.json())



app.post('/api/qualifications/extract-text', upload.single('file'), extractLegacyDocHandler)



function isValidCreditCodeFormat(code: string): boolean {

  return /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/.test(code.toUpperCase())

}



app.post('/api/platform/company/verify', async (req, res) => {

  const { creditCode } = req.body as { creditCode?: string }



  if (!creditCode?.trim()) {

    res.status(400).json({ success: false, message: '请输入统一社会信用代码' })

    return

  }



  const code = creditCode.trim().toUpperCase()



  if (!isValidCreditCodeFormat(code)) {

    res.status(400).json({

      success: false,

      message: '统一社会信用代码格式不正确，应为 18 位字母数字',

    })

    return

  }



  try {

    const result = await verifyCompanyFromJzsc(code)

    res.json({

      success: true,

      data: result.company,

      qyId: result.qyId,

      source: result.source,

      queriedAt: new Date().toISOString(),

    })

  } catch (err) {

    if (err instanceof PlatformNotFoundError) {

      res.status(404).json({ success: false, message: err.message })

      return

    }

    res.status(502).json({

      success: false,

      message: err instanceof Error ? err.message : '四库一平台查询失败，请稍后重试',

    })

  }

})



app.get('/api/platform/geetest/init', async (_req, res) => {

  try {

    const data = await startGeetestCaptcha()

    res.json({ success: true, data })

  } catch (err) {

    res.status(502).json({

      success: false,

      message: err instanceof Error ? err.message : '验证码初始化失败',

    })

  }

})



app.post('/api/platform/qualifications/sync', async (req, res) => {

  const { creditCode, qyId, geetest } = req.body as {

    creditCode?: string

    qyId?: string

    geetest?: {

      geetest_challenge: string

      geetest_validate: string

      geetest_seccode: string

      randomId: string

    }

  }



  if (!creditCode?.trim()) {

    res.status(400).json({ success: false, message: '缺少企业信用代码' })

    return

  }



  const code = creditCode.trim().toUpperCase()



  if (!isValidCreditCodeFormat(code)) {

    res.status(400).json({ success: false, message: '信用代码格式不正确' })

    return

  }



  try {

    const result = await syncQualificationsFromJzsc(code, { qyId, geetest })

    res.json({

      success: true,

      data: result.qualifications,

      qyId: result.qyId,

      needCaptcha: result.needCaptcha ?? false,

      message: result.message,

      source: '全国建筑市场监管公共服务平台（jzsc.mohurd.gov.cn）',

      syncedAt: new Date().toISOString(),

    })

  } catch (err) {

    if (err instanceof PlatformNotFoundError) {

      res.status(404).json({ success: false, message: err.message })

      return

    }

    res.status(502).json({

      success: false,

      message: err instanceof Error ? err.message : '资质同步失败，请稍后重试',

    })

  }

})



app.get('/api/platform/company/:creditCode/qualifications', async (req, res) => {

  const code = req.params.creditCode.trim().toUpperCase()

  const qyId = typeof req.query.qyId === 'string' ? req.query.qyId : undefined



  if (!isValidCreditCodeFormat(code)) {

    res.status(400).json({ success: false, message: '信用代码格式不正确' })

    return

  }



  try {

    const result = await syncQualificationsFromJzsc(code, { qyId })

    res.json({

      success: true,

      data: result.qualifications,

      qyId: result.qyId,

      needCaptcha: result.needCaptcha ?? false,

      message: result.message,

      source: '全国建筑市场监管公共服务平台（jzsc.mohurd.gov.cn）',

      syncedAt: new Date().toISOString(),

    })

  } catch (err) {

    if (err instanceof PlatformNotFoundError) {

      res.status(404).json({ success: false, message: err.message })

      return

    }

    res.status(502).json({

      success: false,

      message: err instanceof Error ? err.message : '资质同步失败，请稍后重试',

    })

  }

})



/** 标讯列表（福建省公共资源交易平台真实数据） */

app.get('/api/bids', async (req, res) => {

  try {

    const force = req.query.refresh === '1'

    const cache = await getBids({ force })

    res.json({

      success: true,

      data: cache.bids,

      meta: getCacheMeta(),

    })

  } catch (err) {

    res.status(500).json({

      success: false,

      message: err instanceof Error ? err.message : '标讯获取失败',

    })

  }

})



/** 标讯详情 */

app.get('/api/bids/:id', async (req, res) => {

  try {

    await getBids()

    const bid = getBidByIdFromCache(req.params.id)

    if (!bid) {

      res.status(404).json({ success: false, message: '标讯不存在' })

      return

    }

    const enriched = await enrichBidFromPlatform(bid)

    mergeBidInCache(enriched)

    res.json({ success: true, data: enriched, meta: getCacheMeta() })

  } catch (err) {

    res.status(500).json({

      success: false,

      message: err instanceof Error ? err.message : '标讯获取失败',

    })

  }

})



/** 手动刷新标讯 */

app.post('/api/bids/refresh', async (_req, res) => {

  try {

    const cache = await getBids({ force: true })

    res.json({

      success: true,

      message: `已刷新 ${cache.bids.length} 条标讯`,

      meta: getCacheMeta(),

    })

  } catch (err) {

    res.status(500).json({

      success: false,

      message: err instanceof Error ? err.message : '刷新失败',

    })

  }

})



/** 解析 NDCF/NDZF 招标文件（福建新点） */
app.post('/api/bid-documents/parse-ndcf', uploadNdcf.single('file'), async (req, res) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ success: false, message: '请上传 NDCF/NDZF 招标文件' })
      return
    }
    const name = decodeUploadedFileName(
      req.file.originalname,
      typeof req.body?.fileName === 'string' ? req.body.fileName : undefined,
    )
    const ext = name.split('.').pop()?.toLowerCase()
    if (!ext || !['ndcf', 'ndzf'].includes(ext)) {
      res.status(400).json({
        success: false,
        message: '仅支持 .ndcf / .ndzf 格式的福建省新点招标文件',
      })
      return
    }
    const parsed = await parseNdcfBuffer(req.file.buffer, name)
    res.json({ success: true, data: parsed })
  } catch (err) {
    const diag =
      req.file?.buffer != null
        ? diagnoseNdcfFile(req.file.buffer, req.file.originalname)
        : undefined
    res.status(400).json({
      success: false,
      message: err instanceof Error ? err.message : 'NDCF 解析失败',
      diagnostic: diag,
    })
  }
})

/** 导出 ndTF（加密）/ nndTF（非加密）投标文件 */
app.post('/api/bid-documents/export-ndtf', async (req, res) => {
  try {
    const body = req.body as BidDocExportInput & { kind?: 'NDTF' | 'NNDTF' }
    const kind = body.kind === 'NNDTF' ? 'NNDTF' : 'NDTF'
    if (!body.projectId || !body.projectName || !body.sections?.length) {
      res.status(400).json({ success: false, message: '缺少工程或目录数据' })
      return
    }
    const fileBuffer = await exportBidPackage(body, kind)
    const fileName = suggestExportFileName(body.projectName, kind)
    res.json({
      success: true,
      fileName,
      kind,
      fileData: fileBuffer.toString('base64'),
    })
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : '投标文件导出失败',
    })
  }
})



app.get('/api/health', (_req, res) => {

  res.json({ ok: true, bids: getCacheMeta(), jzsc: 'live' })

})



initBidService().finally(() => {

  app.listen(PORT, () => {

    console.log(`[闽建标讯 API] http://localhost:${PORT}`)

    console.log('[闽建标讯] 企业查询已对接 jzsc.mohurd.gov.cn 实时接口')

  })

})

