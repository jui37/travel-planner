import { describe, expect, it, vi } from 'vitest'
import { ConfirmController } from './confirmController'

/** 逾時就視為「promise 沒有出口」——否則那種 bug 只會表現成測試卡住。 */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('promise 沒有出口')), 100),
    ),
  ])
}

describe('ConfirmController', () => {
  it('確定 → resolve true', async () => {
    const controller = new ConfirmController(() => {})
    const answer = controller.ask({ title: '刪除？' })
    controller.settle(true)
    await expect(withTimeout(answer)).resolves.toBe(true)
  })

  it('取消 → resolve false', async () => {
    const controller = new ConfirmController(() => {})
    const answer = controller.ask({ title: '刪除？' })
    controller.settle(false)
    await expect(withTimeout(answer)).resolves.toBe(false)
  })

  it('卸載時還開著的 promise 一定要有出口', async () => {
    const controller = new ConfirmController(() => {})
    const answer = controller.ask({ title: '刪除？' })
    // 模擬 Provider 被卸載（例如 session 過期被導去登入頁）
    controller.settle(false)
    await expect(withTimeout(answer)).resolves.toBe(false)
  })

  it('前一個還開著時又問一次，前一個要先有出口', async () => {
    const controller = new ConfirmController(() => {})
    const first = controller.ask({ title: '第一個' })
    const second = controller.ask({ title: '第二個' })
    await expect(withTimeout(first)).resolves.toBe(false)
    controller.settle(true)
    await expect(withTimeout(second)).resolves.toBe(true)
  })

  it('通知外界該顯示哪一個，答完之後收回', () => {
    const notify = vi.fn()
    const controller = new ConfirmController(notify)
    void controller.ask({ title: '刪除？' })
    expect(notify).toHaveBeenLastCalledWith({ title: '刪除？' })
    controller.settle(true)
    expect(notify).toHaveBeenLastCalledWith(null)
  })

  it('沒有東西在等的時候 settle 是 no-op，不會亂通知', () => {
    const notify = vi.fn()
    const controller = new ConfirmController(notify)
    controller.settle(false)
    expect(notify).not.toHaveBeenCalled()
  })
})
