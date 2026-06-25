import { useState } from 'react'
import { FileUp, Plus, Pencil, Trash2, Upload, RefreshCw, Loader2 } from 'lucide-react'
import { StatCard } from '@/components/ui/StatCard'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import {
  mapPlatformQualifications,
  syncQualificationsFromPlatform,
} from '@/api/platform'
import { useAppStore } from '@/store/useAppStore'
import {
  parseQualificationText,
  type ParsedQualification,
} from '@/lib/qualificationParser'
import {
  extractTextFromQualificationFile,
  getQualificationImportFormatHint,
  QUALIFICATION_IMPORT_ACCEPT,
} from '@/lib/qualificationFileReader'
import type { CompanyQualification, QualificationCategory, QualificationLevel } from '@/types'
import { isMaintainedQualificationCategory } from '@/types'

const statusBadge = {
  valid: { tone: 'success' as const, label: '有效' },
  expiring: { tone: 'warning' as const, label: '即将过期' },
  expired: { tone: 'danger' as const, label: '已过期' },
}

const emptyForm = {
  name: '',
  category: '施工总承包' as QualificationCategory,
  level: '二级' as QualificationLevel,
  certNo: '',
  issuer: '',
  validFrom: '',
  validTo: '',
}

type FormMode = 'manual' | 'import'

function displayCertNo(certNo: string): string {
  const trimmed = certNo.trim()
  return trimmed && trimmed !== '—' ? trimmed : '—'
}

function toQualificationPayload(form: typeof emptyForm) {
  return {
    ...form,
    certNo: form.certNo.trim() || '—',
  }
}

export function QualificationsPage() {
  const company = useAppStore((s) => s.company)
  const qualifications = useAppStore((s) => s.qualifications)
  const addQualification = useAppStore((s) => s.addQualification)
  const updateQualification = useAppStore((s) => s.updateQualification)
  const removeQualification = useAppStore((s) => s.removeQualification)
  const importQualifications = useAppStore((s) => s.importQualifications)

  const [showForm, setShowForm] = useState(false)
  const [formMode, setFormMode] = useState<FormMode>('manual')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [importText, setImportText] = useState('')
  const [importPreview, setImportPreview] = useState<ParsedQualification[]>([])
  const [importError, setImportError] = useState('')
  const [importingFile, setImportingFile] = useState(false)
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')

  const stats = {
    valid: qualifications.filter((q) => q.status === 'valid').length,
    expiring: qualifications.filter((q) => q.status === 'expiring').length,
    expired: qualifications.filter((q) => q.status === 'expired').length,
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
    setImportText('')
    setImportPreview([])
    setImportError('')
  }

  const openAdd = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormMode('manual')
    setImportText('')
    setImportPreview([])
    setImportError('')
    setShowForm(true)
  }

  const openEdit = (q: CompanyQualification) => {
    setEditingId(q.id)
    setFormMode('manual')
    setForm({
      name: q.name,
      category: q.category,
      level: q.level,
      certNo: q.certNo === '—' ? '' : q.certNo,
      issuer: q.issuer,
      validFrom: q.validFrom,
      validTo: q.validTo,
    })
    setShowForm(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (editingId) {
      updateQualification(editingId, toQualificationPayload(form))
    } else {
      addQualification({ ...toQualificationPayload(form), status: 'valid' })
    }
    closeForm()
  }

  const handleParseImport = () => {
    setImportError('')
    const parsed = parseQualificationText(importText)
    if (parsed.length === 0) {
      setImportPreview([])
      setImportError('未能识别资质信息，请检查文本格式或补充「资质名称」等字段')
      return
    }
    setImportPreview(parsed)
  }

  const handleImportFile = async (file: File) => {
    setImportError('')
    setImportingFile(true)
    try {
      const text = await extractTextFromQualificationFile(file)
      setImportText(text)
      const parsed = parseQualificationText(text)
      if (parsed.length === 0) {
        setImportPreview([])
        setImportError(
          '文件中未识别到资质信息，请确认 PDF/Word 含可选中文字，或补充「资质名称」等字段',
        )
        return
      }
      setImportPreview(parsed)
    } catch (e) {
      setImportPreview([])
      setImportError(e instanceof Error ? e.message : '文件解析失败')
    } finally {
      setImportingFile(false)
    }
  }

  const applySinglePreview = (item: ParsedQualification) => {
    setForm({
      name: item.name,
      category: item.category,
      level: item.level,
      certNo: item.certNo,
      issuer: item.issuer,
      validFrom: item.validFrom,
      validTo: item.validTo,
    })
    setFormMode('manual')
    setImportPreview([])
  }

  const confirmBatchImport = () => {
    for (const item of importPreview) {
      addQualification({
        ...item,
        certNo: item.certNo.trim() || '—',
        validFrom: item.validFrom || new Date().toISOString().slice(0, 10),
        validTo: item.validTo || new Date().toISOString().slice(0, 10),
        status: 'valid',
      })
    }
    closeForm()
  }

  const handlePlatformSync = async () => {
    if (!company.creditCode) {
      setSyncMessage('请先在系统设置中完善企业信用代码')
      return
    }
    setSyncLoading(true)
    setSyncMessage('')
    try {
      const res = await syncQualificationsFromPlatform(company.creditCode)
      if (res.needCaptcha) {
        setSyncMessage(
          res.message ?? '监管平台需要验证码，暂无法自动同步，请使用手动录入或文件导入',
        )
        return
      }
      const items = mapPlatformQualifications(res.data).filter((q) =>
        isMaintainedQualificationCategory(q.category),
      )
      if (items.length === 0) {
        setSyncMessage('未同步到施工总承包或专业承包资质，请手动录入')
        return
      }
      importQualifications(items)
      setSyncMessage(`已同步 ${items.length} 项资质`)
      setTimeout(() => setSyncMessage(''), 4000)
    } catch (e) {
      setSyncMessage(e instanceof Error ? e.message : '资质同步失败')
    } finally {
      setSyncLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">资质中心</h1>
          <p className="text-muted text-sm mt-0.5">
            {company.name} · {company.creditCode}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
        <Button onClick={openAdd}>
          <Plus className="w-4 h-4" />
          新增资质
        </Button>
        <Button
          variant="secondary"
          onClick={() => void handlePlatformSync()}
          disabled={syncLoading || !company.creditCode}
        >
          {syncLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          从监管平台同步
        </Button>
        </div>
      </div>

      {syncMessage && (
        <div className="bg-primary-light border border-border text-sm px-4 py-3 rounded-lg">
          {syncMessage}
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="有效资质" value={stats.valid} tone="success" />
        <StatCard label="即将过期" value={stats.expiring} tone="warning" />
        <StatCard label="已过期" value={stats.expired} />
      </div>

      <Card>
        <CardHeader>企业档案</CardHeader>
        <CardBody>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted text-xs mb-0.5">企业名称</dt><dd>{company.name || '—'}</dd></div>
            <div><dt className="text-muted text-xs mb-0.5">统一社会信用代码</dt><dd className="font-mono text-xs">{company.creditCode || '—'}</dd></div>
            <div><dt className="text-muted text-xs mb-0.5">注册地</dt><dd>{company.region || '—'}</dd></div>
            <div><dt className="text-muted text-xs mb-0.5">法定代表人</dt><dd>{company.legalPerson || '—'}</dd></div>
            <div><dt className="text-muted text-xs mb-0.5">联系人</dt><dd>{company.contact} · {company.phone}</dd></div>
            <div><dt className="text-muted text-xs mb-0.5">注册资本</dt><dd>{company.registeredCapital || '—'}</dd></div>
          </dl>
        </CardBody>
      </Card>

      <Modal
        open={showForm}
        onClose={closeForm}
        title={editingId ? '编辑资质' : '新增资质'}
      >
          <div className="space-y-4">
            {!editingId && (
              <div className="flex gap-2 border-b border-border pb-3">
                <button
                  type="button"
                  onClick={() => setFormMode('manual')}
                  className={`text-sm px-3 py-1.5 rounded-lg ${
                    formMode === 'manual'
                      ? 'bg-primary text-white'
                      : 'text-muted hover:bg-primary-light'
                  }`}
                >
                  手动填写
                </button>
                <button
                  type="button"
                  onClick={() => setFormMode('import')}
                  className={`text-sm px-3 py-1.5 rounded-lg flex items-center gap-1.5 ${
                    formMode === 'import'
                      ? 'bg-primary text-white'
                      : 'text-muted hover:bg-primary-light'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  导入识别
                </button>
              </div>
            )}

            {formMode === 'import' && !editingId ? (
              <div className="space-y-4">
                <p className="text-sm text-muted">
                  粘贴证书原文或上传文件，系统将自动识别资质名称、等级、发证机关和有效期（证书编号选填）。
                  多项资质可用空行分隔。{getQualificationImportFormatHint()}
                </p>
                <textarea
                  className="w-full min-h-36 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  placeholder={`示例：\n资质名称：建筑工程施工总承包二级\n发证机关：福建省住房和城乡建设厅\n有效期：2024-01-01 至 2027-12-31`}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={handleParseImport}>
                    识别资质信息
                  </Button>
                  <label className="inline-flex">
                    <input
                      type="file"
                      accept={QUALIFICATION_IMPORT_ACCEPT}
                      className="hidden"
                      disabled={importingFile}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void handleImportFile(file)
                        e.target.value = ''
                      }}
                    />
                    <span className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-sm ${
                      importingFile ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-primary-light'
                    }`}>
                      <FileUp className="w-4 h-4" />
                      {importingFile ? '解析中…' : '上传文件'}
                    </span>
                  </label>
                  <Button type="button" variant="secondary" onClick={closeForm}>
                    取消
                  </Button>
                </div>

                {importError && (
                  <div className="bg-red-50 border border-red-200 text-warning text-sm px-4 py-3 rounded-lg">
                    {importError}
                  </div>
                )}

                {importPreview.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium">
                      识别到 {importPreview.length} 项资质
                    </p>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {importPreview.map((item, i) => (
                        <div
                          key={`${item.name}-${i}`}
                          className="border border-border rounded-lg px-4 py-3 text-sm bg-background"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium">{item.name}</p>
                              <p className="text-xs text-muted mt-1">
                                {item.category} · {item.level !== '—' ? item.level : '—'}
                              </p>
                              {displayCertNo(item.certNo) !== '—' && (
                                <p className="text-xs text-muted mt-1 font-mono">{item.certNo}</p>
                              )}
                              <p className="text-xs text-muted">
                                {item.issuer} · {item.validFrom || '—'} 至 {item.validTo || '—'}
                              </p>
                            </div>
                            {importPreview.length === 1 && (
                              <Button
                                type="button"
                                variant="secondary"
                                className="shrink-0 text-xs"
                                onClick={() => applySinglePreview(item)}
                              >
                                填入表单
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 justify-end">
                      {importPreview.length === 1 ? (
                        <Button
                          type="button"
                          onClick={() => {
                            const item = importPreview[0]
                            addQualification({
                              ...item,
                              certNo: item.certNo.trim() || '—',
                              validFrom: item.validFrom || new Date().toISOString().slice(0, 10),
                              validTo: item.validTo || new Date().toISOString().slice(0, 10),
                              status: 'valid',
                            })
                            closeForm()
                          }}
                        >
                          确认导入
                        </Button>
                      ) : (
                        <Button type="button" onClick={confirmBatchImport}>
                          全部导入（{importPreview.length} 项）
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
                <Input
                  label="资质名称"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Select
                  label="类别"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as QualificationCategory })}
                  options={[
                    { value: '施工总承包', label: '施工总承包' },
                    { value: '专业承包', label: '专业承包' },
                  ]}
                />
                <Select
                  label="等级"
                  value={form.level}
                  onChange={(e) => setForm({ ...form, level: e.target.value as QualificationLevel })}
                  options={[
                    { value: '特级', label: '特级' },
                    { value: '一级', label: '一级' },
                    { value: '二级', label: '二级' },
                    { value: '三级', label: '三级' },
                    { value: '—', label: '—' },
                  ]}
                />
                <Input
                  label="证书编号（选填）"
                  value={form.certNo}
                  onChange={(e) => setForm({ ...form, certNo: e.target.value })}
                  placeholder="可不填"
                />
                <Input
                  label="发证机关"
                  value={form.issuer}
                  onChange={(e) => setForm({ ...form, issuer: e.target.value })}
                />
                <Input
                  label="有效期起"
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  required
                />
                <Input
                  label="有效期至"
                  type="date"
                  value={form.validTo}
                  onChange={(e) => setForm({ ...form, validTo: e.target.value })}
                  required
                />
                <div className="col-span-2 flex gap-2 justify-end">
                  <Button type="button" variant="secondary" onClick={closeForm}>
                    取消
                  </Button>
                  <Button type="submit">保存</Button>
                </div>
              </form>
            )}
          </div>
      </Modal>

      <div>
        <h2 className="font-semibold mb-3">资质证书列表</h2>
        <div className="bg-surface rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-background">
                <th className="text-left px-4 py-3 font-medium text-muted">资质名称</th>
                <th className="text-left px-4 py-3 font-medium text-muted w-16">等级</th>
                <th className="text-left px-4 py-3 font-medium text-muted">证书编号</th>
                <th className="text-left px-4 py-3 font-medium text-muted">发证机关</th>
                <th className="text-left px-4 py-3 font-medium text-muted w-28">有效期至</th>
                <th className="text-left px-4 py-3 font-medium text-muted w-20">状态</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {qualifications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted text-sm">
                    暂无资质记录，点击「新增资质」手动填写或导入识别
                  </td>
                </tr>
              ) : (
                qualifications.map((q) => {
                  const badge = statusBadge[q.status]
                  return (
                    <tr key={q.id} className="border-b border-border last:border-0 hover:bg-primary-light/30">
                      <td className="px-4 py-3 font-medium">{q.name}</td>
                      <td className="px-4 py-3 text-muted">{q.level}</td>
                      <td className="px-4 py-3 text-muted font-mono text-xs">{displayCertNo(q.certNo)}</td>
                      <td className="px-4 py-3 text-muted text-xs">{q.issuer}</td>
                      <td className="px-4 py-3">{q.validTo}</td>
                      <td className="px-4 py-3">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(q)}
                            className="p-1.5 rounded hover:bg-primary-light text-muted hover:text-text"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQualification(q.id)}
                            className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-warning"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
