import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Wand2,
  FileUp,
  ClipboardCheck,
  Download,
  Paperclip,
  Trash2,
  Save,
  FileText,
  Loader2,
  Lock,
  Unlock,
} from 'lucide-react'
import { BidDocDirectoryTree } from '@/components/bidDoc/BidDocDirectoryTree'
import { BidDocCheckPanel } from '@/components/bidDoc/BidDocCheckPanel'
import { BidDocSectionPanel } from '@/components/bidDoc/BidDocSectionPanel'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { exportBidDocumentDocx, exportBidDocumentHtml } from '@/lib/bidDoc/export'
import { downloadBlob, exportNdtfPackage, parseNdcfFile } from '@/api/bidDocuments'
import { useAppStore } from '@/store/useAppStore'
import { useBidDocStore } from '@/store/useBidDocStore'
import { cn } from '@/lib/utils'

export function BidDocumentEditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const currentPhone = useAppStore((s) => s.currentPhone)
  const company = useAppStore((s) => s.company)
  const qualifications = useAppStore((s) => s.qualifications)
  const getBidById = useAppStore((s) => s.getBidById)

  const getProject = useBidDocStore((s) => s.getProject)
  const updateSection = useBidDocStore((s) => s.updateSection)
  const addAttachment = useBidDocStore((s) => s.addAttachment)
  const removeAttachment = useBidDocStore((s) => s.removeAttachment)
  const autofillProject = useBidDocStore((s) => s.autofillProject)
  const checkProject = useBidDocStore((s) => s.checkProject)
  const importDirectory = useBidDocStore((s) => s.importDirectory)
  const importSectionContent = useBidDocStore((s) => s.importSectionContent)
  const importFromNdcf = useBidDocStore((s) => s.importFromNdcf)
  const updateProject = useBidDocStore((s) => s.updateProject)

  const project = projectId ? getProject(currentPhone, projectId) : undefined
  const bid = project?.bidId ? getBidById(project.bidId) : undefined

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null)
  const [contentDraft, setContentDraft] = useState('')
  const [savedHint, setSavedHint] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [showCheck, setShowCheck] = useState(true)

  const dirInputRef = useRef<HTMLInputElement>(null)
  const ndcfInputRef = useRef<HTMLInputElement>(null)
  const contentInputRef = useRef<HTMLInputElement>(null)
  const attachInputRef = useRef<HTMLInputElement>(null)

  const selectedSection = useMemo(
    () => project?.sections.find((s) => s.id === selectedSectionId) ?? null,
    [project, selectedSectionId],
  )

  useEffect(() => {
    if (!project) return
    if (!selectedSectionId && project.sections.length > 0) {
      const first = project.sections.find((s) => s.level === 2) ?? project.sections[0]
      setSelectedSectionId(first.id)
    }
  }, [project, selectedSectionId])

  useEffect(() => {
    if (selectedSection) setContentDraft(selectedSection.content)
  }, [selectedSection?.id, selectedSection?.content])

  useEffect(() => {
    if (!currentPhone || !projectId) return
    const p = getProject(currentPhone, projectId)
    if (!p) return
    updateProject(currentPhone, { ...p, lastOpenedAt: new Date().toISOString() })
  }, [projectId, currentPhone, getProject, updateProject])

  const filledCount = useMemo(
    () =>
      project?.sections.filter(
        (s) => s.content.trim() || s.attachments.length > 0,
      ).length ?? 0,
    [project],
  )

  const saveContent = useCallback(() => {
    if (!currentPhone || !projectId || !selectedSectionId) return
    updateSection(currentPhone, projectId, selectedSectionId, { content: contentDraft })
    setSavedHint(true)
    setTimeout(() => setSavedHint(false), 2000)
  }, [contentDraft, currentPhone, projectId, selectedSectionId, updateSection])

  useEffect(() => {
    const t = setTimeout(saveContent, 800)
    return () => clearTimeout(t)
  }, [contentDraft, saveContent])

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <p className="text-muted mb-4">工程不存在或已被删除</p>
          <Link to="/bid-maker" className="text-accent text-sm hover:underline">
            返回我的工程
          </Link>
        </div>
      </div>
    )
  }

  const handleAutofill = () => {
    if (!currentPhone || !projectId) return
    setBusy('autofill')
    autofillProject(currentPhone, projectId, bid, company, qualifications)
    setTimeout(() => setBusy(null), 300)
  }

  const handleCheck = () => {
    if (!currentPhone || !projectId) return
    setBusy('check')
    checkProject(currentPhone, projectId, bid, qualifications)
    setShowCheck(true)
    setTimeout(() => setBusy(null), 300)
  }

  const handleImportDir = async (file: File) => {
    if (!currentPhone || !projectId) return
    setBusy('import')
    try {
      await importDirectory(currentPhone, projectId, file)
    } catch (e) {
      alert(e instanceof Error ? e.message : '导入失败')
    } finally {
      setBusy(null)
    }
  }

  const handleImportContent = async (file: File) => {
    if (!currentPhone || !projectId || !selectedSectionId) return
    setBusy('import')
    try {
      await importSectionContent(currentPhone, projectId, selectedSectionId, file)
    } catch {
      alert('导入节点内容失败')
    } finally {
      setBusy(null)
    }
  }

  const handleImportNdcf = async (file: File) => {
    if (!currentPhone || !projectId) return
    setBusy('ndcf')
    try {
      const data = await parseNdcfFile(file)
      importFromNdcf(currentPhone, projectId, data, {
        company,
        qualifications,
        bid,
      })
      alert(`已导入招标文件「${data.tenderMeta.sourceFileName}」，共 ${data.sections.length} 个目录节点。`)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'NDCF 导入失败')
    } finally {
      setBusy(null)
    }
  }

  const handleExportNdtf = async (kind: 'NDTF' | 'NNDTF') => {
    setBusy(kind)
    try {
      const latest = getProject(currentPhone, projectId!)
      if (!latest) return
      const { fileName, blob } = await exportNdtfPackage(latest, company.creditCode, kind)
      downloadBlob(blob, fileName)
      updateProject(currentPhone!, {
        ...latest,
        status: kind === 'NDTF' ? 'ready' : latest.status,
      })
    } catch (e) {
      alert(e instanceof Error ? e.message : '导出失败')
    } finally {
      setBusy(null)
    }
  }

  const handleExportDocx = async () => {
    setBusy('export')
    try {
      const latest = getProject(currentPhone, projectId!)
      if (latest) await exportBidDocumentDocx(latest)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-200 text-sm">
      {/* 菜单栏 */}
      <div className="bg-slate-800 text-white/90 px-3 py-1 flex items-center gap-4 text-xs shrink-0">
        <button type="button" onClick={() => navigate('/bid-maker')} className="hover:text-white">
          文件(F)
        </button>
        <span className="text-white/40">|</span>
        <button type="button" onClick={saveContent} className="hover:text-white">
          编辑(E)
        </button>
        <span className="text-white/40">|</span>
        <button type="button" onClick={handleCheck} className="hover:text-white">
          工具(T)
        </button>
        <span className="flex-1" />
        <span className="text-white/50">新点风格 · 福建版投标文件制作</span>
      </div>

      {/* 工具栏 */}
      <div className="bg-surface border-b border-border px-3 py-2 flex flex-wrap items-center gap-2 shrink-0">
        <Link
          to="/bid-maker"
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-accent mr-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          我的工程
        </Link>
        <Button size="sm" variant="secondary" onClick={saveContent}>
          <Save className="w-3.5 h-3.5" />
          保存
          {savedHint && <span className="text-match-high text-[10px]">已保存</span>}
        </Button>
        <Button size="sm" variant="secondary" onClick={handleAutofill} disabled={busy === 'autofill'}>
          <Wand2 className="w-3.5 h-3.5" />
          一键编标
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => ndcfInputRef.current?.click()}
          disabled={busy === 'ndcf'}
        >
          {busy === 'ndcf' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <FileUp className="w-3.5 h-3.5" />
          )}
          导入NDCF招标文件
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => dirInputRef.current?.click()}
          disabled={busy === 'import'}
        >
          <FileUp className="w-3.5 h-3.5" />
          导入Word目录
        </Button>
        <Button size="sm" variant="secondary" onClick={handleCheck} disabled={busy === 'check'}>
          <ClipboardCheck className="w-3.5 h-3.5" />
          标书检查
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => handleExportNdtf('NDTF')}
          disabled={busy === 'NDTF'}
        >
          {busy === 'NDTF' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Lock className="w-3.5 h-3.5" />
          )}
          导出 ndTF
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => handleExportNdtf('NNDTF')}
          disabled={busy === 'NNDTF'}
        >
          {busy === 'NNDTF' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Unlock className="w-3.5 h-3.5" />
          )}
          导出 nndTF
        </Button>
        <Button size="sm" variant="ghost" onClick={handleExportDocx} disabled={busy === 'export'}>
          {busy === 'export' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          导出Word
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => exportBidDocumentHtml(project)}
        >
          导出HTML预览
        </Button>
        <input
          ref={ndcfInputRef}
          type="file"
          accept=".ndcf,.ndzf,.NDCF,.NDZF"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void handleImportNdcf(f)
            e.target.value = ''
          }}
        />
        <input
          ref={dirInputRef}
          type="file"
          accept=".doc,.docx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void handleImportDir(f)
            e.target.value = ''
          }}
        />
      </div>

      {/* 工程标题 */}
      <div className="bg-blue-50 border-b border-blue-100 px-4 py-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <FileText className="w-4 h-4 text-accent" />
          <span className="font-medium text-sm line-clamp-1">{project.projectName}</span>
          <Badge tone="info">{project.region}</Badge>
          {bid && (
            <Badge tone="neutral">匹配度 {bid.matchScore ?? 0}%</Badge>
          )}
          {project.tenderMeta && (
            <Badge tone="info">已关联 NDCF</Badge>
          )}
        </div>
        {project.tenderMeta && (
          <p className="text-[11px] text-muted mt-1">
            招标文件：{project.tenderMeta.sourceFileName}
            {project.tenderMeta.tenderProjectCode &&
              ` · 项目编号 ${project.tenderMeta.tenderProjectCode}`}
          </p>
        )}
      </div>

      {/* 三栏主体 */}
      <div className="flex-1 flex min-h-0">
        <div className="w-64 bg-surface border-r border-border shrink-0 flex flex-col">
          <BidDocDirectoryTree
            sections={project.sections}
            selectedId={selectedSectionId}
            onSelect={setSelectedSectionId}
          />
        </div>

        <div className="flex-1 flex flex-col min-w-0 bg-white">
          {selectedSection ? (
            <>
              <div className="px-4 py-2 border-b border-border flex items-center justify-between bg-slate-50">
                <div>
                  <p className="font-medium">{selectedSection.title}</p>
                  <p className="text-[11px] text-muted">
                    {selectedSection.volume}
                    {selectedSection.required && ' · 必填节点'}
                    {selectedSection.contentKind === 'html' && ' · HTML 表单'}
                    {selectedSection.contentKind === 'word-template' && ' · Word 模板'}
                    {selectedSection.contentKind === 'scan-upload' && ' · 扫描件上传'}
                    {selectedSection.contentKind === 'scan-folder' && ' · 扫描件目录'}
                    {selectedSection.contentKind === 'bill-quantity' && ' · 工程量清单'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => contentInputRef.current?.click()}
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    导入Word正文
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => attachInputRef.current?.click()}
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    导入附件
                  </Button>
                </div>
                <input
                  ref={contentInputRef}
                  type="file"
                  accept=".doc,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void handleImportContent(f)
                    e.target.value = ''
                  }}
                />
                <input
                  ref={attachInputRef}
                  type="file"
                  accept=".doc,.docx,.pdf,.jpg,.jpeg,.png,.xls,.xlsx,.dwg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f && currentPhone && projectId && selectedSectionId) {
                      void addAttachment(currentPhone, projectId, selectedSectionId, f)
                    }
                    e.target.value = ''
                  }}
                />
              </div>

              <BidDocSectionPanel
                section={selectedSection}
                contentDraft={contentDraft}
                onContentChange={setContentDraft}
                onImportWord={() => contentInputRef.current?.click()}
                onImportAttachment={() => attachInputRef.current?.click()}
              />

              {selectedSection.attachments.length > 0 && (
                <div className="border-t border-border px-4 py-2 bg-slate-50">
                  <p className="text-[11px] text-muted mb-2">已导入附件</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedSection.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 bg-white border border-border rounded px-2 py-1 text-xs"
                      >
                        {att.dataUrl ? (
                          <img src={att.dataUrl} alt="" className="w-8 h-8 object-cover rounded" />
                        ) : (
                          <Paperclip className="w-3.5 h-3.5 text-muted" />
                        )}
                        <span className="max-w-[120px] truncate">{att.fileName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            currentPhone &&
                            projectId &&
                            removeAttachment(currentPhone, projectId, selectedSection.id, att.id)
                          }
                          className="text-muted hover:text-warning"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted text-sm">
              请在左侧选择目录节点
            </div>
          )}
        </div>

        {showCheck && (
          <div className="w-72 bg-surface border-l border-border shrink-0">
            <BidDocCheckPanel
              report={project.checkReport}
              onRunCheck={handleCheck}
              checking={busy === 'check'}
              onJumpSection={setSelectedSectionId}
            />
          </div>
        )}
      </div>

      {/* 状态栏 */}
      <div className="bg-slate-100 border-t border-border px-4 py-1 flex items-center gap-4 text-[11px] text-muted shrink-0">
        <span>
          节点：{selectedSection?.title ?? '—'}
        </span>
        <span>
          进度：{filledCount}/{project.sections.length} 节
        </span>
        <span>
          预估页数：{project.checkReport?.estimatedPages ?? '—'}
        </span>
        <span className="flex-1" />
        <span className={cn(project.checkReport?.passed && 'text-match-high')}>
          {project.checkReport
            ? project.checkReport.passed
              ? '检查通过'
              : `待修正 ${project.checkReport.items.filter((i) => i.severity === 'error').length} 项`
            : '未检查'}
        </span>
      </div>
    </div>
  )
}
