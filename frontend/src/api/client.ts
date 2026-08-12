import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export type Schemas = components['schemas']

/** 後端回非 2xx 時丟這個。status 是給 401/404/409/429 分流用的。
 *  欄位分開宣告而非用建構子參數屬性——tsconfig 開了 erasableSyntaxOnly，
 *  那個語法會產生執行期程式碼，不被允許。 */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  credentials: 'include',
})

type Result<T> = { data?: T; error?: unknown; response: Response }

/** 把 openapi-fetch 的 {data, error} 攤平成「成功回值、失敗丟例外」，好接 TanStack Query。 */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await call
  if (!response.ok) throw new ApiError(response.status, detailOf(error, response))
  return data as T
}

/** FastAPI 的錯誤有兩種形狀：{"detail": "字串"} 與 422 的 {"detail": [{msg, loc}]}。 */
function detailOf(error: unknown, response: Response): string {
  if (error && typeof error === 'object' && 'detail' in error) {
    const detail = (error as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: unknown }
      if (typeof first.msg === 'string') return first.msg
    }
  }
  return `HTTP ${response.status}`
}
