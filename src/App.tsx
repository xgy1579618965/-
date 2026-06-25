import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { BidsPage } from '@/pages/BidsPage'
import { BidDetailPage } from '@/pages/BidDetailPage'
import { QualificationsPage } from '@/pages/QualificationsPage'
import { MatchingPage } from '@/pages/MatchingPage'
import { FavoritesPage } from '@/pages/FavoritesPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { BidDocumentsPage } from '@/pages/BidDocumentsPage'
import { BidDocumentEditorPage } from '@/pages/BidDocumentEditorPage'
import { useAppStore } from '@/store/useAppStore'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/bid-maker/:projectId"
          element={
            <ProtectedRoute>
              <BidDocumentEditorPage />
            </ProtectedRoute>
          }
        />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="bids" element={<BidsPage />} />
          <Route path="bids/:id" element={<BidDetailPage />} />
          <Route path="qualifications" element={<QualificationsPage />} />
          <Route path="matching" element={<MatchingPage />} />
          <Route path="favorites" element={<FavoritesPage />} />
          <Route path="bid-maker" element={<BidDocumentsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
