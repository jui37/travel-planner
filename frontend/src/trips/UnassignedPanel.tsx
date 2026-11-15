import { useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useDeleteExpense, useSetExpenseDay } from '../expenses/useExpenses'
import { formatCents } from '../lib/money'
import { Button } from '../ui/Button'
import { DaySelect, type DayOption } from './parts/DaySelect'
import { ExpenseRows } from './parts/ExpenseRows'
import { PanelHeader, TotalLabel } from './parts/PanelHeader'
import type { ViewExpense } from './view/viewModel'

/**
 * 編輯模式的「未指定花費」頁籤：不屬於任何地點、也沒有指定是哪一天的花費
 * （機票、保險、行前採買），以及歸屬對象已經被刪掉而掉進來的花費。
 *
 * items 由呼叫端用 grouping.ts 算好傳進來——「哪些算未指定」的規則只有那一份，
 * 檢視模式也是用它，兩邊不可能對不上。
 */
export function UnassignedPanel({
  tripId,
  items,
  days,
}: {
  tripId: number
  items: ViewExpense[]
  /** 可以把花費指定到哪幾天 */
  days: DayOption[]
}) {
  const deleteExpense = useDeleteExpense(tripId)
  const setExpenseDay = useSetExpenseDay(tripId)
  const [recording, setRecording] = useState(false)
  const total = items.reduce((sum, item) => sum + item.amountCents, 0)

  return (
    <section className="mb-12">
      <PanelHeader
        title="未指定花費"
        left={`${items.length} 筆`}
        right={items.length > 0 && <TotalLabel label="合計" amount={formatCents(total)} />}
      />

      {items.length === 0 && !recording && (
        <p className="mb-4 text-sm text-ink-soft">
          不屬於任何一天的花費會放在這裡，例如機票、保險、行前採買。
        </p>
      )}

      <ExpenseRows
        items={items}
        renderItemExtra={(item) => (
          <>
            {/* 選了某一天，這筆就會搬到那一天頁面最下方的「當日其他花費」。
                placeId 還有值的不給選：那是「地點剛被刪、資料還沒重抓」的短暫狀態，
                後端不允許一筆花費同時有地點與日期 */}
            {item.placeId === null && days.length > 0 && (
              <DaySelect
                ariaLabel={`「${item.title}」屬於哪一天`}
                value={null}
                options={days}
                onChange={(dayId) => setExpenseDay.mutate({ expenseId: item.id, dayId })}
              />
            )}
            <Button
              variant="danger"
              className="px-0 text-sm"
              aria-label={`刪除花費 ${item.title}`}
              disabled={deleteExpense.isPending}
              onClick={() => deleteExpense.mutate(item.id)}
            >
              ×
            </Button>
          </>
        )}
      />

      {recording ? (
        <QuickExpenseForm tripId={tripId} attach={null} onDone={() => setRecording(false)} />
      ) : (
        <Button
          variant="ghost"
          className="mt-4 border border-rule px-4"
          onClick={() => setRecording(true)}
        >
          ＋ 記一筆
        </Button>
      )}
    </section>
  )
}
