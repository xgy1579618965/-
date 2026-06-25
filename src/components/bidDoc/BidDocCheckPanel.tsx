import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { BidDocCheckReport } from '@/types/bidDocument'
import { cn } from '@/lib/utils'

interface BidDocCheckPanelProps {
  report: BidDocCheckReport | null | undefined
  onJumpSection?: (sectionId: string) => void
  onRunCheck?: () => void
  checking?: boolean
}

const iconMap = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
}

const toneMap = {
  error: 'text-red-600 bg-red-50 border-red-200',
  warning: 'text-amber-700 bg-amber-50 border-amber-200',
  info: 'text-blue-700 bg-blue-50 border-blue-200',
}

export function BidDocCheckPanel({
  report,
  onJumpSection,
  onRunCheck,
  checking,
}: BidDocCheckPanelProps) {
  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between">
        <p className="text-xs font-semibold text-muted">标书检查 / 清标</p>
        {onRunCheck && (
          <button
            type="button"
            onClick={onRunCheck}
            disabled={checking}
            className="text-[11px] text-accent hover:underline disabled:opacity-50"
          >
            {checking ? '检查中…' : '重新检查'}
          </button>
        )}
      </div>

      {!report ? (
        <div className="flex-1 flex items-center justify-center p-4 text-center">
          <p className="text-xs text-muted">
            点击工具栏「标书检查」检查目录完整性、资格审查响应及签章提醒。
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div
            className={cn(
              'rounded-lg border p-3 text-center',
              report.passed
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-amber-50 border-amber-200',
            )}
          >
            {report.passed ? (
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-1" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto mb-1" />
            )}
            <p className="text-sm font-medium">
              {report.passed ? '检查通过' : '存在问题，请修正后重新检查'}
            </p>
            <p className="text-[11px] text-muted mt-1">
              已填 {report.filledSections}/{report.totalSections} 节 · 预估 {report.estimatedPages} 页
            </p>
          </div>

          <div className="space-y-2">
            {report.items.map((item) => {
              const Icon = iconMap[item.severity]
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.sectionId || !onJumpSection}
                  onClick={() => item.sectionId && onJumpSection?.(item.sectionId)}
                  className={cn(
                    'w-full text-left rounded border p-2 text-xs transition-opacity',
                    toneMap[item.severity],
                    item.sectionId && onJumpSection && 'hover:opacity-90 cursor-pointer',
                  )}
                >
                  <div className="flex items-start gap-1.5">
                    <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">{item.title}</p>
                      <p className="mt-0.5 opacity-90">{item.message}</p>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
