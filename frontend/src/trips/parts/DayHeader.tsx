import type { ReactNode } from 'react'
import { dayLabelParts } from '../../lib/date'
import { formatCents } from '../../lib/money'

/**
 * 一天的大標題。檢視模式與編輯模式共用。
 *
 * **這個資料夾（trips/parts/）裡的元件只管長相：只收 props，不呼叫任何
 * 資料 hook。** 檢視模式（TripView，分享頁共用）靠「程式碼路徑不存在」來保證
 * 唯讀，所以它用到的外觀元件也不能偷帶任何寫入能力進去。編輯模式要的按鈕、
 * 選單、輸入框，一律由呼叫端從 actions／children 塞進來。
 */
export function DayHeader({
  dayNumber,
  startDate,
  placeCount,
  totalCents,
  actions,
  children,
}: {
  dayNumber: number
  startDate: string | null
  placeCount: number
  /** 這一天的花費合計。0 就不顯示——一天一頁之後，別天有沒有花費跟這一頁無關 */
  totalCents: number
  /** 標題右側。編輯模式放操作，檢視模式不傳 */
  actions?: ReactNode
  /** 標題區下方，放這一天的備註 */
  children?: ReactNode
}) {
  const { day, date } = dayLabelParts(startDate, dayNumber)

  return (
    <div className="mb-4">
      <div className="flex items-start justify-between gap-3">
        {/* 「Day N」與日期放在同一個 h2 裡：標題的可及名稱是「Day 2 11/16（一）」，
            讀屏一次念完，測試也能用「Day 2」找到它 */}
        <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-3 font-display text-4xl leading-tight font-bold tracking-tight text-accent">
          {day}
          {date && <span className="font-sans text-lg font-semibold tracking-normal text-ink">{date}</span>}
        </h2>
        {actions && <div className="flex shrink-0 items-baseline gap-3">{actions}</div>}
      </div>

      <p className="mt-1 flex items-baseline justify-between gap-4 border-b-2 border-ink pb-3 text-sm text-ink-soft">
        <span>{placeCount} 個地點</span>
        {totalCents > 0 && (
          <span>
            當日花費{' '}
            <span className="text-base font-bold text-ink tabular-nums">
              {formatCents(totalCents)}
            </span>
          </span>
        )}
      </p>

      {children}
    </div>
  )
}
