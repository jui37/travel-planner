import type { TripDetail } from './useTrip'

export type MoveVars = { placeId: number; dayId: number; position: number }

/**
 * 樂觀更新用：把一次搬移套到行程樹上，回傳**新的**樹（不修改傳入的那棵）。
 *
 * ⚠️ 這是伺服器 move_place 邏輯的前端複製品，兩邊可能漂移。
 * 之所以能接受重複邏輯，是因為 mutation 的 onSettled 不論成敗都會重抓——
 * 任何分歧會在一次往返內自我修正。樂觀更新只需要「大部分時候猜對」，
 * 不需要「永遠正確」；那是它跟真正的離線同步最根本的差別。
 *
 * 保持純函式（不碰 React、不碰網路）是刻意的：拖拉最容易錯的部分
 * ——索引計算、跨容器的處理順序、邊界夾住——因此全部可以用 Vitest 測。
 */
export function applyMove(trip: TripDetail, { placeId, dayId, position }: MoveVars): TripDetail {
  const moved = trip.days.flatMap((day) => day.places).find((p) => p.id === placeId)
  const targetExists = trip.days.some((day) => day.id === dayId)
  // 找不到就原封不動回傳同一個參照——呼叫端可以用 === 判斷「沒有變化」
  if (!moved || !targetExists) return trip

  const days = trip.days.map((day) => ({
    ...day,
    places: day.places.filter((p) => p.id !== placeId),
  }))

  const target = days.find((day) => day.id === dayId)
  if (!target) return trip
  const index = Math.max(1, Math.min(position, target.places.length + 1)) - 1
  target.places.splice(index, 0, moved)

  return {
    ...trip,
    days: days.map((day) => ({
      ...day,
      places: day.places.map((p, i) => ({ ...p, position: i + 1 })),
    })),
  }
}
