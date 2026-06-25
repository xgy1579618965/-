import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAppStore } from '@/store/useAppStore'

export function LoginPage() {
  const navigate = useNavigate()
  const login = useAppStore((s) => s.login)
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isAuthenticated) navigate('/', { replace: true })
  }, [isAuthenticated, navigate])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(phone.trim(), password)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex flex-1 bg-primary items-center justify-center p-12">
        <div className="max-w-md text-white">
          <div className="flex items-center gap-3 mb-8">
            <Building2 className="w-10 h-10" />
            <div>
              <h1 className="text-2xl font-semibold">闽建标讯</h1>
              <p className="text-white/60 text-sm">福建建企标讯通</p>
            </div>
          </div>
          <h2 className="text-xl font-medium mb-4">福建省建筑标讯智能匹配平台</h2>
          <ul className="space-y-3 text-white/70 text-sm">
            <li>· 聚合福建省 9 地市公共资源交易标讯</li>
            <li>· 基于企业真实资质自动匹配项目</li>
            <li>· 注册时对接监管平台校验企业身份</li>
          </ul>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <form onSubmit={handleLogin} className="w-full max-w-sm space-y-6">
          <div className="lg:hidden flex items-center gap-2 mb-4">
            <Building2 className="w-6 h-6 text-primary" />
            <span className="font-semibold text-primary">闽建标讯</span>
          </div>
          <div>
            <h2 className="text-xl font-semibold">欢迎回来</h2>
            <p className="text-muted text-sm mt-1">使用注册手机号登录</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-warning text-sm px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <Input
            label="手机号"
            placeholder="注册时使用的手机号"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <Input
            label="密码"
            type="password"
            placeholder="请输入密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                登录中…
              </>
            ) : (
              '登 录'
            )}
          </Button>
          <p className="text-center text-sm text-muted">
            还没有账号？{' '}
            <Link to="/register" className="text-accent hover:underline">
              立即注册
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
