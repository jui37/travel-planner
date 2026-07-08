import { useEffect, useState } from 'react'

export default function App() {
  const [status, setStatus] = useState('連線中…')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setStatus(`後端狀態：${d.status}`))
      .catch(() => setStatus('後端連線失敗'))
  }, [])

  return <h1>{status}</h1>
}
