import { useEffect, useState } from 'react'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

export default function App() {
  const [status, setStatus] = useState('連線中…')

  useEffect(() => {
    fetch(`${API_BASE}/api/health`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setStatus(`後端狀態：${d.status}`))
      .catch(() => setStatus('後端連線失敗'))
  }, [])

  return <h1>{status}</h1>
}
