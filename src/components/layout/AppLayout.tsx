import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { isPlaceholderCompanyName, useAppStore } from '@/store/useAppStore'

export function AppLayout() {
  const loadBids = useAppStore((s) => s.loadBids)
  const refreshCompanyProfile = useAppStore((s) => s.refreshCompanyProfile)
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)

  useEffect(() => {
    if (!isAuthenticated) return
    void loadBids(false)
  }, [isAuthenticated, loadBids])

  useEffect(() => {
    if (!isAuthenticated) return
    if (isPlaceholderCompanyName(useAppStore.getState().company.name)) {
      void refreshCompanyProfile()
    }
  }, [isAuthenticated, refreshCompanyProfile])

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <div className="max-w-[1440px] mx-auto p-6">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
