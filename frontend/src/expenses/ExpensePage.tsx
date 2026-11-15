import { Navigate, useParams } from 'react-router'

/**
 * 舊網址 /trips/:id/expenses 的轉址。
 *
 * 記帳分帳原本是獨立的一頁，現在是行程頁的「分帳」頁籤。保留這條路由是為了
 * 舊書籤與瀏覽器歷史紀錄：直接拿掉的話，那些連結會掉到「找不到這個頁面」。
 */
export function ExpensePage() {
  const { tripId } = useParams()
  // replace：轉址不該留在歷史紀錄裡，不然按上一頁會被彈回來，永遠回不去
  return <Navigate to={`/trips/${tripId}?tab=split`} replace />
}
