import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { useExpenseList, useMembers, useSettlement } from '../expenses/useExpenses'
import { TripDetailSkeleton } from '../ui/Skeleton'
import { TripEditor } from './TripEditor'
import { TripView } from './view/TripView'
import { fromOwnerData } from './view/viewModel'
import { useTrip } from './useTrip'

export function TripDetailPage() {
  const { tripId: tripIdParam } = useParams()
  const tripId = Number(tripIdParam)
  const validId = Number.isInteger(tripId) && tripId > 0
  // 網址是 /trips/abc 的話別浪費一次請求——後端會回 422，訊息還會變成「讀取失敗」
  const { data: trip, isPending, error } = useTrip(validId ? tripId : Number.NaN, validId)

  // 模式寫在網址而不是元件狀態：重整不會跑掉，瀏覽器的上一頁能用，
  // 也可以把「檢視這一份」的網址直接存成書籤
  const [searchParams, setSearchParams] = useSearchParams()
  const viewing = searchParams.get('view') === '1'

  // 只動 view，其餘參數原樣保留——目前在哪一天也寫在網址裡，
  // 切換模式不該把人丟回第 1 天
  const setViewing = (on: boolean) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (on) next.set('view', '1')
      else next.delete('view')
      return next
    })

  const { data: members } = useMembers(tripId)
  const { data: expenses } = useExpenseList(tripId)
  const { data: settlement } = useSettlement(tripId)

  // 只有「手上完全沒有資料」時才整頁換成錯誤畫面。
  // 背景重抓失敗也會設定 error，那時把已經看得到的行程整個丟掉太粗暴。
  if (!trip) {
    if (isPending) return <TripDetailSkeleton />
    // 404 包含「別人的行程」——M5 拍板過不可與「不存在」區分
    const notFound = !validId || (error instanceof ApiError && error.status === 404)
    return (
      <div>
        <p className="mb-6 text-ink-soft">{notFound ? '找不到這個行程' : '讀取失敗'}</p>
        <Link to="/trips" className="text-accent underline underline-offset-4">
          回到行程列表
        </Link>
      </div>
    )
  }

  if (viewing) {
    // 四個 query 都到齊才組得出檢視模型
    if (!members || !expenses || !settlement) return <TripDetailSkeleton />
    return (
      <TripView
        data={fromOwnerData(trip, members, expenses, settlement)}
        onEdit={() => setViewing(false)}
      />
    )
  }

  return <TripEditor trip={trip} onView={() => setViewing(true)} />
}
