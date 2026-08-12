import { useQuery } from '@tanstack/react-query'
import { ApiError, api, unwrap, type Schemas } from '../api/client'

export type User = Schemas['UserOut']

/**
 * 401 不是錯誤，是「沒登入」這個正常狀態，所以回 null 而不是丟例外。
 * 這樣 ProtectedRoute 只要看值就好，不必處理 error 分支。
 */
export function useMe() {
  return useQuery<User | null>({
    queryKey: ['me'],
    retry: false,
    queryFn: async () => {
      try {
        return await unwrap<User>(api.GET('/api/auth/me'))
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
  })
}
