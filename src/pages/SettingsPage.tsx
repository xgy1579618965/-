import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { useAppStore } from '@/store/useAppStore'
import type { DataSource, NotificationSettings } from '@/data/dataSources'

interface SettingsDraft {
  dataSources: DataSource[]
  notificationSettings: NotificationSettings
  minDisplayScore: number
}

function buildDraftFromStore(
  dataSources: DataSource[],
  notificationSettings: NotificationSettings,
  minDisplayScore: number,
): SettingsDraft {
  return {
    dataSources: dataSources.map((s) => ({ ...s, matchSources: [...s.matchSources] })),
    notificationSettings: { ...notificationSettings },
    minDisplayScore,
  }
}

export function SettingsPage() {
  const storedSources = useAppStore((s) => s.dataSources)
  const storedNotifications = useAppStore((s) => s.notificationSettings)
  const storedMinScore = useAppStore((s) => s.minDisplayScore)
  const saveSettings = useAppStore((s) => s.saveSettings)
  const company = useAppStore((s) => s.company)
  const currentPhone = useAppStore((s) => s.currentPhone)
  const updateCompany = useAppStore((s) => s.updateCompany)
  const refreshCompanyProfile = useAppStore((s) => s.refreshCompanyProfile)

  const [draft, setDraft] = useState<SettingsDraft>(() =>
    buildDraftFromStore(storedSources, storedNotifications, storedMinScore),
  )
  const [saved, setSaved] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [refreshingCompany, setRefreshingCompany] = useState(false)
  const [companyRefreshMsg, setCompanyRefreshMsg] = useState('')

  // 进入页面时与 store 同步（例如从其他标签页更新了 localStorage）
  useEffect(() => {
    setDraft(buildDraftFromStore(storedSources, storedNotifications, storedMinScore))
    setDirty(false)
  }, [storedSources, storedNotifications, storedMinScore])

  const updateDraft = (partial: Partial<SettingsDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }))
    setDirty(true)
    setSaved(false)
  }

  const toggleSource = (id: string) => {
    updateDraft({
      dataSources: draft.dataSources.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s,
      ),
    })
  }

  const handleSave = () => {
    saveSettings({
      dataSources: draft.dataSources,
      notificationSettings: draft.notificationSettings,
      minDisplayScore: draft.minDisplayScore,
    })
    setDirty(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const handleReset = () => {
    setDraft(buildDraftFromStore(storedSources, storedNotifications, storedMinScore))
    setDirty(false)
    setSaved(false)
  }

  const handleRefreshCompany = async () => {
    setRefreshingCompany(true)
    setCompanyRefreshMsg('')
    const ok = await refreshCompanyProfile()
    setRefreshingCompany(false)
    setCompanyRefreshMsg(
      ok ? '已从监管平台更新企业信息' : '暂时无法从监管平台获取，请稍后重试或手动填写',
    )
    setTimeout(() => setCompanyRefreshMsg(''), 4000)
  }

  const enabledCount = storedSources.filter((s) => s.enabled).length

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-xl font-semibold">系统设置</h1>
        <p className="text-muted text-sm mt-0.5">配置数据源、匹配规则与消息通知</p>
      </div>

      {/* 当前生效配置摘要 */}
      <div className="bg-primary-light rounded-lg border border-border px-4 py-3 text-sm space-y-2">
        <p className="font-medium text-primary">当前生效配置</p>
        <div className="flex flex-wrap gap-2">
          <Badge tone="info">已启用 {enabledCount} 个数据源</Badge>
          <Badge tone={storedNotifications.notifyEmail ? 'success' : 'neutral'}>
            邮件通知：{storedNotifications.notifyEmail ? '开' : '关'}
          </Badge>
          <Badge tone={storedNotifications.notifyHighMatch ? 'success' : 'neutral'}>
            高匹配推送：{storedNotifications.notifyHighMatch ? '开' : '关'}
          </Badge>
          <Badge tone="neutral">
            开标提醒：提前 {storedNotifications.reminderDays} 天
          </Badge>
          <Badge tone="neutral">最低匹配度：{storedMinScore}%</Badge>
        </div>
        {dirty && (
          <p className="text-xs text-match-mid">有未保存的更改，请点击「保存设置」使其生效</p>
        )}
      </div>

      <Card>
        <CardHeader>数据源配置</CardHeader>
        <CardBody className="space-y-3">
          {draft.dataSources.map((source) => (
            <label
              key={source.id}
              className="flex items-center justify-between py-2 border-b border-border last:border-0 cursor-pointer"
            >
              <span className="text-sm">{source.name}</span>
              <input
                type="checkbox"
                checked={source.enabled}
                onChange={() => toggleSource(source.id)}
                className="w-4 h-4 accent-accent"
              />
            </label>
          ))}
          <p className="text-xs text-muted pt-1">
            关闭数据源后，标讯中心将不再展示来自该平台的公告（保存后生效）
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>匹配规则</CardHeader>
        <CardBody className="space-y-4">
          <Select
            label="最低展示匹配度（%）"
            value={String(draft.minDisplayScore)}
            onChange={(e) =>
              updateDraft({ minDisplayScore: Number(e.target.value) })
            }
            options={[
              { value: '0', label: '全部展示' },
              { value: '40', label: '40% 以上' },
              { value: '60', label: '60% 以上' },
              { value: '85', label: '85% 以上（仅高匹配）' },
            ]}
          />
          <p className="text-xs text-muted">
            智能匹配页面将隐藏低于此阈值的项目。资质过期项目不计入匹配。
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>消息通知</CardHeader>
        <CardBody className="space-y-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.notificationSettings.notifyEmail}
              onChange={(e) =>
                updateDraft({
                  notificationSettings: {
                    ...draft.notificationSettings,
                    notifyEmail: e.target.checked,
                  },
                })
              }
              className="w-4 h-4 accent-accent"
            />
            <div>
              <p className="text-sm">邮件通知</p>
              <p className="text-xs text-muted">发送至企业联系邮箱</p>
            </div>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.notificationSettings.notifyHighMatch}
              onChange={(e) =>
                updateDraft({
                  notificationSettings: {
                    ...draft.notificationSettings,
                    notifyHighMatch: e.target.checked,
                  },
                })
              }
              className="w-4 h-4 accent-accent"
            />
            <div>
              <p className="text-sm">高匹配新项目即时推送</p>
              <p className="text-xs text-muted">匹配度 ≥85% 的新标讯发布时通知</p>
            </div>
          </label>
          <Select
            label="开标截止提醒（提前天数）"
            value={String(draft.notificationSettings.reminderDays)}
            onChange={(e) =>
              updateDraft({
                notificationSettings: {
                  ...draft.notificationSettings,
                  reminderDays: Number(e.target.value),
                },
              })
            }
            options={[
              { value: '1', label: '1 天' },
              { value: '3', label: '3 天' },
              { value: '7', label: '7 天' },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <span>企业信息</span>
          <Button
            variant="secondary"
            className="text-xs h-8"
            onClick={() => void handleRefreshCompany()}
            disabled={refreshingCompany}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingCompany ? 'animate-spin' : ''}`} />
            从监管平台刷新
          </Button>
        </CardHeader>
        <CardBody className="space-y-4">
          <Input
            label="企业名称"
            value={company.name}
            onChange={(e) => updateCompany({ name: e.target.value })}
          />
          <Input
            label="联系人"
            value={company.contact}
            onChange={(e) => updateCompany({ contact: e.target.value })}
          />
          <Input
            label="联系电话"
            value={company.phone}
            onChange={(e) => updateCompany({ phone: e.target.value })}
          />
          <p className="text-xs text-muted">
            企业信息修改后立即生效并自动保存。登录账号为注册手机号
            {currentPhone ? `（${currentPhone}）` : ''}，与联系电话可分别维护。
          </p>
          {companyRefreshMsg && (
            <p className="text-xs text-match-high">{companyRefreshMsg}</p>
          )}
        </CardBody>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={!dirty}>
          保存设置
        </Button>
        {dirty && (
          <Button variant="secondary" onClick={handleReset}>
            撤销更改
          </Button>
        )}
        {saved && <span className="text-sm text-match-high">已保存，配置已生效</span>}
      </div>
    </div>
  )
}
