import { useMutation } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'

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
    onSuccess: invalidateTrip(tripId),
  })
}
