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

/**
 * 身分改變（登入成功、登出）時重設快取。登入傳 user、登出傳 null。
 *
 * 順序是關鍵，不能對調：
 *
 * 1. 先 `setQueryData(['me'])`——這一步會**通知掛載中的 observer**，
 *    ProtectedRoute 才會重繪並做出導向決定。
 * 2. 再移除其他所有 key——把上一個身分的資料清掉，避免下一個使用者
 *    讀到殘留的快取（`staleTime` 30 秒內甚至不會重抓）。
 *
 * 為什麼不用 `queryClient.clear()`：它會銷毀 Query 物件並從 cache 移除，
 * 但**不通知 observer**（observer 從不訂閱 queryCache）。先 clear 再 setQueryData
 * 的話，setQueryData 建立的是一個零 observer 的新 Query——快取值變了、
 * 畫面卻完全沒收到通知。實測：observer 通知次數 0、仍回報舊使用者。
 */
export function resetIdentity(me: unknown) {
  queryClient.setQueryData(['me'], me)
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
}
