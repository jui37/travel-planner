import type { ReactNode } from 'react'
import { dayLabel } from '../lib/date'
import { Button } from '../ui/Button'
import type { Day, TripDetail } from './useTrip'
import { useDeleteDay, useUpdateDay } from './useDays'

export function DayCard({
  trip,
  day,
  children,
}: {
  trip: TripDetail
  day: Day
  children: ReactNode
}) {
  const updateDay = useUpdateDay(trip.id)
  const deleteDay = useDeleteDay(trip.id)

  return (
    <section className="mb-12">
      <div className="mb-3 flex items-baseline justify-between border-b border-rule pb-2">
        <h2 className="text-xs tracking-[0.16em] text-accent uppercase">
          {dayLabel(trip.start_date, day.position)}
        </h2>
        <Button
          variant="ghost"
          className="px-0 text-sm"
          disabled={deleteDay.isPending}
          onClick={() => {
            if (confirm('刪除這一天？裡面的地點也會一起刪除。')) deleteDay.mutate(day.id)
          }}
        >
          刪除這天
        </Button>
      </div>

      {/* 用 defaultValue + onBlur 而非受控輸入：每按一個鍵送一次請求太浪費，
          而且 mutation 成功後整棵樹會重抓，受控狀態反而會跟重抓的資料打架。
          key 綁 day.note 讓外部資料變動時能重新初始化。 */}
      <input
        key={day.note ?? ''}
        aria-label="這天的備註"
        defaultValue={day.note ?? ''}
        placeholder="這天的備註…"
        onBlur={(e) => {
          const next = e.target.value.trim() || null
          if (next !== (day.note ?? null)) updateDay.mutate({ dayId: day.id, note: next })
        }}
        className="mb-4 min-h-11 w-full bg-transparent text-sm text-ink-soft outline-none focus:text-ink"
      />

      {children}
    </section>
  )
}
