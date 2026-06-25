import { Download, FileText, Paperclip, Upload } from 'lucide-react'
import type { BidDocSection } from '@/types/bidDocument'
import { Button } from '@/components/ui/Button'

interface BidDocSectionPanelProps {
  section: BidDocSection
  contentDraft: string
  onContentChange: (value: string) => void
  onImportWord: () => void
  onImportAttachment: () => void
}

function SourceAttachments({ section }: { section: BidDocSection }) {
  const sources = section.attachments.filter((a) => a.dataUrl)
  if (sources.length === 0) return null

  return (
    <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-4 space-y-2">
      <p className="text-xs font-medium text-blue-900">招标文件原文附件</p>
      <div className="flex flex-wrap gap-2">
        {sources.map((att) => (
          <a
            key={att.id}
            href={att.dataUrl}
            download={att.fileName}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-3 py-1.5 text-xs text-blue-800 hover:bg-blue-50"
          >
            <Download className="w-3.5 h-3.5" />
            {att.fileName}
          </a>
        ))}
      </div>
    </div>
  )
}

export function BidDocSectionPanel({
  section,
  contentDraft,
  onContentChange,
  onImportWord,
  onImportAttachment,
}: BidDocSectionPanelProps) {
  if (section.contentKind === 'html' && section.contentHtml) {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-100 text-[11px] text-amber-900">
          以下为招标文件中的开标一览表原文（已注入项目信息与报价行），可直接在表单中填写。
        </div>
        <iframe
          title={section.title}
          srcDoc={section.contentHtml}
          className="flex-1 w-full border-0 bg-white min-h-[360px]"
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
      </div>
    )
  }

  if (section.contentKind === 'scan-folder') {
    return (
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-xl space-y-3 text-sm text-text">
          <p className="font-medium">{section.title}</p>
          <p className="text-muted leading-relaxed">{section.content}</p>
          <p className="text-[11px] text-muted">
            在新点软件中，此节点为扫描件目录容器；请展开左侧子节点，分别上传对应扫描件。
          </p>
        </div>
      </div>
    )
  }

  if (section.contentKind === 'scan-upload') {
    return (
      <div className="flex-1 p-6 overflow-y-auto space-y-4">
        <div className="max-w-xl space-y-2">
          <p className="font-medium">{section.title}</p>
          <p className="text-sm text-muted leading-relaxed">{section.content}</p>
        </div>
        <SourceAttachments section={section} />
        <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-3">
          <Upload className="w-8 h-8 mx-auto text-muted" />
          <p className="text-sm">上传扫描件（PDF / JPG / PNG）</p>
          <Button size="sm" variant="secondary" onClick={onImportAttachment}>
            <Paperclip className="w-3.5 h-3.5" />
            选择文件上传
          </Button>
        </div>
        {section.attachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] text-muted">已上传文件</p>
            <div className="flex flex-wrap gap-2">
              {section.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 bg-slate-50 border border-border rounded px-2 py-1 text-xs"
                >
                  {att.dataUrl && att.mimeType.startsWith('image/') ? (
                    <img src={att.dataUrl} alt="" className="w-10 h-10 object-cover rounded" />
                  ) : (
                    <FileText className="w-4 h-4 text-muted" />
                  )}
                  <span>{att.fileName}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  if (section.contentKind === 'bill-quantity') {
    return (
      <div className="flex-1 p-6 overflow-y-auto space-y-4">
        <div className="max-w-xl space-y-2">
          <p className="font-medium">{section.title}</p>
          <p className="text-sm text-muted leading-relaxed">{section.content}</p>
        </div>
        <SourceAttachments section={section} />
        <Button size="sm" variant="secondary" onClick={onImportWord}>
          <Upload className="w-3.5 h-3.5" />
          导入已编制清单 Word
        </Button>
      </div>
    )
  }

  if (section.contentKind === 'word-template') {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        <div className="p-4 space-y-4 overflow-y-auto">
          <p className="text-sm text-muted leading-relaxed">{section.content}</p>
          <SourceAttachments section={section} />
          <Button size="sm" variant="secondary" onClick={onImportWord}>
            <Upload className="w-3.5 h-3.5" />
            导入 Word 正文
          </Button>
        </div>
        <textarea
          value={contentDraft}
          onChange={(e) => onContentChange(e.target.value)}
          className="flex-1 w-full p-4 resize-none outline-none font-serif text-sm leading-relaxed border-t border-border min-h-[200px]"
          placeholder="在此填写本节点正文内容…"
          spellCheck={false}
        />
      </div>
    )
  }

  return (
    <textarea
      value={contentDraft}
      onChange={(e) => onContentChange(e.target.value)}
      className="flex-1 w-full p-4 resize-none outline-none font-serif text-sm leading-relaxed"
      placeholder="在此编辑本节点正文，或使用「导入 Word 正文」导入已有文档…"
      spellCheck={false}
    />
  )
}
