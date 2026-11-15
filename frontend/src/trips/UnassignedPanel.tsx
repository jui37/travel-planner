import { useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useDeleteExpense } from '../expenses/useExpenses'
import { formatCents } from '../lib/money'
import { Button } from '../ui/Button'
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
export function UnassignedPanel({ tripId, items }: { tripId: number; items: ViewExpense[] }) {
  const deleteExpense = useDeleteExpense(tripId)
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
          <Button
            variant="danger"
            className="px-0 text-sm"
            aria-label={`刪除花費 ${item.title}`}
            disabled={deleteExpense.isPending}
            onClick={() => deleteExpense.mutate(item.id)}
          >
            ×
          </Button>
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
