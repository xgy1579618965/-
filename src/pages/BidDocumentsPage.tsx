import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FilePlus, FolderOpen, Trash2, PenLine, Clock, FileUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { parseNdcfFile } from '@/api/bidDocuments'
import { useAppStore } from '@/store/useAppStore'
import { useBidDocStore } from '@/store/useBidDocStore'
import type { BidDocProjectStatus } from '@/types/bidDocument'

const statusLabels: Record<BidDocProjectStatus, string> = {
  draft: '编制中',
  checked: '已检查',
  ready: '可导出',
  submitted: '已投标',
}

const statusTone: Record<BidDocProjectStatus, 'neutral' | 'info' | 'success' | 'warning'> = {
  draft: 'neutral',
  checked: 'warning',
  ready: 'success',
  submitted: 'info',
}

export function BidDocumentsPage() {
  const navigate = useNavigate()
  const currentPhone = useAppStore((s) => s.currentPhone)
  const company = useAppStore((s) => s.company)
  const qualifications = useAppStore((s) => s.qualifications)
  const getProjects = useBidDocStore((s) => s.getProjects)
  const createProject = useBidDocStore((s) => s.createProject)
  const importFromNdcf = useBidDocStore((s) => s.importFromNdcf)
  const deleteProject = useBidDocStore((s) => s.deleteProject)
  const ndcfCreateRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const projects = useMemo(
    () =>
      getProjects(currentPhone).sort((a, b) =>
        b.lastOpenedAt.localeCompare(a.lastOpenedAt),
      ),
    [getProjects, currentPhone],
  )

  const handleCreateFromNdcf = async (file: File) => {
    if (!currentPhone) return
    setImporting(true)
    try {
      const data = await parseNdcfFile(file)
      const id = createProject(currentPhone, {
        company,
        qualifications,
        projectName: data.projectName,
        autofill: false,
      })
      importFromNdcf(currentPhone, id, data, { company, qualifications })
      navigate(`/bid-maker/${id}`)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'NDCF 导入失败')
    } finally {
      setImporting(false)
    }
  }

  const handleNew = () => {
    if (!currentPhone) return
    const id = createProject(currentPhone, {
      company,
      qualifications,
      autofill: true,
    })
    navigate(`/bid-maker/${id}`)
  }

  const handleDelete = (id: string) => {
    if (!currentPhone) return
    deleteProject(currentPhone, id)
    setConfirmDelete(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">标书制作</h1>
          <p className="text-muted text-sm mt-0.5">
            导入 NDCF 招标文件 · 导出 ndTF / nndTF 投标文件（福建新点格式）
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => ndcfCreateRef.current?.click()} disabled={importing}>
            <FileUp className="w-4 h-4" />
            {importing ? '导入中…' : '从 NDCF 新建'}
          </Button>
          <Button onClick={handleNew}>
            <FilePlus className="w-4 h-4" />
            新建工程
          </Button>
        </div>
        <input
          ref={ndcfCreateRef}
          type="file"
          accept=".ndcf,.ndzf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void handleCreateFromNdcf(f)
            e.target.value = ''
          }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface border border-border rounded-lg p-4">
          <p className="text-xs text-muted">我的工程</p>
          <p className="text-2xl font-semibold mt-1">{projects.length}</p>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4">
          <p className="text-xs text-muted">可导出</p>
          <p className="text-2xl font-semibold mt-1 text-match-high">
            {projects.filter((p) => p.status === 'ready').length}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-lg p-4">
          <p className="text-xs text-muted">编制中</p>
          <p className="text-2xl font-semibold mt-1">
            {projects.filter((p) => p.status === 'draft').length}
          </p>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-16 text-center">
          <FolderOpen className="w-12 h-12 text-muted/40 mx-auto mb-4" />
          <p className="text-muted text-sm">暂无标书工程</p>
          <p className="text-muted/70 text-xs mt-1 mb-4">
            从标讯详情点击「制作标书」自动关联项目，或在此新建空白工程
          </p>
          <Button onClick={handleNew}>新建第一个工程</Button>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-muted text-xs">
                <th className="text-left px-4 py-3 font-medium">工程名称</th>
                <th className="text-left px-4 py-3 font-medium w-28">状态</th>
                <th className="text-left px-4 py-3 font-medium w-24">地市</th>
                <th className="text-left px-4 py-3 font-medium w-36">最近打开</th>
                <th className="w-32" />
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-primary-light/30">
                  <td className="px-4 py-3">
                    <p className="font-medium line-clamp-1">{p.projectName}</p>
                    <p className="text-xs text-muted mt-0.5">招标人：{p.tenderer}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone[p.status]}>{statusLabels[p.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.region}</td>
                  <td className="px-4 py-3 text-muted text-xs whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(p.lastOpenedAt).toLocaleString('zh-CN')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link to={`/bid-maker/${p.id}`}>
                        <Button size="sm" variant="secondary">
                          <PenLine className="w-3.5 h-3.5" />
                          打开
                        </Button>
                      </Link>
                      {confirmDelete === p.id ? (
                        <>
                          <Button size="sm" variant="danger" onClick={() => handleDelete(p.id)}>
                            确认
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>
                            取消
                          </Button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(p.id)}
                          className="p-1.5 text-muted hover:text-warning rounded"
                          title="删除工程"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-xs text-blue-900 space-y-1">
        <p className="font-medium">福建新点格式工作流</p>
        <p>· 导入：平台下载的 .ndcf / .ndzf 招标文件（自动解析 ZBProject 目录）</p>
        <p>· 导出 ndTF：加密投标文件（上传平台用，需配合 CA 签章后在新点软件最终加密）</p>
        <p>· 导出 nndTF：非加密投标文件（本地检查、解密测试用）</p>
        <p>· 若 NDCF 为厂商加密包无法解析，请先用新点制作软件打开后再导出目录 XML，或联系管理员提供样例文件以完善解析器</p>
      </div>
    </div>
  )
}
