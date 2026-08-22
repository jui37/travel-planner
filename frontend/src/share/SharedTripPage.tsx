import { useParams } from 'react-router'
import { dayLabel } from '../lib/date'
import { isSafeHttpUrl } from '../lib/url'
import { PageSpinner } from '../ui/Spinner'
import { useSharedTrip } from './useSharedTrip'

/**
 * 公開唯讀頁。**刻意不重用 PlaceRow／DayCard**——那兩個幾乎全是 mutation hook、
 * onBlur 儲存與拖拉握把，唯讀版要拆掉的比重寫還多。
 *
 * 更重要的是：這一頁沒有任何寫入的程式碼路徑，不是靠一個 readOnly 旗標擋住。
 * 旗標會漏傳，「不存在」不會。
 *
 * 也不套 AppShell——那個外殼有使用者名稱與登出按鈕，對訪客無意義且會透露帳號。
 */
export function SharedTripPage() {
  const { slug } = useParams()
  const { data: trip, isPending, isError } = useSharedTrip(slug ?? '')

  if (isPending) return <PageSpinner />

  // 查無此連結與已撤銷完全不可區分
  if (isError || !trip) {
    return (
      <main className="mx-auto max-w-[44rem] px-6 py-24 text-center">
        <p className="text-ink-soft">這個分享連結無效或已被停用。</p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-[44rem] px-6 py-10">
      <header className="mb-12 border-b border-rule pb-4">
        <p className="mb-2 text-xs tracking-[0.18em] text-ink-faint uppercase">Travel Planner</p>
        <h1 className="font-display text-4xl tracking-tight">{trip.title}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {trip.start_date ? `${trip.start_date} 起` : '未定日期'} · 共 {trip.days.length} 天
        </p>
      </header>

      {trip.days.length === 0 && <p className="text-ink-soft">這個行程還沒有安排任何一天。</p>}

      {trip.days.map((day, index) => (
        // key 用 index：公開 schema 刻意不含 id，而這個列表唯讀、不會重排
        <section key={index} className="mb-12">
          <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
            {dayLabel(trip.start_date, index + 1)}
          </h2>
          {day.note && <p className="mb-4 text-sm text-ink-soft">{day.note}</p>}
          <ul>
            {day.places.map((place, placeIndex) => (
              <li key={placeIndex} className="flex items-start gap-3 border-b border-rule py-3">
                <span className="w-6 shrink-0 pt-1 text-xs text-ink-faint">
                  {String(placeIndex + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p>{place.name}</p>
                  {place.note && <p className="text-sm text-ink-soft">{place.note}</p>}
                  {isSafeHttpUrl(place.gmaps_url) && (
                    <a
                      href={place.gmaps_url ?? undefined}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-sm text-accent underline underline-offset-4"
                    >
                      在 Google Maps 開啟
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="mt-14 border-t border-rule pt-6 text-xs text-ink-soft">
        這是一份唯讀的分享行程。
      </p>
    </main>
  )
}
