import { expect, test } from '@playwright/test'
import { addExpenseViaExpensePage, createTrip, gotoTab, recordOnPlace, signUp } from './helpers'

test('檢視模式看得到金額，看不到任何編輯控制項', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '晚餐',
    amount: '600',
  })

  await expect(page.getByRole('button', { name: '新增一天', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '檢視模式' }).click()

  await expect(page).toHaveURL(/view=1/)
  await expect(page.getByText('共花 600 元')).toBeVisible()
  // 晚餐沒有歸到任何一天，所以在「未指定花費」頁籤；結算在「分帳」頁籤
  await gotoTab(page, '未指定花費')
  await expect(page.getByText('晚餐')).toBeVisible()
  await gotoTab(page, '分帳')
  await expect(page.getByText('Bob → Alice')).toBeVisible()

  // 這三個是「檢視模式」的定義：編輯控制項一個都不在
  await expect(page.getByRole('button', { name: '新增一天', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '＋ 新增地點' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /拖曳排序/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /的操作$/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /記一筆/ })).toHaveCount(0)
  await expect(page.getByRole('combobox')).toHaveCount(0)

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
  await expect(guestPage.getByText('共花 600 元')).toBeVisible()
  await gotoTab(guestPage, '未指定花費')
  await expect(guestPage.getByText('晚餐')).toBeVisible()
  await gotoTab(guestPage, '分帳')
  await expect(guestPage.getByText('Bob → Alice')).toBeVisible()
  // 訪客沒有編輯入口，也看不到擁有者的外殼。
  // 新增/拖拉那三條跟檢視模式那條重複，但**不能省**：分享頁與檢視模式共用
  // 同一個 TripView，只守其中一邊的話，另一邊等於沒有守。
  await expect(guestPage.getByRole('button', { name: '編輯' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '登出' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '新增一天', exact: true })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: '＋ 新增地點' })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: /拖曳排序/ })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: /的操作$/ })).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: /記一筆/ })).toHaveCount(0)
  // 訪客不能改花費屬於哪一天（那是一個下拉選單）
  await expect(guestPage.getByRole('combobox')).toHaveCount(0)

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

  await recordOnPlace(page, '祇園', { title: '晚餐', amount: '3200', payer: 'Alice' })

  // 編輯模式就要看得到金額，不必切到檢視模式。
  // 3,200 會出現三次——剛記完自動展開的明細、收合列上的地點小計、
  // Day 標題的當日花費。少任何一個都算沒做完
  await expect(page.getByText('3,200')).toHaveCount(3)
  await expect(page.getByText('當日花費 3,200')).toBeVisible()

  // 就地刪除：在行程頁記的帳，原本只能跑回記帳頁才刪得掉
  await page.getByRole('button', { name: '刪除花費 晚餐' }).click()
  await expect(page.getByRole('button', { name: '刪除花費 晚餐' })).toHaveCount(0)
  await expect(page.getByText('當日花費 3,200')).toHaveCount(0)

  // 再記一次，讓後面的檢視模式斷言仍然成立
  await recordOnPlace(page, '祇園', { title: '晚餐', amount: '3200', payer: 'Alice' })
  await expect(page.getByText('當日花費 3,200')).toBeVisible()

  await page.getByRole('button', { name: '檢視模式' }).click()

  // 晚餐掛在祇園底下，機票在「未指定」——兩者都算進總額
  await expect(page.getByText('共花 11,720 元')).toBeVisible()
  await expect(page.getByText('當日花費 3,200')).toBeVisible()
  await gotoTab(page, '未指定花費')
  await expect(page.getByText('機票')).toBeVisible()
})

test('檢視模式一次只顯示一天，切頁籤後重新整理仍在同一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, ['伏見稻荷大社'])
  await page.getByRole('button', { name: '檢視模式' }).click()

  await expect(page.getByText('伏見稻荷大社')).toBeVisible()
  await gotoTab(page, 'Day 2')
  await expect(page).toHaveURL(/day=2/)
  await expect(page.getByText('伏見稻荷大社')).toHaveCount(0)

  await page.reload()
  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await expect(tabs.getByRole('link', { name: 'Day 2', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByText('伏見稻荷大社')).toHaveCount(0)
})

test('檢視模式沒有花費時，不顯示未指定花費與分帳頁籤', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await page.getByRole('button', { name: '檢視模式' }).click()

  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await expect(tabs.getByRole('link', { name: 'Day 1', exact: true })).toBeVisible()
  await expect(tabs.getByRole('link', { name: '未指定花費' })).toHaveCount(0)
  await expect(tabs.getByRole('link', { name: '分帳' })).toHaveCount(0)
})
