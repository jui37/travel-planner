import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { dayLabel } from '../lib/date'
import { Button } from '../ui/Button'
import type { Day, TripDetail } from './useTrip'
import { useDeleteDay, useUpdateDay } from './useDays'

export function DayCard({
  trip,
  day,
  dayNumber,
  children,
}: {
  trip: TripDetail
  day: Day
  /** 第幾天。用陣列位置而非 day.position——後端刪除時不重編號，position 會有洞，
   *  那會讓「共 2 天」底下出現「Day 2、Day 3」。spec §4 的語意是「行程的第 N 天」。 */
  dayNumber: number
  children: ReactNode
}) {
  const updateDay = useUpdateDay(trip.id)
  const deleteDay = useDeleteDay(trip.id)

  // 比較基準要記「我們最後送出的值」，不是 props。用 props 的話，
  // 在請求還沒回來時把內容改回原樣，比較會誤判成「沒變」而不送出，
  // 伺服器就永遠停在中間那個值，畫面卻顯示改回來的值。
  const lastSent = useRef(day.note ?? '')
  const [recording, setRecording] = useState(false)

  return (
    <section className="mb-12">
      <div className="mb-3 flex items-baseline justify-between border-b border-rule pb-2">
        <h2 className="text-xs tracking-[0.18em] text-accent uppercase">
          {dayLabel(trip.start_date, dayNumber)}
        </h2>
        <div className="flex items-baseline gap-3">
          <Button
            variant="ghost"
            className="px-0 text-sm"
            aria-label={`為第 ${dayNumber} 天記一筆`}
            onClick={() => setRecording(true)}
          >
            記一筆
          </Button>
          <Button
            variant="ghost"
            className="px-0 text-sm"
            disabled={deleteDay.isPending}
            onClick={() => {
              if (confirm(`刪除第 ${dayNumber} 天？裡面的地點也會一起刪除。`)) {
                deleteDay.mutate(day.id)
              }
            }}
          >
            刪除這天
          </Button>
        </div>
      </div>

      {/* 不設 key：綁在 day.note 上的話，每次儲存成功都會 remount，
          把使用者剛打到一半的下一輪輸入吃掉、焦點也會被踢走。
          DayCard 本身在父層已經用 day.id 當 key，換天時整塊會重建。 */}
      <input
        aria-label={`第 ${dayNumber} 天的備註`}
        defaultValue={day.note ?? ''}
        placeholder="這天的備註…"
        onBlur={(e) => {
          const next = e.target.value.trim()
          if (next === lastSent.current) return
          lastSent.current = next
          updateDay.mutate({ dayId: day.id, note: next || null })
        }}
        className="mb-4 min-h-11 w-full border-b border-transparent bg-transparent text-sm text-ink-soft outline-none focus:border-accent focus:text-ink"
      />

      {recording && (
        <QuickExpenseForm
          tripId={trip.id}
          attach={{ dayId: day.id }}
          onDone={() => setRecording(false)}
        />
      )}

      {children}
    </section>
  )
}
