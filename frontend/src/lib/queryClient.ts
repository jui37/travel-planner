import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

/**
 * 撞到 401 就讓 ['me'] 失效；me 重抓後會變成 null，ProtectedRoute 自己會把人導走。
 *
 * 刻意不在這裡呼叫 navigate()——那會讓「跳頁」變成散落各處的副作用，難追也難測。
 * 這裡只把 401 收斂成一個狀態，畫面是狀態的函數。
 */
function onError(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    void queryClient.invalidateQueries({ queryKey: ['me'] })
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 4xx 是後端明確拒絕，重試沒有意義；只有網路層失敗才值得重試
      retry: (count, error) => !(error instanceof ApiError) && count < 2,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
})
