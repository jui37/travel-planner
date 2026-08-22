import { useQuery } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'

export type SharedTrip = Schemas['SharedTripOut']

export function useSharedTrip(slug: string) {
  return useQuery<SharedTrip>({
    queryKey: ['shared', slug],
    enabled: slug.length > 0,
    // 404 是「連結無效或已撤銷」，是正常結果不是暫時性錯誤，重試沒有意義
    retry: false,
    queryFn: () =>
      unwrap(api.GET('/api/shared/{share_slug}', { params: { path: { share_slug: slug } } })),
  })
}
