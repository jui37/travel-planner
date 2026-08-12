import { QueryObserver } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { queryClient, resetIdentity } from './queryClient'

/**
 * 這支測試守的是一個很容易被「簡化」掉的細節：
 * resetIdentity 必須先 setQueryData 再移除其他 key。
 * 若有人改成 queryClient.clear() 開頭，掛載中的 observer 收不到通知，
 * ProtectedRoute 就不會重繪、登出後畫面不會跳走。
 */
describe('resetIdentity', () => {
  beforeEach(() => {
    queryClient.clear()
  })

  function observeMe() {
    const observer = new QueryObserver(queryClient, { queryKey: ['me'], enabled: false })
    const seen: unknown[] = []
    const unsubscribe = observer.subscribe((result) => seen.push(result.data))
    return { seen, unsubscribe }
  }

  it('登出時會通知掛載中的 observer（不是只改快取）', () => {
    queryClient.setQueryData(['me'], { id: 1, display_name: 'Alice' })
    const { seen, unsubscribe } = observeMe()

    resetIdentity(null)

    expect(seen).toContain(null)
    unsubscribe()
  })

  it('登入時會通知掛載中的 observer', () => {
    queryClient.setQueryData(['me'], null)
    const { seen, unsubscribe } = observeMe()

    const bob = { id: 2, display_name: 'Bob' }
    resetIdentity(bob)

    expect(seen).toContainEqual(bob)
    unsubscribe()
  })

  it('會清掉上一個身分的其他快取', () => {
    queryClient.setQueryData(['me'], { id: 1, display_name: 'Alice' })
    queryClient.setQueryData(['trips'], [{ id: 1, title: 'Alice 的行程' }])
    queryClient.setQueryData(['trip', 1], { id: 1, title: 'Alice 的行程' })

    resetIdentity({ id: 2, display_name: 'Bob' })

    expect(queryClient.getQueryData(['trips'])).toBeUndefined()
    expect(queryClient.getQueryData(['trip', 1])).toBeUndefined()
  })

  it('me 本身不會被連帶清掉', () => {
    const bob = { id: 2, display_name: 'Bob' }
    resetIdentity(bob)

    expect(queryClient.getQueryData(['me'])).toEqual(bob)
  })
})
