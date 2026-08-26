import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { PageSpinner } from '../ui/Spinner'
import { TripEditor } from './TripEditor'
import { useTrip } from './useTrip'

export function TripDetailPage() {
  const { tripId: tripIdParam } = useParams()
  const tripId = Number(tripIdParam)
  const validId = Number.isInteger(tripId) && tripId > 0
  // 網址是 /trips/abc 的話別浪費一次請求——後端會回 422，訊息還會變成「讀取失敗」
  const { data: trip, isPending, error } = useTrip(validId ? tripId : Number.NaN, validId)

  // 只有「手上完全沒有資料」時才整頁換成錯誤畫面。
  // 背景重抓失敗也會設定 error，那時把已經看得到的行程整個丟掉太粗暴。
  if (!trip) {
    if (isPending) return <PageSpinner />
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

  return <TripEditor trip={trip} />
}
