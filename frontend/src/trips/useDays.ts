import { useMutation } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'
import type { TripDetail } from './useTrip'

/**
 * 天與地點的任何異動都重抓整棵樹。
 *
 * 後端的 GET /api/trips/{id} 本來就一次回完整結構（且只用一次 IN 查詢，
 * 沒有 N+1），所以重抓的成本很低；反過來在前端手動拼接局部狀態
 * ——插入位置、position 重編號、父子關係——才是 bug 溫床。
 *
 * M7 做拖拉排序時才會針對那一個動作破例做樂觀更新，且要有回滾。
 */
function invalidateTrip(tripId: number) {
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['trip', tripId] })
    // 列表頁顯示 day_count / place_count，天與地點的異動會改變那兩個數字。
    // 少了這行，從編輯頁按上一頁回列表會看到過期的統計（staleTime 30 秒內不重抓）。
    void queryClient.invalidateQueries({ queryKey: ['trips'] })
  }
}

export function useCreateDay(tripId: number) {
  return useMutation({
    mutationFn: (body: { note: string | null }) =>
      unwrap<Schemas['DayOut']>(
        api.POST('/api/trips/{trip_id}/days', { params: { path: { trip_id: tripId } }, body }),
      ),
    onSuccess: (created) => {
      // 先把新的一天放進快取，再重抓。一天一頁之後，新增完會立刻把網址切到
      // 新的那一天；只靠重抓的話，資料回來之前「第 N 天」還不存在，
      // 畫面會先閃回第 1 天再跳過去
      queryClient.setQueryData<TripDetail>(['trip', tripId], (old) =>
        old && !old.days.some((day) => day.id === created.id)
          ? { ...old, days: [...old.days, created] }
          : old,
      )
      invalidateTrip(tripId)()
    },
  })
}

export function useUpdateDay(tripId: number) {
  return useMutation({
    mutationFn: ({ dayId, note }: { dayId: number; note: string | null }) =>
      unwrap<Schemas['DayOut']>(
        api.PATCH('/api/days/{day_id}', { params: { path: { day_id: dayId } }, body: { note } }),
      ),
    onSuccess: invalidateTrip(tripId),
  })
}

export function useDeleteDay(tripId: number) {
  return useMutation({
    mutationFn: (dayId: number) =>
      unwrap<void>(api.DELETE('/api/days/{day_id}', { params: { path: { day_id: dayId } } })),
    onSuccess: (_data, dayId) => {
      // 同上：先從快取拿掉，畫面才不會在重抓回來之前繼續顯示已經刪掉的那一天
      queryClient.setQueryData<TripDetail>(['trip', tripId], (old) =>
        old ? { ...old, days: old.days.filter((day) => day.id !== dayId) } : old,
      )
      invalidateTrip(tripId)()
    },
  })
}
