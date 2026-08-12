import { Navigate, Route, Routes } from 'react-router'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/trips" replace />} />
      <Route path="*" element={<p className="p-8 text-ink-soft">找不到這個頁面</p>} />
    </Routes>
  )
}
