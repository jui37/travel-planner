import type { ReactNode } from 'react'

/**
 * 空狀態。
 *
 * 刻意不畫插圖：插圖跟這個專案的編輯式風格衝突，而且要嘛用別人的素材、
 * 要嘛自己畫，兩個都不划算。虛線框跟 AddPanel 用同一種材質——
 * 「這裡還沒有東西，但可以放東西進來」。
 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-12 border border-dashed border-rule px-6 py-10 text-center">
      <p className="font-display text-xl tracking-tight">{title}</p>
      {hint && <p className="mt-2 text-sm text-ink-soft">{hint}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}
