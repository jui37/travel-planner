import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useDeleteExpense, useExpenseList, useSetExpenseDay } from '../expenses/useExpenses'
import { Button } from '../ui/Button'
import { Menu } from '../ui/Menu'
import { useConfirm } from '../ui/useConfirm'
import { DayHeader } from './parts/DayHeader'
import { DaySelect, type DayOption } from './parts/DaySelect'
import { ExpenseFold } from './parts/ExpenseFold'
import type { Day, TripDetail } from './useTrip'
import { useDeleteDay, useUpdateDay } from './useDays'
import { dayTotal, groupExpenses } from './view/grouping'
import { toViewDays, toViewExpenses } from './view/viewModel'

export function DayCard({
  trip,
  day,
  dayNumber,
  dayOptions,
  onDeleted,
  children,
}: {
  trip: TripDetail
  day: Day
  /** 第幾天。用陣列位置而非 day.position——後端刪除時不重編號，position 會有洞，
   *  那會讓「共 2 天」底下出現「Day 2、Day 3」。spec §4 的語意是「行程的第 N 天」。 */
  dayNumber: number
  /** 行程的每一天。「當日其他花費」可以改到其中任何一天，或改回未指定 */
  dayOptions: DayOption[]
  /** 這一天刪除成功之後呼叫。呼叫端用它把網址切到遞補的那一天 */
  onDeleted: () => void
  children: ReactNode
}) {
  const updateDay = useUpdateDay(trip.id)
  const deleteDay = useDeleteDay(trip.id)

  // 比較基準要記「我們最後送出的值」，不是 props。用 props 的話，
  // 在請求還沒回來時把內容改回原樣，比較會誤判成「沒變」而不送出，
  // 伺服器就永遠停在中間那個值，畫面卻顯示改回來的值。
  const lastSent = useRef(day.note ?? '')
  const [recording, setRecording] = useState(false)
  const [otherOpen, setOtherOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const noteRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (noteOpen) noteRef.current?.focus()
  }, [noteOpen])
  const confirm = useConfirm()
  const { data: expenses } = useExpenseList(trip.id)
  const deleteExpense = useDeleteExpense(trip.id)
  const setExpenseDay = useSetExpenseDay(trip.id)
  // 只掛在「這一天」而沒有指定地點的花費
  const dayExpenses = (expenses ?? []).filter((expense) => expense.day_id === day.id)

  // 當日花費用檢視模式那套純函式算，不要在這裡重寫一次規則。
  // 只餵這一天進去：掛在別天的花費會落到 unassigned，自然不會被算進來。
  // 這也讓「地點被搬到別天，金額跟著換天」在編輯模式免費成立
  const viewDay = toViewDays([day])[0]
  const dayTotalCents = dayTotal(viewDay, groupExpenses([viewDay], toViewExpenses(expenses ?? [])))

  async function removeDay() {
    // 請求回來之前這一天還在畫面上，擋掉重複的刪除（見 PlaceRow 的 removePlace）
    if (deleteDay.isPending) return
    // 刪這天 → 裡面的地點 CASCADE 消失 → 掛在它們（與這天）上的花費
    // 被 SET NULL 變成「未指定」。金額不會消失，但會換位置，所以要先
    // 講清楚。原生 confirm() 做不到這種依資料而變的文案
    const placeIds = new Set(day.places.map((place) => place.id))
    const affected = (expenses ?? []).filter(
      (expense) =>
        expense.day_id === day.id ||
        (expense.place_id !== null && placeIds.has(expense.place_id)),
    ).length

    const ok = await confirm({
      title: `刪除第 ${dayNumber} 天？`,
      body:
        `裡面的 ${day.places.length} 個地點會一起刪除。` +
        (affected > 0
          ? `\n掛在這一天的 ${affected} 筆花費會變成「未指定」，金額不會消失。`
          : ''),
      confirmLabel: '確定刪除',
    })
    if (ok) deleteDay.mutate(day.id, { onSuccess: onDeleted })
  }

  return (
    <section className="mb-12">
      <DayHeader
        dayNumber={dayNumber}
        startDate={trip.start_date}
        placeCount={day.places.length}
        totalCents={dayTotalCents}
        actions={
          <Menu
            label={`第 ${dayNumber} 天的操作`}
            items={[
              {
                label: '記一筆',
                onSelect: () => {
                  setRecording(true)
                  setOtherOpen(true)
                },
              },
              {
                label: day.note ? '編輯備註' : '新增備註',
                onSelect: () => {
                  setNoteOpen(true)
                  // 備註列已經開著時 noteOpen 不會變、effect 不會跑，自己再送一次焦點
                  requestAnimationFrame(() => noteRef.current?.focus())
                },
              },
              { label: '刪除這天', danger: true, onSelect: () => void removeDay() },
            ]}
          />
        }
      >
        {/* 不設 key：綁在 day.note 上的話，每次儲存成功都會 remount，
            把使用者剛打到一半的下一輪輸入吃掉、焦點也會被踢走。
            DayCard 本身在父層已經用 day.id 當 key，換天時整塊會重建。

            備註是選填的，沒內容時整列不出現（入口在「⋯」選單） */}
        {(day.note || noteOpen) && (
          <input
            ref={noteRef}
            aria-label={`第 ${dayNumber} 天的備註`}
            defaultValue={day.note ?? ''}
            placeholder="這天的備註…"
            onBlur={(e) => {
              const next = e.target.value.trim()
              if (!next) setNoteOpen(false)
              if (next === lastSent.current) return
              lastSent.current = next
              updateDay.mutate({ dayId: day.id, note: next || null })
            }}
            className="mt-2 min-h-11 w-full border-b border-transparent bg-transparent text-sm text-ink-soft outline-none focus:border-accent focus:text-ink"
          />
        )}
      </DayHeader>

      {children}

      {/* 不屬於任何地點、但算在這一天的花費。排在所有地點之後，
          用虛線框與地點卡片區隔——有沒有實線卡片，就是「屬於地點」與否的差別 */}
      <div className="mt-6">
        <ExpenseFold
          variant="standalone"
          label={`當日其他花費 · ${dayExpenses.length} 筆`}
          totalCents={dayExpenses.reduce((sum, expense) => sum + expense.amount_cents, 0)}
          items={dayExpenses.map((expense) => ({
            id: expense.id,
            title: expense.title,
            amountCents: expense.amount_cents,
          }))}
          open={otherOpen}
          onOpenChange={setOtherOpen}
          renderItemExtra={(item) => (
            <>
              {/* 改到另一天，或選「未指定」把它送回未指定花費頁籤 */}
              <DaySelect
                ariaLabel={`「${item.title}」屬於哪一天`}
                value={day.id}
                options={dayOptions}
                onChange={(dayId) => setExpenseDay.mutate({ expenseId: item.id, dayId })}
              />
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

        {recording && (
          <QuickExpenseForm
            tripId={trip.id}
            attach={{ dayId: day.id }}
            onDone={() => setRecording(false)}
          />
        )}
      </div>
    </section>
  )
}
