import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

/**
 * 摺疊式新增區塊展開後的容器。
 *
 * 為什麼需要它：行程頁的既有內容與新增用的輸入框原本用同一種樣式
 * （紙底＋底線），閱讀時眼睛分不出哪裡是行程、哪裡是表單。白底加虛線框
 * 是最小的區隔手段——不動顏色、不動字型，只換材質。
 */
export function AddPanel({ children, onCancel }: { children: ReactNode; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // 展開時把焦點送進第一個欄位。少了這個，鍵盤使用者按完「＋」還要再 Tab 一次
    ref.current?.querySelector<HTMLInputElement>('input, select')?.focus()
  }, [])

  return (
    <div
      ref={ref}
      // Esc 等同取消。原生 <dialog> 免費給這個行為，這裡不是 dialog，要自己接
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
      className="mt-3 mb-2 border border-dashed border-rule bg-surface p-4"
    >
      {children}
    </div>
  )
}
