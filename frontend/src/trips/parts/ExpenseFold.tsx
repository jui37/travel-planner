import type { ReactNode } from 'react'
import { useState } from 'react'
import { formatCents } from '../../lib/money'

export type FoldItem = { id: number; title: string; amountCents: number }

/**
 * 可收合的花費清單：收起來是一行「N 筆花費 · 合計」，點開才是明細。
 * 只管長相（見 DayHeader 檔頭的說明）。
 *
 * 展開／收合是畫面狀態，不是資料修改，所以檢視模式（與分享頁）也能用。
 * 預設收合：使用者要的是「先看到行程，花費要看再點」。
 *
 * open 有給就是受控——編輯模式要在「記完一筆」之後把它打開，
 * 讓人看到剛才那一筆。檢視模式不傳，由元件自己記。
 */
export function ExpenseFold({
  label,
  totalCents,
  items,
  variant = 'inCard',
  open: controlledOpen,
  onOpenChange,
  renderItemExtra,
  footer,
}: {
  /** 「2 筆花費」「當日其他花費 · 2 筆」 */
  label: string
  totalCents: number
  items: FoldItem[]
  /** standalone＝自己是一張虛線框的卡片，用在不屬於任何地點的花費 */
  variant?: 'inCard' | 'standalone'
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** 每一筆金額右邊的位置。編輯模式放「×」與日期選擇 */
  renderItemExtra?: (item: FoldItem) => ReactNode
  /** 明細最下方。編輯模式放「＋ 記一筆」 */
  footer?: ReactNode
}) {
  const [localOpen, setLocalOpen] = useState(false)
  const open = controlledOpen ?? localOpen

  if (items.length === 0) return null

  function toggle() {
    setLocalOpen(!open)
    onOpenChange?.(!open)
  }

  const body = (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm ${
          variant === 'inCard' ? 'bg-paper text-ink-soft' : 'font-semibold'
        }`}
      >
        <span aria-hidden="true" className="text-accent">
          {open ? '▾' : '▸'}
        </span>
        <span className="min-w-0 flex-1">{label}</span>
        <span className="shrink-0 text-base font-bold text-ink tabular-nums">
          {formatCents(totalCents)}
        </span>
      </button>

      {open && (
        <div className="px-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 border-b border-rule py-1 text-sm last:border-b-0"
            >
              {/* min-w-0 ＋ wrap-anywhere：很長又沒有空白的標題要在這一格裡換行，
                  不能把右邊的金額擠出卡片 */}
              <span className="min-w-0 flex-1 py-2 wrap-anywhere">{item.title}</span>
              <span className="shrink-0 tabular-nums">{formatCents(item.amountCents)}</span>
              {renderItemExtra?.(item)}
            </div>
          ))}
          {footer}
        </div>
      )}
    </>
  )

  if (variant === 'standalone') {
    return <div className="mb-3 rounded-lg border border-dashed border-rule bg-surface p-1">{body}</div>
  }
  return <div className="mt-2">{body}</div>
}
