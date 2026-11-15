import type { ReactNode } from 'react'
import { formatCents } from '../../lib/money'

export type ExpenseRow = { id: number; title: string; amountCents: number }

/**
 * 一串花費明細：標題、金額、右邊一個可以塞東西的位置。只管長相。
 * 地點卡片裡的展開明細、「當日其他花費」、「未指定花費」頁籤都用這一份。
 */
export function ExpenseRows<T extends ExpenseRow>({
  items,
  renderItemExtra,
}: {
  /** 泛型：呼叫端傳進來的項目可以帶更多欄位，renderItemExtra 拿得到原本的型別 */
  items: T[]
  /** 每一筆金額右邊。編輯模式放「×」與日期選擇，檢視模式不傳 */
  renderItemExtra?: (item: T) => ReactNode
}) {
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-3 border-b border-rule py-1 text-sm last:border-b-0"
        >
          {/* min-w-0 ＋ wrap-anywhere：很長又沒有空白的標題要在這一格裡換行，
              不能把右邊的金額擠出去 */}
          <span className="min-w-0 flex-1 py-2 wrap-anywhere">{item.title}</span>
          <span className="shrink-0 tabular-nums">{formatCents(item.amountCents)}</span>
          {renderItemExtra?.(item)}
        </li>
      ))}
    </ul>
  )
}
