import { useMutation, useQuery } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'

export type TripListItem = Schemas['TripListItemOut']

export function useTrips() {
  return useQuery<TripListItem[]>({
    queryKey: ['trips'],
    queryFn: () => unwrap(api.GET('/api/trips')),
  })
}

export function useCreateTrip() {
  return useMutation({
    mutationFn: (body: { title: string; start_date: string | null }) =>
      unwrap<Schemas['TripOut']>(api.POST('/api/trips', { body })),
    // 讓列表失效而不是自己把新項目塞進快取——少一個會拼錯的地方，
    // 而且伺服器算出來的 day_count/place_count 才是對的
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  })
}

export function useDeleteTrip() {
  return useMutation({
    mutationFn: (tripId: number) =>
      unwrap<void>(api.DELETE('/api/trips/{trip_id}', { params: { path: { trip_id: tripId } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  })
}
