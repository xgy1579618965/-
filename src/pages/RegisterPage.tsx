import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react'
import {
  verifyCompanyByCreditCode,
  type PlatformCompanyInfo,
} from '@/api/platform'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DEMO_CREDIT_CODES } from '@/data/mockQualifications'
import {
  isValidCreditCode,
  isValidPassword,
  isValidPhone,
  normalizeCreditCode,
} from '@/lib/creditCode'
import { useAppStore } from '@/store/useAppStore'

type Step = 1 | 2 | 3

const STEPS = [
  { num: 1, label: '填写信息' },
  { num: 2, label: '校验企业' },
  { num: 3, label: '完成注册' },
]

export function RegisterPage() {
  const navigate = useNavigate()
  const register = useAppStore((s) => s.register)
  const cacheRegistrationCompany = useAppStore((s) => s.cacheRegistrationCompany)
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)

  useEffect(() => {
    if (isAuthenticated) navigate('/', { replace: true })
  }, [isAuthenticated, navigate])

  const [step, setStep] = useState<Step>(1)
  const [creditCode, setCreditCode] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [contact, setContact] = useState('')
  const [companyInfo, setCompanyInfo] = useState<PlatformCompanyInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleVerify = async () => {
    setError('')
    const code = normalizeCreditCode(creditCode)

    if (!isValidCreditCode(code)) {
      setError('统一社会信用代码格式不正确（18 位）')
      return
    }
    if (!isValidPhone(phone)) {
      setError('请输入正确的 11 位手机号')
      return
    }
    if (!isValidPassword(password)) {
      setError('密码至少 6 位')
      return
    }
    if (!contact.trim()) {
      setError('请填写联系人姓名')
      return
    }

    setLoading(true)
    try {
      const res = await verifyCompanyByCreditCode(code)
      if (!res.data.name?.trim()) {
        setError('监管平台未返回企业名称，请确认信用代码或稍后重试')
        return
      }
      cacheRegistrationCompany({
        phone: phone.trim(),
        creditCode: code,
        company: res.data,
      })
      setCompanyInfo(res.data)
      setStep(2)
    } catch (e) {
      setError(e instanceof Error ? e.message : '查询失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  const handleComplete = () => {
    if (!companyInfo) return
    try {
      register({
        phone,
        password,
        contact: contact.trim(),
        company: {
          creditCode: companyInfo.creditCode,
          name: companyInfo.name,
          region: companyInfo.region,
          contact: contact.trim(),
          phone: phone.trim(),
          legalPerson: companyInfo.legalPerson,
          registeredCapital: companyInfo.registeredCapital,
          establishedDate: companyInfo.establishedDate,
          address: companyInfo.address,
        },
        qualifications: [],
      })
      setStep(3)
      setTimeout(() => navigate('/'), 1500)
    } catch (e) {
      setError(e instanceof Error ? e.message : '注册失败')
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
              <p className="text-white/60 text-sm">企业注册</p>
            </div>
          </div>
          <h2 className="text-lg font-medium mb-4">注册流程</h2>
          <ol className="space-y-4 text-sm text-white/80">
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0 text-xs">1</span>
              填写统一社会信用代码与账号信息
            </li>
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0 text-xs">2</span>
              后端调用全国建筑市场监管平台校验并回填企业信息
            </li>
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0 text-xs">3</span>
              完成注册，资质可在「资质中心」后续录入
            </li>
          </ol>
          <div className="mt-8 p-4 bg-white/10 rounded-lg text-xs text-white/70">
            <p className="font-medium text-white/90 mb-2">示例信用代码（四库一平台实时查询）</p>
            {DEMO_CREDIT_CODES.map((d) => (
              <p key={d.code} className="font-mono mt-1">{d.code} · {d.name}</p>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 overflow-y-auto">
        <div className="w-full max-w-lg space-y-6">
          <div className="lg:hidden flex items-center gap-2">
            <Building2 className="w-6 h-6 text-primary" />
            <span className="font-semibold text-primary">闽建标讯 · 注册</span>
          </div>

          <div className="flex items-center gap-1">
            {STEPS.map((s, i) => (
              <div key={s.num} className="flex items-center gap-1 flex-1">
                <div
                  className={`flex items-center gap-1.5 text-xs ${
                    step >= s.num ? 'text-primary font-medium' : 'text-muted'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                      step > s.num
                        ? 'bg-match-high text-white'
                        : step === s.num
                          ? 'bg-primary text-white'
                          : 'bg-border text-muted'
                    }`}
                  >
                    {step > s.num ? '✓' : s.num}
                  </span>
                  <span className="hidden sm:inline">{s.label}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <ChevronRight className="w-3 h-3 text-muted shrink-0" />
                )}
              </div>
            ))}
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-warning text-sm px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold">企业注册</h2>
                <p className="text-muted text-sm mt-1">
                  输入统一社会信用代码，我们将从监管平台验证企业身份
                </p>
              </div>
              <Input
                label="统一社会信用代码"
                placeholder="18 位统一社会信用代码"
                value={creditCode}
                onChange={(e) => setCreditCode(e.target.value.toUpperCase())}
                maxLength={18}
              />
              <Input
                label="手机号"
                placeholder="11 位手机号（登录账号）"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Input
                label="密码"
                type="password"
                placeholder="至少 6 位"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Input
                label="联系人"
                placeholder="投标负责人姓名"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
              <Button className="w-full" onClick={handleVerify} disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    正在查询监管平台…
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    校验信用代码并查询企业
                  </>
                )}
              </Button>
            </div>
          )}

          {step === 2 && companyInfo && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-match-high">
                <ShieldCheck className="w-5 h-5" />
                <span className="font-medium text-sm">监管平台校验通过</span>
              </div>
              <Card>
                <CardHeader>企业基本信息（监管平台回填）</CardHeader>
                <CardBody>
                  <dl className="space-y-2.5 text-sm">
                    {[
                      ['企业名称', companyInfo.name],
                      ['统一社会信用代码', companyInfo.creditCode],
                      ['注册地', companyInfo.region],
                      ['法定代表人', companyInfo.legalPerson],
                      ['注册资本', companyInfo.registeredCapital],
                      ['成立日期', companyInfo.establishedDate],
                      ['注册地址', companyInfo.address],
                    ].map(([k, v]) => (
                      <div key={k} className="flex gap-2">
                        <dt className="text-muted w-28 shrink-0">{k}</dt>
                        <dd className="font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs text-muted mt-4">
                    数据来源：全国建筑市场监管公共服务平台（jzsc.mohurd.gov.cn）
                  </p>
                  <p className="text-xs text-muted mt-2">
                    企业名称已自动保存，完成注册后登录即可直接展示。资质证书可在「资质中心」录入或同步。
                  </p>
                </CardBody>
              </Card>
              <div className="flex gap-3">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  返回修改
                </Button>
                <Button className="flex-1" onClick={handleComplete}>
                  确认并完成注册
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="text-center py-8 space-y-4">
              <CheckCircle2 className="w-16 h-16 text-match-high mx-auto" />
              <h2 className="text-xl font-semibold">注册成功</h2>
              <p className="text-muted text-sm">正在进入工作台…</p>
            </div>
          )}

          {step < 3 && (
            <p className="text-center text-sm text-muted">
              已有账号？{' '}
              <Link to="/login" className="text-accent hover:underline">
                去登录
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
