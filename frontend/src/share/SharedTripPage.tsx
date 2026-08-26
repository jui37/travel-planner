import { useParams } from 'react-router'
import { TripView } from '../trips/view/TripView'
import { fromSharedData } from '../trips/view/viewModel'
import { PageSpinner } from '../ui/Spinner'
import { useSharedTrip } from './useSharedTrip'

/**
 * 公開唯讀頁。版面完全重用 TripView——那個元件裡沒有任何 mutation hook，
 * 所以這一頁沒有寫入的程式碼路徑，不是靠一個 readOnly 旗標擋住。
 * 旗標會漏傳，「不存在」不會。
 *
 * 也刻意不套 AppShell——那個外殼有使用者名稱與登出按鈕，對訪客無意義
 * 且會透露帳號存在。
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
      <p className="mb-8 text-xs tracking-[0.18em] text-ink-faint uppercase">Travel Planner</p>
      {/* 不傳 onEdit：訪客沒有編輯入口 */}
      <TripView data={fromSharedData(trip)} />
      <p className="mt-14 border-t border-rule pt-6 text-xs text-ink-soft">
        這是一份唯讀的分享行程。
      </p>
    </main>
  )
}
