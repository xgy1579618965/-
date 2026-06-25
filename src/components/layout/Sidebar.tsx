import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  FileText,
  Award,
  Target,
  Star,
  Settings,
  LogOut,
  Building2,
  PenTool,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { isPlaceholderCompanyName, useAppStore } from '@/store/useAppStore'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: '工作台' },
  { to: '/bids', icon: FileText, label: '标讯中心' },
  { to: '/qualifications', icon: Award, label: '资质中心' },
  { to: '/matching', icon: Target, label: '智能匹配' },
  { to: '/bid-maker', icon: PenTool, label: '标书制作' },
  { to: '/favorites', icon: Star, label: '我的收藏' },
  { to: '/settings', icon: Settings, label: '系统设置' },
]

export function Sidebar() {
  const navigate = useNavigate()
  const logout = useAppStore((s) => s.logout)
  const company = useAppStore((s) => s.company)
  const displayName = isPlaceholderCompanyName(company.name)
    ? company.contact || '企业用户'
    : company.name

  return (
    <aside className="w-56 min-h-screen bg-primary flex flex-col shrink-0">
      <div className="px-5 py-6 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-white/10 flex items-center justify-center">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-tight">闽建标讯</p>
            <p className="text-white/50 text-[11px]">福建建企标讯通</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-0.5">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors',
                isActive
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-white/70 hover:bg-white/10 hover:text-white',
              )
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-white/10">
        <p className="text-white/50 text-[11px] truncate mb-2">{displayName}</p>
        <button
          type="button"
          onClick={() => {
            logout()
            navigate('/login')
          }}
          className="flex items-center gap-2 text-white/60 hover:text-white text-xs transition-colors w-full"
        >
          <LogOut className="w-3.5 h-3.5" />
          退出登录
        </button>
      </div>
    </aside>
  )
}
