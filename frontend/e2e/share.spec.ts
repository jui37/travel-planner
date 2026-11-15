import { expect, test } from '@playwright/test'
import { createTrip, signUp } from './helpers'

test('分享連結讓未登入訪客看得到，停止分享後失效', async ({ page, browser }) => {
  await signUp(page)
  await createTrip(page, 1, ['伏見稻荷大社', '錦市場'])

  await page.getByRole('button', { name: '建立分享連結' }).click()

  // 網址會顯示在畫面上，直接讀出來
  const url = await page.locator('p.font-mono').innerText()
  expect(url).toContain('/shared/')

  // 全新的 context ＝ 另一台電腦、完全沒有 cookie。
  // 這是這條測試不可取代的地方：它跨越「登入」與「未登入」兩個世界
  const guest = await browser.newContext()
  const guestPage = await guest.newPage()
  await guestPage.goto(url)

  await expect(guestPage.getByRole('heading', { name: '京都四日' })).toBeVisible()
  await expect(guestPage.getByText('伏見稻荷大社')).toBeVisible()
  // 分享頁也是一天一頁，但沒有新增一天的入口
  await expect(guestPage.getByRole('navigation', { name: '行程分頁' })).toBeVisible()
  await expect(guestPage.getByRole('button', { name: '新增一天', exact: true })).toHaveCount(0)
  // 訪客不該看到擁有者的介面
  await expect(guestPage.getByRole('button', { name: '登出' })).toHaveCount(0)

  // 擁有者停止分享
  // 自訂對話框，不再是瀏覽器的原生 confirm，所以不需要 page.on('dialog')
  await page.getByRole('button', { name: '停止分享' }).click()
  await page.getByRole('button', { name: '確定停止' }).click()
  await expect(page.getByRole('button', { name: '建立分享連結' })).toBeVisible()

  // 訪客重整 → 失效
  await guestPage.reload()
  await expect(guestPage.getByText('這個分享連結無效或已被停用')).toBeVisible()

  await guest.close()
})
