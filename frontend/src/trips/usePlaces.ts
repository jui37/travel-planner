import { useMutation } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'
import { applyMove, type MoveVars } from './applyMove'
import type { TripDetail } from './useTrip'

type PlaceBody = { name: string; gmaps_url: string | null; note: string | null }

// 與 useDays.ts 同名的區域函式，刻意不共用——兩個檔案各自讀得懂比省幾行重要
function invalidateTrip(tripId: number) {
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['trip', tripId] })
    // 列表頁的 place_count 也會被地點異動改變
    void queryClient.invalidateQueries({ queryKey: ['trips'] })
  }
}

export function useCreatePlace(tripId: number) {
  return useMutation({
    mutationFn: ({ dayId, ...body }: PlaceBody & { dayId: number }) =>
      unwrap<Schemas['PlaceOut']>(
        api.POST('/api/days/{day_id}/places', { params: { path: { day_id: dayId } }, body }),
      ),
    onSuccess: invalidateTrip(tripId),
  })
}

export function useUpdatePlace(tripId: number) {
  return useMutation({
    mutationFn: ({ placeId, ...body }: Partial<PlaceBody> & { placeId: number }) =>
      unwrap<Schemas['PlaceOut']>(
        api.PATCH('/api/places/{place_id}', {
          params: { path: { place_id: placeId } },
          body,
        }),
      ),
    onSuccess: invalidateTrip(tripId),
  })
}

export function useDeletePlace(tripId: number) {
  return useMutation({
    mutationFn: (placeId: number) =>
      unwrap<void>(
        api.DELETE('/api/places/{place_id}', { params: { path: { place_id: placeId } } }),
      ),
    onSuccess: () => {
      invalidateTrip(tripId)()
      // 刪掉地點時，掛在它上面的花費在伺服器端變成「未指定」（place_id 被設成 NULL）。
      // 花費清單是另一個 query，不重抓的話前端還以為它們掛在一個已經不存在的地點上，
      // 「未指定花費」頁籤就不會給它們日期選單——偏偏那是最需要重新指定的時候
      void queryClient.invalidateQueries({ queryKey: ['expenses', tripId] })
    },
  })
}


export function useMovePlace(tripId: number) {
  return useMutation({
    mutationFn: ({ placeId, dayId, position }: MoveVars) =>
      unwrap<void>(
        api.PATCH('/api/places/{place_id}/move', {
          params: { path: { place_id: placeId } },
          body: { day_id: dayId, position },
        }),
      ),

    onMutate: async (vars) => {
      // ① 不能省：在飛的背景重抓回來時會用舊資料蓋掉樂觀結果，畫面會跳兩次
      await queryClient.cancelQueries({ queryKey: ['trip', tripId] })
      // ② 快照必須是整棵樹——跨天搬移動到兩個列表，只存單一地點無法回滾
      const previous = queryClient.getQueryData<TripDetail>(['trip', tripId])
      // ③ 立刻改快取＝畫面立刻動
      queryClient.setQueryData<TripDetail>(['trip', tripId], (old) =>
        old ? applyMove(old, vars) : old,
      )
      return { previous }
    },

    // ④ 失敗把整棵樹換回快照；錯誤本身由 SaveErrorBanner 顯示（讀 useMutationState）
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(['trip', tripId], context.previous)
    },

    // ⑤ 不論成敗都重抓，讓伺服器有最後發言權——applyMove 與伺服器邏輯的
    //    任何分歧都會在這一步自我修正
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip', tripId] })
      void queryClient.invalidateQueries({ queryKey: ['trips'] })
    },
  })
}
