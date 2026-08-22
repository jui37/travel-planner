import { Navigate, Route, Routes } from 'react-router'
import { LoginPage } from './auth/LoginPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { RegisterPage } from './auth/RegisterPage'
import { ExpensePage } from './expenses/ExpensePage'
import { SharedTripPage } from './share/SharedTripPage'
import { TripDetailPage } from './trips/TripDetailPage'
import { TripListPage } from './trips/TripListPage'
import { AppShell } from './ui/AppShell'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      {/* ⚠️ 必須放在 ProtectedRoute 之外——放進去的話未登入訪客會被導向 /login，
          分享功能等於不存在。E2E 有一條專門守這件事。 */}
      <Route path="/shared/:slug" element={<SharedTripPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/trips" element={<TripListPage />} />
          <Route path="/trips/:tripId" element={<TripDetailPage />} />
          <Route path="/trips/:tripId/expenses" element={<ExpensePage />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/trips" replace />} />
      <Route path="*" element={<p className="p-8 text-ink-soft">找不到這個頁面</p>} />
    </Routes>
  )
}
