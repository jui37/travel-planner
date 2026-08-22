import { useMutation, useQuery } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'

export type TripDetail = Schemas['TripDetailOut']
export type Day = Schemas['DayOut']
export type Place = Schemas['PlaceOut']

export function useTrip(tripId: number, enabled = true) {
  return useQuery<TripDetail>({
    queryKey: ['trip', tripId],
    enabled,
    queryFn: () =>
      unwrap(api.GET('/api/trips/{trip_id}', { params: { path: { trip_id: tripId } } })),
  })
}

export function useUpdateTrip(tripId: number) {
  return useMutation({
    mutationFn: (body: { title?: string; start_date?: string | null }) =>
      unwrap<Schemas['TripOut']>(
        api.PATCH('/api/trips/{trip_id}', { params: { path: { trip_id: tripId } }, body }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip', tripId] })
      // 標題與起始日也顯示在列表頁，兩邊都要重抓
      void queryClient.invalidateQueries({ queryKey: ['trips'] })
    },
  })
}

export function useCreateShare(tripId: number) {
  return useMutation({
    mutationFn: () =>
      unwrap<Schemas['ShareOut']>(
        api.POST('/api/trips/{trip_id}/share', { params: { path: { trip_id: tripId } } }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trip', tripId] }),
  })
}

export function useRevokeShare(tripId: number) {
  return useMutation({
    mutationFn: () =>
      unwrap<void>(
        api.DELETE('/api/trips/{trip_id}/share', { params: { path: { trip_id: tripId } } }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trip', tripId] }),
  })
}
