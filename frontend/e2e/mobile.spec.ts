import { expect, test, type Page } from '@playwright/test'
import { addExpenseViaExpensePage, createTrip, gotoTab, signUp } from './helpers'

/**
 * 390px 下不可以出現水平捲動。
 *
 * 這條是「手機版有沒有壞」唯一客觀、可重複的檢查。肉眼審查會漏，
 * 而且下一個人改版面時不會記得要再看一次。
 */
async function expectNoHorizontalOverflow(page: Page, where: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const el = document.documentElement
    return el.scrollWidth - el.clientWidth
  })
  expect(overflow, `${where} 在窄螢幕下有 ${overflow}px 的水平溢出`).toBeLessThanOrEqual(0)
}

test('每一頁在窄螢幕下都不會水平溢出', async ({ page, browser }) => {
  await page.goto('/login')
  await expectNoHorizontalOverflow(page, '登入頁')

  await signUp(page)
  await expectNoHorizontalOverflow(page, '行程列表')

  await createTrip(page, 1, ['非常長的地點名稱用來測試版面會不會被撐破'])
  await expectNoHorizontalOverflow(page, '行程編輯頁')

  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '一個很長的花費項目名稱',
    amount: '12345',
  })
  await expectNoHorizontalOverflow(page, '行程編輯頁（有花費）')

  await page.getByRole('button', { name: '檢視模式' }).click()
  await expectNoHorizontalOverflow(page, '檢視模式')

  await page.getByRole('button', { name: '編輯' }).click()
  await page.getByRole('button', { name: '建立分享連結' }).click()
  const url = await page.locator('p.font-mono').innerText()
  await expectNoHorizontalOverflow(page, '分享區塊展開後')

  // 對話框也要檢查——固定寬度的 modal 是最典型的溢出來源
  await page.getByRole('button', { name: '停止分享' }).click()
  await expect(page.getByRole('button', { name: '確定停止' })).toBeVisible()
  await expectNoHorizontalOverflow(page, '確認對話框')
  await page.keyboard.press('Escape')

  const guest = await browser.newContext()
  const guestPage = await guest.newPage()
  await guestPage.setViewportSize({ width: 390, height: 844 })
  await guestPage.goto(url)
  await expectNoHorizontalOverflow(guestPage, '分享頁')
  await guest.close()
})

test('十五天的行程：頁籤列自己捲動，整頁不出現橫向捲軸', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 15, [])
  await expectNoHorizontalOverflow(page, '十五天的編輯頁')

  // 「＋」不能跟著頁籤一起被捲到畫面外：天數一多它就在一千多 px 之外，
  // 而手機的捲軸平常是隱藏的，使用者不會知道要往右捲才找得到新增一天
  await expect(page.getByRole('button', { name: '新增一天', exact: true })).toBeInViewport({
    ratio: 1,
  })

  // 直接用網址到最後一天：目前的頁籤要自己捲進可見範圍
  await page.goto(page.url().split('?')[0] + '?day=15')
  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await expect(tabs.getByRole('link', { name: 'Day 15', exact: true })).toBeInViewport()
  await expectNoHorizontalOverflow(page, '十五天的編輯頁（第 15 天）')

  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(tabs.getByRole('link', { name: 'Day 15', exact: true })).toBeInViewport()
  await expectNoHorizontalOverflow(page, '十五天的檢視模式')
  await gotoTab(page, 'Day 14')
})
