import { expect, test } from '@playwright/test'
import { addExpenseViaExpensePage, createTrip, signUp } from './helpers'

test('檢視模式看得到金額，看不到任何編輯控制項', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '晚餐',
    amount: '600',
  })

  await expect(page.getByRole('button', { name: '＋ 新增一天' })).toBeVisible()
  await page.getByRole('button', { name: '檢視模式' }).click()

  await expect(page).toHaveURL(/view=1/)
  await expect(page.getByText('共花 600 元')).toBeVisible()
  await expect(page.getByText('晚餐')).toBeVisible()
  await expect(page.getByText('Bob → Alice')).toBeVisible()

  // 這三個是「檢視模式」的定義：編輯控制項一個都不在
  await expect(page.getByRole('button', { name: '＋ 新增一天' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '＋ 新增地點' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /拖曳排序/ })).toHaveCount(0)

  // 模式寫在網址，不是元件狀態——重整之後還在
  await page.reload()
  await expect(page.getByText('共花 600 元')).toBeVisible()
})

test('訪客在分享頁看得到花費與分帳', async ({ page, browser }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '晚餐',
    amount: '600',
  })

  await page.getByRole('button', { name: '建立分享連結' }).click()
  const url = await page.locator('p.font-mono').innerText()

  // 全新的 context ＝ 另一台電腦、完全沒有 cookie
  const guest = await browser.newContext()
  const guestPage = await guest.newPage()
  await guestPage.goto(url)

  await expect(guestPage.getByRole('heading', { name: '京都四日' })).toBeVisible()
  await expect(guestPage.getByText('晚餐')).toBeVisible()
  await expect(guestPage.getByText('共花 600 元')).toBeVisible()
  await expect(guestPage.getByText('Bob → Alice')).toBeVisible()
  // 訪客沒有編輯入口，也看不到擁有者的外殼。
  // 新增/拖拉那三條跟檢視模式那條重複，但**不能省**：分享頁與檢視模式共用
  // 同一個 TripView，只守其中一邊的話，另一邊等於沒有守。
  await expect(guestPage.getByRole('button', { name: '編輯' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '登出' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '＋ 新增一天' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '＋ 新增地點' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: /拖曳排序/ })).toHaveCount(0)

  await guest.close()
})

test('在地點旁邊直接記一筆，金額出現在該地點底下', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  // 先用記帳頁建成員（成員管理刻意留在那一頁）
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '機票',
    amount: '8520',
  })

  await page.getByRole('button', { name: '為 祇園 記一筆' }).click()
  await page.getByLabel('花費項目').fill('晚餐')
  await page.getByLabel('金額').fill('3200')
  await page.getByLabel('誰付的').selectOption({ label: 'Alice' })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '記一筆', exact: true }).click()

  // 編輯模式就要看得到金額，不必切到檢視模式。
  // 3,200 會出現兩次——祇園底下的明細列與 Day 標題的當日花費。斷言 2 而不是「可見」，
  // 因為只有明細或只有合計都算沒做完
  await expect(page.getByText('3,200')).toHaveCount(2)
  await expect(page.getByText('當日花費 3,200')).toBeVisible()

  // 就地刪除：在行程頁記的帳，原本只能跑回記帳頁才刪得掉
  await page.getByRole('button', { name: '刪除花費 晚餐' }).click()
  await expect(page.getByRole('button', { name: '刪除花費 晚餐' })).toHaveCount(0)
  await expect(page.getByText('當日花費 3,200')).toHaveCount(0)

  // 再記一次，讓後面的檢視模式斷言仍然成立
  await page.getByRole('button', { name: '為 祇園 記一筆' }).click()
  await page.getByLabel('花費項目').fill('晚餐')
  await page.getByLabel('金額').fill('3200')
  await page.getByLabel('誰付的').selectOption({ label: 'Alice' })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '記一筆', exact: true }).click()
  await expect(page.getByText('當日花費 3,200')).toBeVisible()

  await page.getByRole('button', { name: '檢視模式' }).click()

  // 晚餐掛在祇園底下，機票在「未指定」——兩者都算進總額
  await expect(page.getByText('共花 11,720 元')).toBeVisible()
  await expect(page.getByRole('heading', { name: '未指定' })).toBeVisible()
  await expect(page.getByText('當日花費 3,200')).toBeVisible()
})
