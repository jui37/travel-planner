import { useMutationState } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

/**
 * 全域的儲存狀態。
 *
 * 為什麼放在外殼而不是每個欄位旁邊：頁面上有大量「移開焦點就儲存」的欄位，
 * 要在每一個各接一次回饋，第六個一定會忘。這裡跟 SaveErrorBanner 讀同一個
 * 來源（MutationCache），成功與失敗因此對稱，新加的 mutation 自動被涵蓋。
 *
 * ⚠️ 用 aria-live 而不是 role="status"：dnd-kit 的無障礙播報區也是
 * role="status"，而 e2e/helpers.ts 的 settle() 靠
 * document.querySelector('[role="status"]') 找它。在外殼多放一個
 * role="status" 會讓那個查詢選到這裡，鍵盤拖拉的測試就會壞掉。
 * aria-live="polite" 給的播報行為相同，但不會多出一個 [role=status] 節點。
 */
export function SaveStatus() {
  const pendingCount = useMutationState({ filters: { status: 'pending' } }).length
  const errorCount = useMutationState({ filters: { status: 'error' } }).length
  const [justSaved, setJustSaved] = useState(false)
  const wasPending = useRef(false)

  useEffect(() => {
    if (pendingCount > 0) {
      wasPending.current = true
      setJustSaved(false)
      return
    }
    if (!wasPending.current) return
    wasPending.current = false
    setJustSaved(true)
    const timer = setTimeout(() => setJustSaved(false), 2000)
    return () => clearTimeout(timer)
  }, [pendingCount])

  // 有失敗時完全不出聲——那件事由 SaveErrorBanner 說，兩個一起講會互相矛盾
  const label = errorCount > 0 ? '' : pendingCount > 0 ? '儲存中…' : justSaved ? '已儲存' : ''

  return (
    <span aria-live="polite" className="text-xs text-ink-faint">
      {label}
    </span>
  )
}
