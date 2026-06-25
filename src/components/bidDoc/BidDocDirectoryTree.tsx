import { ChevronDown, ChevronRight, FileText, Circle } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { BidDocSection } from '@/types/bidDocument'
import { cn } from '@/lib/utils'

interface BidDocDirectoryTreeProps {
  sections: BidDocSection[]
  selectedId: string | null
  onSelect: (sectionId: string) => void
}

function isFilled(section: BidDocSection): boolean {
  return section.content.trim().length > 0 || section.attachments.length > 0
}

export function BidDocDirectoryTree({
  sections,
  selectedId,
  onSelect,
}: BidDocDirectoryTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const roots = useMemo(
    () => sections.filter((s) => s.parentId === null).sort((a, b) => a.order - b.order),
    [sections],
  )

  const childrenOf = (parentId: string) =>
    sections.filter((s) => s.parentId === parentId).sort((a, b) => a.order - b.order)

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const renderNode = (section: BidDocSection, depth: number) => {
    const children = childrenOf(section.id)
    const hasChildren = children.length > 0
    const isCollapsed = collapsed.has(section.id)
    const filled = isFilled(section)
    const selected = selectedId === section.id

    return (
      <div key={section.id}>
        <button
          type="button"
          onClick={() => onSelect(section.id)}
          className={cn(
            'w-full flex items-center gap-1 py-1 px-2 text-left text-xs rounded transition-colors',
            selected ? 'bg-blue-100 text-blue-900' : 'hover:bg-slate-100 text-text',
          )}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          {hasChildren ? (
            <span
              role="presentation"
              onClick={(e) => {
                e.stopPropagation()
                toggle(section.id)
              }}
              className="shrink-0 p-0.5"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </span>
          ) : (
            <span className="w-4" />
          )}
          <Circle
            className={cn(
              'w-2 h-2 shrink-0 fill-current',
              filled ? 'text-emerald-500' : section.required ? 'text-red-400' : 'text-slate-300',
            )}
          />
          <span className="truncate flex-1">{section.title}</span>
          {section.attachments.length > 0 && (
            <FileText className="w-3 h-3 text-muted shrink-0" />
          )}
        </button>
        {hasChildren && !isCollapsed && children.map((c) => renderNode(c, depth + 1))}
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto py-2">
      <p className="px-3 py-1 text-[10px] font-semibold text-muted uppercase tracking-wide">
        投标文件目录
      </p>
      {roots.map((root) => renderNode(root, 0))}
    </div>
  )
}
