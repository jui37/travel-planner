import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

/** 每次執行用不同的 email，避免多次跑測試互相干擾 */
export function uniqueEmail(): string {
  return `e2e-${Math.random().toString(36).slice(2, 10)}@example.com`
}

/** 註冊一個新帳號並停在行程列表 */
export async function signUp(page: Page): Promise<void> {
  await page.goto('/register')
  await page.getByLabel('顯示名稱').fill('E2E')
  await page.getByLabel('Email').fill(uniqueEmail())
  await page.getByLabel('密碼').fill('pw12345678')
  await page.getByRole('button', { name: '建立帳號' }).click()
  await expect(page.getByRole('heading', { name: '我的行程' })).toBeVisible()
}

/** 建立行程、加 dayCount 天、在第一天加 places 裡的地點，停在編輯頁 */
export async function createTrip(
  page: Page,
  dayCount: number,
  places: string[],
): Promise<void> {
  await page.getByLabel('標題').fill('京都四日')
  await page.getByRole('button', { name: '建立行程' }).click()
  await page.getByRole('link', { name: /京都四日/ }).click()
  await expect(page.getByRole('heading', { name: '京都四日' })).toBeVisible()

  for (let i = 0; i < dayCount; i += 1) {
    await page.getByRole('button', { name: '＋ 新增一天' }).click()
    await expect(page.getByRole('heading', { name: `Day ${i + 1}` })).toBeVisible()
  }

  for (const name of places) {
    await page.getByLabel('新增地點名稱').first().fill(name)
    await page.getByRole('button', { name: '＋ 新增地點' }).first().click()
    await expect(page.getByLabel(`地點名稱：${name}`)).toBeVisible()
  }
}

/** 第 dayIndex 天目前的地點名稱順序 */
export async function namesInDay(page: Page, dayIndex: number): Promise<string[]> {
  return page
    .locator('section')
    .nth(dayIndex)
    .locator('li input[aria-label^="地點名稱"]')
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))
}

/**
 * 等 dnd-kit 靜下來——也就是它的無障礙播報連續一小段時間沒有再變動。
 *
 * 這不是 sleep：它等的是「狀態不再改變」這個條件，達成就立刻回來。
 * 需要它的原因見 pressDragKey。
 */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.querySelector('[role="status"]')
    if (!el) return false
    const w = window as unknown as { __ann?: string | null; __annAt?: number }
    if (w.__ann !== el.textContent) {
      w.__ann = el.textContent
      w.__annAt = performance.now()
      return false
    }
    return performance.now() - (w.__annAt ?? 0) > 100
  })
}

/**
 * 按一個拖拉按鍵，並確認 dnd-kit 真的處理了它。
 *
 * 為什麼要先 settle：dnd-kit 用 requestAnimationFrame 與 transition 計算下一個落點。
 * 若在拿起或上一次移動的過渡還沒結束時就送出下一個按鍵，它算出的最近落點仍是原處，
 * 那次按鍵等於被吃掉——這個競態實測會造成約六分之一的間歇性失敗。
 *
 * 為什麼不用 waitForTimeout：sleep 是把 flaky 藏起來而不是解決。這裡等的是**狀態**
 * ——先等播報停止變動（版面已穩定），按下之後再等播報改變（按鍵已被處理）。
 * 那個播報區本來是給螢幕閱讀器用的，在這裡剛好是唯一可觀察的內部狀態訊號。
 */
export async function pressDragKey(page: Page, key: string): Promise<void> {
  await settle(page)
  const live = page.locator('[role="status"]')
  const before = (await live.textContent()) ?? ''
  await page.keyboard.press(key)
  await expect(live).not.toHaveText(before)
}
