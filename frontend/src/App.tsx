import { Navigate, Route, Routes } from 'react-router'
import { LoginPage } from './auth/LoginPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { RegisterPage } from './auth/RegisterPage'
import { AppShell } from './ui/AppShell'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/trips" element={<p className="text-ink-soft">行程列表（PR 4）</p>} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/trips" replace />} />
      <Route path="*" element={<p className="p-8 text-ink-soft">找不到這個頁面</p>} />
    </Routes>
  )
}
