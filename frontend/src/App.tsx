import { Navigate, Route, Routes } from 'react-router'
import { LoginPage } from './auth/LoginPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { RegisterPage } from './auth/RegisterPage'
import { TripDetailPage } from './trips/TripDetailPage'
import { TripListPage } from './trips/TripListPage'
import { AppShell } from './ui/AppShell'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/trips" element={<TripListPage />} />
          <Route path="/trips/:tripId" element={<TripDetailPage />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/trips" replace />} />
      <Route path="*" element={<p className="p-8 text-ink-soft">找不到這個頁面</p>} />
    </Routes>
  )
}
