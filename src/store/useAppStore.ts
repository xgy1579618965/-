import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { fetchBids } from '@/api/bids'
import { verifyCompanyByCreditCode } from '@/api/platform'
import {
  DEFAULT_DATA_SOURCES,
  DEFAULT_NOTIFICATION_SETTINGS,
  isBidFromEnabledSource,
} from '@/data/dataSources'
import type { DataSource, NotificationSettings } from '@/data/dataSources'
import { emptyCompany } from '@/data/mockQualifications'
import { getQualificationSeedForCreditCode } from '@/data/companyQualificationSeeds'
import { normalizeCreditCode } from '@/lib/creditCode'
import { bidMatchesLevelFilter, applyBidMatches, enrichBidWithMatch } from '@/lib/matching'
import { startBidEnrichmentPoll, stopBidEnrichmentPoll } from '@/lib/bidEnrichmentPoll'
import { daysUntilBidOpen, isBidSubmissionExpired, resolveBidOpenDate } from '@/lib/bidDates'
import { resolveNoticeType } from '@/lib/bidNoticeType'
import type {
  BidFilters,
  BidNotice,
  BidStatus,
  CompanyProfile,
  CompanyQualification,
  FavoriteItem,
  UserAccount,
  UserProfileSnapshot,
} from '@/types'
import { isMaintainedQualificationCategory } from '@/types'

interface AppSettings {
  dataSources: DataSource[]
  notificationSettings: NotificationSettings
  minDisplayScore: number
}

/** 注册校验通过时缓存的企业信息（按手机号+信用代码） */
export interface VerifiedCompanySnapshot {
  creditCode: string
  name: string
  region: string
  legalPerson: string
  registeredCapital: string
  establishedDate: string
  address: string
  verifiedAt: string
}

interface AppState {
  isAuthenticated: boolean
  currentPhone: string | null
  accounts: UserAccount[]
  profilesByUser: Record<string, UserProfileSnapshot>
  /** 注册校验成功后立即写入 localStorage，完成注册时作为企业名称来源 */
  registrationCompanyCache: Record<string, VerifiedCompanySnapshot>
  company: CompanyProfile
  qualifications: CompanyQualification[]
  favoritesByUser: Record<string, FavoriteItem[]>
  bids: BidNotice[]
  bidsLoading: boolean
  bidsRefreshing: boolean
  bidsError: string | null
  bidsMeta: {
    count: number
    total: number
    totalsByNoticeType?: { 招标公告: number; 变更公告: number }
    updatedAt: string | null
    source: string
    enrichmentPending?: number
  } | null
  dataSources: DataSource[]
  notificationSettings: NotificationSettings
  minDisplayScore: number
  /** 资质或标讯匹配重算后递增，驱动列表刷新 */
  matchRevision: number
  login: (phone: string, password: string) => Promise<void>
  logout: () => void
  register: (params: {
    phone: string
    password: string
    contact: string
    company: CompanyProfile
    qualifications: Omit<CompanyQualification, 'id' | 'status'>[]
  }) => void
  loadBids: (refresh?: boolean) => Promise<void>
  refreshBids: () => Promise<void>
  rematchAllBids: () => void
  updateCompany: (company: Partial<CompanyProfile>) => void
  addQualification: (q: Omit<CompanyQualification, 'id'>) => void
  updateQualification: (id: string, q: Partial<CompanyQualification>) => void
  removeQualification: (id: string) => void
  toggleFavorite: (bidId: string) => void
  setFavoriteStatus: (bidId: string, status: BidStatus) => void
  setBidReminder: (bidId: string, days: number) => void
  isFavorite: (bidId: string) => boolean
  getFavorites: () => FavoriteItem[]
  getEnrichedBids: () => BidNotice[]
  getBidById: (id: string) => BidNotice | undefined
  patchBid: (bid: BidNotice) => void
  filterBids: (filters: BidFilters, options?: { minScore?: number; favoritesOnly?: boolean }) => BidNotice[]
  saveSettings: (settings: Partial<AppSettings>) => void
  setMinDisplayScore: (score: number) => void
  getUpcomingReminders: () => BidNotice[]
  refreshCompanyProfile: () => Promise<boolean>
  importQualifications: (items: Omit<CompanyQualification, 'id' | 'status'>[]) => void
  cacheRegistrationCompany: (params: {
    phone: string
    creditCode: string
    company: Omit<VerifiedCompanySnapshot, 'verifiedAt' | 'creditCode'> & {
      creditCode?: string
    }
  }) => void
  getRegistrationCompany: (phone: string, creditCode: string) => VerifiedCompanySnapshot | undefined
}

function computeQualificationStatus(validTo: string): CompanyQualification['status'] {
  const days = Math.ceil((new Date(validTo).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  if (days < 0) return 'expired'
  if (days <= 30) return 'expiring'
  return 'valid'
}

function withStatus(items: Omit<CompanyQualification, 'id' | 'status'>[]): CompanyQualification[] {
  return items.map((q, i) => ({
    ...q,
    id: `qual-${Date.now()}-${i}`,
    status: computeQualificationStatus(q.validTo),
  }))
}

function syncProfileForPhone(
  profilesByUser: Record<string, UserProfileSnapshot>,
  phone: string,
  company: CompanyProfile,
  qualifications: CompanyQualification[],
): Record<string, UserProfileSnapshot> {
  return {
    ...profilesByUser,
    [phone]: { company, qualifications },
  }
}

const PLACEHOLDER_COMPANY_NAME = '待完善企业名称'

export function isPlaceholderCompanyName(name?: string | null): boolean {
  return !name?.trim() || name.trim() === PLACEHOLDER_COMPANY_NAME
}

function companyFromAccount(account: UserAccount): CompanyProfile {
  return {
    creditCode: account.creditCode,
    name: account.companyName ?? PLACEHOLDER_COMPANY_NAME,
    region: account.region ?? '福建省',
    contact: account.contact,
    phone: account.phone,
    legalPerson: account.legalPerson,
    registeredCapital: account.registeredCapital,
    establishedDate: account.establishedDate,
    address: account.address,
  }
}

function accountFromCompany(account: UserAccount, company: CompanyProfile): UserAccount {
  return {
    ...account,
    contact: company.contact,
    companyName: company.name,
    region: company.region,
    legalPerson: company.legalPerson,
    registeredCapital: company.registeredCapital,
    establishedDate: company.establishedDate,
    address: company.address,
  }
}

function qualificationsFromSeed(
  creditCode: string,
  phone: string,
): CompanyQualification[] {
  const seed = getQualificationSeedForCreditCode(creditCode)
  if (!seed?.length) return []
  return seed.map((q, i) => ({
    ...q,
    id: `qual-seed-${phone}-${i}`,
    status: computeQualificationStatus(q.validTo),
  }))
}

function filterMaintainedQualifications(items: CompanyQualification[]): CompanyQualification[] {
  return items.filter((q) => isMaintainedQualificationCategory(q.category))
}

function mergeQualificationsPreferExisting(
  primary: CompanyQualification[],
  fallback: CompanyQualification[],
): CompanyQualification[] {
  if (primary.length > 0) return filterMaintainedQualifications(primary)
  return filterMaintainedQualifications(fallback)
}

function restoreQualificationsForAccount(
  account: UserAccount,
  profile: UserProfileSnapshot | undefined,
  sessionQualifications: CompanyQualification[],
): CompanyQualification[] {
  const fromProfile = profile?.qualifications ?? []
  const fromSession = sessionQualifications ?? []
  const merged = mergeQualificationsPreferExisting(
    fromProfile.length > 0 ? fromProfile : fromSession,
    qualificationsFromSeed(account.creditCode, account.phone),
  )
  return merged
}

function registrationCacheKey(phone: string, creditCode: string): string {
  return `${phone.trim()}:${normalizeCreditCode(creditCode)}`
}

function companyProfileFromVerification(
  verified: VerifiedCompanySnapshot,
  contact: string,
  phone: string,
): CompanyProfile {
  return {
    creditCode: verified.creditCode,
    name: verified.name,
    region: verified.region || '福建省',
    contact,
    phone,
    legalPerson: verified.legalPerson,
    registeredCapital: verified.registeredCapital,
    establishedDate: verified.establishedDate,
    address: verified.address,
  }
}

function restoreSessionFromProfiles(state: {
  isAuthenticated: boolean
  currentPhone: string | null
  accounts: UserAccount[]
  profilesByUser: Record<string, UserProfileSnapshot>
  company: CompanyProfile
  qualifications: CompanyQualification[]
}): void {
  if (!state.isAuthenticated || !state.currentPhone) {
    if (state.isAuthenticated) {
      state.isAuthenticated = false
      state.currentPhone = null
    }
    return
  }

  const account = state.accounts.find((a) => a.phone === state.currentPhone)
  if (!account) {
    state.isAuthenticated = false
    state.currentPhone = null
    state.company = emptyCompany
    state.qualifications = []
    return
  }

  const profile = state.profilesByUser[state.currentPhone]
  state.company = pickCompanyForLogin(account, profile)
  state.qualifications = restoreQualificationsForAccount(
    account,
    profile,
    state.qualifications,
  )
  if (state.qualifications.length > 0) {
    state.profilesByUser = syncProfileForPhone(
      state.profilesByUser,
      state.currentPhone,
      state.company,
      state.qualifications,
    )
  }
}

function pickCompanyForLogin(
  account: UserAccount,
  profile?: UserProfileSnapshot,
): CompanyProfile {
  const fromAccount = companyFromAccount(account)
  const fromProfile = profile?.company

  if (fromProfile && !isPlaceholderCompanyName(fromProfile.name)) {
    return {
      ...fromAccount,
      ...fromProfile,
      contact: fromProfile.contact || account.contact,
      phone: account.phone,
    }
  }
  if (!isPlaceholderCompanyName(account.companyName)) {
    return fromAccount
  }
  return fromProfile ?? fromAccount
}

async function fetchCompanyFromPlatform(
  account: UserAccount,
): Promise<CompanyProfile | null> {
  try {
    const res = await verifyCompanyByCreditCode(account.creditCode)
    const data = res.data
    if (!data.name?.trim()) return null
    return {
      creditCode: data.creditCode || account.creditCode,
      name: data.name,
      region: data.region || account.region || '福建省',
      contact: account.contact,
      phone: account.phone,
      legalPerson: data.legalPerson,
      registeredCapital: data.registeredCapital,
      establishedDate: data.establishedDate,
      address: data.address,
    }
  } catch {
    return null
  }
}

function mergeDataSources(persisted: DataSource[] | undefined): DataSource[] {
  if (!persisted?.length) return DEFAULT_DATA_SOURCES
  return persisted.map((saved) => {
    const defaults = DEFAULT_DATA_SOURCES.find((d) => d.id === saved.id)
    if (!defaults) return saved
    const mergedSources = new Set([...defaults.matchSources, ...saved.matchSources])
    return { ...defaults, ...saved, matchSources: [...mergedSources] }
  })
}

let bidsFetchPromise: Promise<void> | null = null

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      currentPhone: null,
      accounts: [],
      profilesByUser: {},
      registrationCompanyCache: {},
      company: emptyCompany,
      qualifications: [],
      favoritesByUser: {},
      bids: [],
      bidsLoading: false,
      bidsRefreshing: false,
      bidsError: null,
      bidsMeta: null,
      dataSources: DEFAULT_DATA_SOURCES,
      notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
      minDisplayScore: 40,
      matchRevision: 0,

      rematchAllBids: () =>
        set((s) => ({
          bids: applyBidMatches(s.bids, s.qualifications),
          matchRevision: s.matchRevision + 1,
        })),

      loadBids: async (refresh = false) => {
        if (bidsFetchPromise) return bidsFetchPromise

        const hasBids = get().bids.length > 0
        set({
          bidsLoading: !hasBids,
          bidsRefreshing: hasBids,
          bidsError: null,
        })

        bidsFetchPromise = (async () => {
          try {
            const res = await fetchBids(refresh)
            const qualifications = get().qualifications
            set({
              bids: applyBidMatches(res.data, qualifications),
              bidsMeta: res.meta,
              bidsLoading: false,
              bidsRefreshing: false,
              matchRevision: get().matchRevision + 1,
            })
            if ((res.meta.enrichmentPending ?? 0) > 0) {
              startBidEnrichmentPoll(async () => {
                try {
                  const latest = await fetchBids(false)
                  set({
                    bids: applyBidMatches(latest.data, get().qualifications),
                    bidsMeta: latest.meta,
                    matchRevision: get().matchRevision + 1,
                  })
                  if ((latest.meta.enrichmentPending ?? 0) === 0) {
                    stopBidEnrichmentPoll()
                  }
                } catch {
                  /* 轮询失败忽略，下次再试 */
                }
              })
            } else {
              stopBidEnrichmentPoll()
            }
          } catch (err) {
            set({
              bidsLoading: false,
              bidsRefreshing: false,
              bidsError: err instanceof Error ? err.message : '标讯加载失败',
            })
          }
        })().finally(() => {
          bidsFetchPromise = null
        })

        return bidsFetchPromise
      },

      refreshBids: async () => get().loadBids(true),

      login: async (phone, password) => {
        const trimmedPhone = phone.trim()
        const account = get().accounts.find(
          (a) => a.phone === trimmedPhone && a.password === password,
        )
        if (!account) throw new Error('手机号或密码错误，请先注册')

        const profile = get().profilesByUser[trimmedPhone]
        let company = pickCompanyForLogin(account, profile)
        let qualifications = restoreQualificationsForAccount(account, profile, profile?.qualifications ?? [])

        set({
          isAuthenticated: true,
          currentPhone: trimmedPhone,
          company,
          qualifications,
          profilesByUser: syncProfileForPhone(
            get().profilesByUser,
            trimmedPhone,
            company,
            qualifications,
          ),
        })

        if (isPlaceholderCompanyName(company.name)) {
          const refreshed = await fetchCompanyFromPlatform(account)
          if (refreshed) {
            company = refreshed
            set((s) => ({
              company,
              accounts: s.accounts.map((a) =>
                a.phone === trimmedPhone ? accountFromCompany(a, company) : a,
              ),
              profilesByUser: syncProfileForPhone(
                s.profilesByUser,
                trimmedPhone,
                company,
                qualifications,
              ),
            }))
          }
        }

        await get().loadBids(false)
      },

      logout: () => {
        stopBidEnrichmentPoll()
        set({
          isAuthenticated: false,
          currentPhone: null,
          company: emptyCompany,
          qualifications: [],
          bids: [],
          bidsMeta: null,
          matchRevision: 0,
        })
      },

      register: ({ phone, password, contact, company: companyInput, qualifications }) => {
        const trimmedPhone = phone.trim()
        if (get().accounts.some((a) => a.phone === trimmedPhone)) {
          throw new Error('该手机号已注册')
        }

        const creditCode = normalizeCreditCode(companyInput.creditCode)
        const cached = get().registrationCompanyCache[registrationCacheKey(trimmedPhone, creditCode)]
        const verifiedName = cached?.name?.trim() || companyInput.name?.trim()
        if (!verifiedName || isPlaceholderCompanyName(verifiedName)) {
          throw new Error('请先完成企业信用代码校验，系统将自动保存企业名称')
        }

        const verified: VerifiedCompanySnapshot = cached ?? {
          creditCode,
          name: verifiedName,
          region: companyInput.region || '福建省',
          legalPerson: companyInput.legalPerson || '',
          registeredCapital: companyInput.registeredCapital || '—',
          establishedDate: companyInput.establishedDate || '—',
          address: companyInput.address || '—',
          verifiedAt: new Date().toISOString(),
        }

        const company = companyProfileFromVerification(verified, contact, trimmedPhone)

        const account: UserAccount = {
          phone: trimmedPhone,
          password,
          creditCode: verified.creditCode,
          contact,
          companyName: verified.name,
          region: verified.region,
          legalPerson: verified.legalPerson,
          registeredCapital: verified.registeredCapital,
          establishedDate: verified.establishedDate,
          address: verified.address,
        }

        const qualificationsWithStatus = withStatus(qualifications)
        const cacheKey = registrationCacheKey(trimmedPhone, creditCode)
        const nextCache = { ...get().registrationCompanyCache }
        delete nextCache[cacheKey]

        set({
          isAuthenticated: true,
          currentPhone: trimmedPhone,
          accounts: [...get().accounts, account],
          company,
          qualifications: qualificationsWithStatus,
          registrationCompanyCache: nextCache,
          profilesByUser: syncProfileForPhone(
            get().profilesByUser,
            trimmedPhone,
            company,
            qualificationsWithStatus,
          ),
          favoritesByUser: {
            ...get().favoritesByUser,
            [trimmedPhone]: get().favoritesByUser[trimmedPhone] ?? [],
          },
        })
        void get().loadBids(false)
      },

      cacheRegistrationCompany: ({ phone, creditCode, company }) => {
        const trimmedPhone = phone.trim()
        const code = normalizeCreditCode(creditCode)
        const name = company.name?.trim()
        if (!name) {
          throw new Error('监管平台未返回企业名称')
        }

        const verified: VerifiedCompanySnapshot = {
          creditCode: company.creditCode?.trim().toUpperCase() || code,
          name,
          region: company.region || '福建省',
          legalPerson: company.legalPerson || '',
          registeredCapital: company.registeredCapital || '—',
          establishedDate: company.establishedDate || '—',
          address: company.address || '—',
          verifiedAt: new Date().toISOString(),
        }

        set((s) => ({
          registrationCompanyCache: {
            ...s.registrationCompanyCache,
            [registrationCacheKey(trimmedPhone, code)]: verified,
          },
        }))
      },

      getRegistrationCompany: (phone, creditCode) => {
        return get().registrationCompanyCache[registrationCacheKey(phone, creditCode)]
      },

      updateCompany: (partial) =>
        set((s) => {
          if (!s.currentPhone) return { company: { ...s.company, ...partial } }
          const company = { ...s.company, ...partial }
          const accounts = s.accounts.map((a) =>
            a.phone === s.currentPhone ? accountFromCompany(a, company) : a,
          )
          return {
            company,
            accounts,
            profilesByUser: syncProfileForPhone(
              s.profilesByUser,
              s.currentPhone,
              company,
              s.qualifications,
            ),
          }
        }),

      addQualification: (q) =>
        set((s) => {
          const qualifications = [
            ...s.qualifications,
            {
              ...q,
              id: `qual-${Date.now()}`,
              status: computeQualificationStatus(q.validTo),
            },
          ]
          const next = {
            qualifications,
            bids: applyBidMatches(s.bids, qualifications),
            matchRevision: s.matchRevision + 1,
          }
          if (!s.currentPhone) return next
          return {
            ...next,
            profilesByUser: syncProfileForPhone(
              s.profilesByUser,
              s.currentPhone,
              s.company,
              qualifications,
            ),
          }
        }),

      updateQualification: (id, partial) =>
        set((s) => {
          const qualifications = s.qualifications.map((q) => {
            if (q.id !== id) return q
            const updated = { ...q, ...partial }
            updated.status = computeQualificationStatus(updated.validTo)
            return updated
          })
          const next = {
            qualifications,
            bids: applyBidMatches(s.bids, qualifications),
            matchRevision: s.matchRevision + 1,
          }
          if (!s.currentPhone) return next
          return {
            ...next,
            profilesByUser: syncProfileForPhone(
              s.profilesByUser,
              s.currentPhone,
              s.company,
              qualifications,
            ),
          }
        }),

      removeQualification: (id) =>
        set((s) => {
          const qualifications = s.qualifications.filter((q) => q.id !== id)
          const next = {
            qualifications,
            bids: applyBidMatches(s.bids, qualifications),
            matchRevision: s.matchRevision + 1,
          }
          if (!s.currentPhone) return next
          return {
            ...next,
            profilesByUser: syncProfileForPhone(
              s.profilesByUser,
              s.currentPhone,
              s.company,
              qualifications,
            ),
          }
        }),

      getFavorites: () => {
        const phone = get().currentPhone
        if (!phone) return []
        return get().favoritesByUser[phone] ?? []
      },

      toggleFavorite: (bidId) => {
        const phone = get().currentPhone
        if (!phone) return
        const current = get().favoritesByUser[phone] ?? []
        const exists = current.find((f) => f.bidId === bidId)
        const next = exists
          ? current.filter((f) => f.bidId !== bidId)
          : [
              ...current,
              {
                bidId,
                addedAt: new Date().toISOString().slice(0, 10),
                status: 'pending' as BidStatus,
                reminderDays: get().notificationSettings.reminderDays,
              },
            ]
        set({ favoritesByUser: { ...get().favoritesByUser, [phone]: next } })
      },

      setFavoriteStatus: (bidId, status) => {
        const phone = get().currentPhone
        if (!phone) return
        const current = get().favoritesByUser[phone] ?? []
        set({
          favoritesByUser: {
            ...get().favoritesByUser,
            [phone]: current.map((f) => (f.bidId === bidId ? { ...f, status } : f)),
          },
        })
      },

      setBidReminder: (bidId, days) => {
        const phone = get().currentPhone
        if (!phone) return
        let current = get().favoritesByUser[phone] ?? []
        if (!current.find((f) => f.bidId === bidId)) {
          current = [
            ...current,
            {
              bidId,
              addedAt: new Date().toISOString().slice(0, 10),
              status: 'pending' as BidStatus,
              reminderDays: days,
            },
          ]
        } else {
          current = current.map((f) =>
            f.bidId === bidId ? { ...f, reminderDays: days } : f,
          )
        }
        set({ favoritesByUser: { ...get().favoritesByUser, [phone]: current } })
      },

      isFavorite: (bidId) => get().getFavorites().some((f) => f.bidId === bidId),

      getEnrichedBids: () => {
        const { dataSources, bids } = get()
        return bids.filter(
          (b) =>
            isBidFromEnabledSource(b.source, dataSources) && !isBidSubmissionExpired(b),
        )
      },

      getBidById: (id) => {
        const bid = get().bids.find((b) => b.id === id)
        if (!bid) return undefined
        if (!isBidFromEnabledSource(bid.source, get().dataSources)) return undefined
        return bid
      },

      patchBid: (bid) => {
        set((s) => ({
          bids: s.bids.map((b) =>
            b.id === bid.id ? enrichBidWithMatch(bid, s.qualifications) : b,
          ),
          matchRevision: s.matchRevision + 1,
        }))
      },

      filterBids: (filters, options = {}) => {
        let list = get().getEnrichedBids()
        const minScore = options.minScore ?? 0

        if (options.favoritesOnly) {
          const favIds = new Set(get().getFavorites().map((f) => f.bidId))
          list = list.filter((b) => favIds.has(b.id))
        }

        if (minScore > 0) {
          list = list.filter((b) => (b.matchScore ?? 0) >= minScore)
        }

        if (filters.keyword.trim()) {
          const kw = filters.keyword.trim().toLowerCase()
          list = list.filter(
            (b) =>
              b.title.toLowerCase().includes(kw) ||
              b.publisher.toLowerCase().includes(kw),
          )
        }

        if (filters.regions.length > 0) {
          list = list.filter((b) => filters.regions.includes(b.region))
        }

        if (filters.projectTypes.length > 0) {
          list = list.filter((b) => filters.projectTypes.includes(b.projectType))
        }

        if (filters.noticeType !== 'all') {
          list = list.filter((b) => resolveNoticeType(b) === filters.noticeType)
        }

        if (filters.matchLevel !== 'all') {
          list = list.filter((b) =>
            bidMatchesLevelFilter(b.matchScore ?? 0, filters.matchLevel),
          )
        }

        if (filters.minBudget != null) {
          list = list.filter((b) => (b.budget ?? 0) >= filters.minBudget!)
        }

        if (filters.maxBudget != null) {
          list = list.filter((b) => (b.budget ?? Infinity) <= filters.maxBudget!)
        }

        if (filters.dateRange !== 'all') {
          const now = new Date()
          if (filters.dateRange === 'today') {
            const todayStr = now.toISOString().slice(0, 10)
            list = list.filter((b) => b.publishDate === todayStr)
          } else {
            const cutoff = new Date()
            if (filters.dateRange === 'week') cutoff.setDate(now.getDate() - 7)
            else cutoff.setDate(now.getDate() - 30)
            list = list.filter((b) => new Date(b.publishDate) >= cutoff)
          }
        }

        if (filters.bidOpenWithinDays != null) {
          const within = filters.bidOpenWithinDays
          list = list.filter((b) => {
            const days = daysUntilBidOpen(b)
            return days != null && days >= 0 && days <= within
          })
        }

        return list
      },

      getUpcomingReminders: () => {
        const favorites = get().getFavorites()
        const favById = new Map(favorites.map((f) => [f.bidId, f]))
        const defaultDays = get().notificationSettings.reminderDays
        return get()
          .getEnrichedBids()
          .filter((b) => {
            const fav = favById.get(b.id)
            if (!fav) return false
            const openDate = resolveBidOpenDate(b)
            if (!openDate) return false
            const days = daysUntilBidOpen(b)
            if (days == null) return false
            const limit = fav.reminderDays ?? defaultDays
            return days >= 0 && days <= limit
          })
      },

      refreshCompanyProfile: async () => {
        const phone = get().currentPhone
        if (!phone) return false
        const account = get().accounts.find((a) => a.phone === phone)
        if (!account?.creditCode) return false

        const refreshed = await fetchCompanyFromPlatform(account)
        if (!refreshed) return false

        const { company, qualifications } = get()
        const merged: CompanyProfile = {
          ...refreshed,
          contact: company.contact || account.contact,
          phone: company.phone || account.phone,
        }
        const profile = get().profilesByUser[phone]
        const qualsToKeep = mergeQualificationsPreferExisting(
          qualifications,
          profile?.qualifications ?? [],
        )

        set((s) => ({
          company: merged,
          qualifications: qualsToKeep,
          bids: applyBidMatches(s.bids, qualsToKeep),
          matchRevision: s.matchRevision + 1,
          accounts: s.accounts.map((a) =>
            a.phone === phone ? accountFromCompany(a, merged) : a,
          ),
          profilesByUser: syncProfileForPhone(
            s.profilesByUser,
            phone,
            merged,
            qualsToKeep,
          ),
        }))
        return true
      },

      importQualifications: (items) =>
        set((s) => {
          const qualifications = [...s.qualifications]
          for (const item of items) {
            const idx = qualifications.findIndex(
              (q) =>
                (item.certNo !== '—' && q.certNo === item.certNo) ||
                (q.name === item.name && q.level === item.level && q.category === item.category),
            )
            const next = {
              ...item,
              status: computeQualificationStatus(item.validTo),
            }
            if (idx >= 0) {
              qualifications[idx] = { ...qualifications[idx], ...next }
            } else {
              qualifications.push({
                ...next,
                id: `qual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              })
            }
          }
          const next = {
            qualifications,
            bids: applyBidMatches(s.bids, qualifications),
            matchRevision: s.matchRevision + 1,
          }
          if (!s.currentPhone) return next
          return {
            ...next,
            profilesByUser: syncProfileForPhone(
              s.profilesByUser,
              s.currentPhone,
              s.company,
              qualifications,
            ),
          }
        }),

      saveSettings: (settings) =>
        set((s) => ({
          dataSources: settings.dataSources ?? s.dataSources,
          notificationSettings: settings.notificationSettings ?? s.notificationSettings,
          minDisplayScore: settings.minDisplayScore ?? s.minDisplayScore,
        })),

      setMinDisplayScore: (score) => set({ minDisplayScore: score }),
    }),
    {
      name: 'minjian-bid-storage',
      partialize: (s) => ({
        isAuthenticated: s.isAuthenticated,
        currentPhone: s.currentPhone,
        accounts: s.accounts,
        profilesByUser: s.profilesByUser,
        registrationCompanyCache: s.registrationCompanyCache,
        favoritesByUser: s.favoritesByUser,
        dataSources: s.dataSources,
        notificationSettings: s.notificationSettings,
        minDisplayScore: s.minDisplayScore,
      }),
      migrate: (persisted: unknown) => {
        const state = persisted as Record<string, unknown>
        // 兼容旧版 favorites 字段
        if (state.favorites && !state.favoritesByUser) {
          const phone = (state.currentPhone as string) ?? 'legacy'
          state.favoritesByUser = { [phone]: state.favorites }
          delete state.favorites
        }
        state.dataSources = mergeDataSources(state.dataSources as DataSource[] | undefined)
        const profiles = (state.profilesByUser ?? {}) as Record<string, UserProfileSnapshot>
        const legacyCompany = state.company as CompanyProfile | undefined
        const legacyQualifications = (state.qualifications ?? []) as CompanyQualification[]
        const phone = state.currentPhone as string | null

        if (Array.isArray(state.accounts)) {
          for (const acc of state.accounts as UserAccount[]) {
            const prof = profiles[acc.phone]
            const mergedQualifications = mergeQualificationsPreferExisting(
              prof?.qualifications ?? [],
              acc.phone === phone ? legacyQualifications : [],
            )
            const restored = restoreQualificationsForAccount(acc, prof, mergedQualifications)
            const companyForProfile =
              prof?.company ??
              (acc.phone === phone && legacyCompany?.name
                ? legacyCompany
                : companyFromAccount(acc))

            profiles[acc.phone] = {
              company: companyForProfile,
              qualifications: restored,
            }
          }
        } else if (phone && legacyCompany?.name) {
          profiles[phone] = {
            company: legacyCompany,
            qualifications: filterMaintainedQualifications(legacyQualifications),
          }
        }

        if (Array.isArray(state.accounts) && legacyCompany?.name) {
          for (const acc of state.accounts as UserAccount[]) {
            if (!profiles[acc.phone]) {
              profiles[acc.phone] = {
                company: acc.companyName
                  ? companyFromAccount(acc)
                  : { ...legacyCompany, phone: acc.phone, contact: acc.contact },
                qualifications: restoreQualificationsForAccount(acc, undefined, []),
              }
            }
          }
        }
        if (Array.isArray(state.accounts)) {
          const accounts = [...(state.accounts as UserAccount[])]
          for (let i = 0; i < accounts.length; i++) {
            const acc = accounts[i]
            const prof = profiles[acc.phone]
            if (
              isPlaceholderCompanyName(acc.companyName) &&
              prof &&
              !isPlaceholderCompanyName(prof.company.name)
            ) {
              accounts[i] = accountFromCompany(acc, prof.company)
            } else if (
              !isPlaceholderCompanyName(acc.companyName) &&
              prof &&
              isPlaceholderCompanyName(prof.company.name)
            ) {
              profiles[acc.phone] = {
                ...prof,
                company: { ...prof.company, ...companyFromAccount(acc) },
              }
            }
          }
          state.accounts = accounts
        }
        state.profilesByUser = profiles
        delete state.company
        delete state.qualifications
        if (!state.registrationCompanyCache) {
          state.registrationCompanyCache = {}
        }
        restoreSessionFromProfiles(state as Parameters<typeof restoreSessionFromProfiles>[0])
        return state
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.registrationCompanyCache) {
            state.registrationCompanyCache = {}
          }
          restoreSessionFromProfiles(state)
        }
      },
      version: 8,
    },
  ),
)
