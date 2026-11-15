import type { Locator, Page } from '@playwright/test'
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

/** 點行程頁上方的某個頁籤，並等它成為目前頁。 */
export async function gotoTab(page: Page, name: string): Promise<void> {
  // exact：頁籤名稱是「Day 1」，不加的話會同時命中「Day 10」
  const tab = page.getByRole('navigation', { name: '行程分頁' }).getByRole('link', { name, exact: true })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-current', 'page')
}

/** 建立行程、加 dayCount 天、在第一天加 places 裡的地點，停在編輯頁的第 1 天 */
export async function createTrip(
  page: Page,
  dayCount: number,
  places: string[],
): Promise<void> {
  await page.getByLabel('標題').fill('京都四日')
  await page.getByRole('button', { name: '建立行程' }).click()
  await page.getByRole('link', { name: /京都四日/ }).click()
  await expect(page.getByRole('heading', { name: '京都四日' })).toBeVisible()

  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  for (let i = 0; i < dayCount; i += 1) {
    await page.getByRole('button', { name: '新增一天', exact: true }).click()
    // 新增之後會自動跳到新的那一天
    await expect(tabs.getByRole('link', { name: `Day ${i + 1}`, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
  }
  if (dayCount > 1) await gotoTab(page, 'Day 1')

  for (const name of places) {
    // 新增區塊預設收合。成功後刻意不收合，所以整個迴圈只需要打開一次
    const open = page.getByRole('button', { name: '＋ 新增地點' })
    if (await open.isVisible()) await open.click()

    await page.getByLabel('新增地點名稱').fill(name)
    // exact 不能省：getByRole 的 name 預設是**子字串**比對，
    // 不加的話「新增」會同時命中「＋ 新增地點」
    await page.getByRole('button', { name: '新增', exact: true }).click()
    await expect(page.getByLabel(`地點名稱：${name}`)).toBeVisible()
  }
}

/** 第 dayIndex 天目前的地點名稱順序。一天一頁，所以會先切到那一天的頁籤 */
export async function namesInDay(page: Page, dayIndex: number): Promise<string[]> {
  await gotoTab(page, `Day ${dayIndex + 1}`)
  return page
    .locator('li [aria-label^="地點名稱"]')
    .evaluateAll((els) => els.map((el) => (el as HTMLTextAreaElement).value))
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

/**
 * 用真的觸控事件把 from 拖到 to。
 *
 * 為什麼不用 locator.dragTo()：那個走的是滑鼠事件，測不到觸控那條程式路徑——
 * 而觸控正是 M7 唯一沒被涵蓋、也正好壞掉的那條。
 *
 * 為什麼要動用 CDP：Playwright 的 page.touchscreen 只有 tap()，沒有 move()，
 * 沒辦法組出一個拖曳手勢。Input.dispatchTouchEvent 是目前唯一的辦法。
 */
export async function touchDrag(page: Page, from: Locator, to: Locator): Promise<void> {
  // CDP 收的是「視窗座標」，元素捲出畫面外的話算出來的位置會是錯的
  await from.scrollIntoViewIfNeeded()
  const a = await from.boundingBox()
  const b = await to.boundingBox()
  if (!a || !b) throw new Error('元素不在畫面上，量不到位置')

  const cdp = await page.context().newCDPSession(page)
  const x = a.x + a.width / 2
  const startY = a.y + a.height / 2
  const endY = b.y + b.height / 2

  const send = (type: string, touchPoints: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent' as never, { type, touchPoints } as never)

  const STEPS = 12
  await send('touchStart', [{ x, y: startY }])
  for (let i = 1; i <= STEPS; i += 1) {
    await send('touchMove', [{ x, y: startY + ((endY - startY) * i) / STEPS }])
    // 分段移動並讓每一步落在不同的動畫影格：dnd-kit 用 requestAnimationFrame
    // 重算落點，所有事件擠在同一個影格內送完的話它只會算一次，等於一步到位
    await page.waitForTimeout(30)
  }
  await send('touchEnd', [])
}

/** 到「分帳」頁籤加兩個成員、記一筆由第一個人付的均分花費（不歸屬任何一天），然後回到第 1 天。 */
export async function addExpenseViaExpensePage(
  page: Page,
  opts: { members: [string, string]; title: string; amount: string },
): Promise<void> {
  await gotoTab(page, '分帳')

  // 成員表單預設收合；成功後不收合，所以迴圈前開一次就好。
  // 不要用 isVisible() 判斷要不要開——成員還在載入時按鈕不存在，
  // isVisible() 會回 false 而跳過點擊，接著 fill 就等到逾時。
  // click() 本身會自動等待元素出現，這裡不需要自己判斷
  await page.getByRole('button', { name: '＋ 新增成員' }).click()

  for (const name of opts.members) {
    await page.getByLabel('新增成員名稱').fill(name)
    // exact 不能省：不加的話「新增」會命中「＋ 新增成員」與「＋ 新增花費」
    await page.getByRole('button', { name: '新增', exact: true }).click()
    await expect(page.getByRole('button', { name: `刪除 ${name}` })).toBeVisible()
  }

  await page.getByRole('button', { name: '＋ 新增花費' }).click()
  await page.getByLabel('花費項目').fill(opts.title)
  await page.getByLabel('金額').fill(opts.amount)
  await page.getByLabel('誰付的').selectOption({ label: opts.members[0] })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '記一筆' }).click()
  await expect(page.getByRole('button', { name: `刪除 ${opts.title}` })).toBeVisible()

  await gotoTab(page, 'Day 1')
}

/** 打開某個地點的「⋯」選單並點其中一項。 */
export async function placeMenu(page: Page, place: string, item: string): Promise<void> {
  await page.getByRole('button', { name: `「${place}」的操作` }).click()
  await page.getByRole('menuitem', { name: item }).click()
}

/** 從地點的選單記一筆由 payer 付、前兩位成員均分的花費。成員要先存在。 */
export async function recordOnPlace(
  page: Page,
  place: string,
  opts: { title: string; amount: string; payer: string },
): Promise<void> {
  await placeMenu(page, place, '記一筆')
  await page.getByLabel('花費項目').fill(opts.title)
  await page.getByLabel('金額').fill(opts.amount)
  await page.getByLabel('誰付的').selectOption({ label: opts.payer })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  // exact：選單項目與卡片裡的「＋ 記一筆」都含這三個字，送出鍵是唯一完全相同的
  await page.getByRole('button', { name: '記一筆', exact: true }).click()
  await expect(page.getByLabel('花費項目')).toHaveCount(0)
}
