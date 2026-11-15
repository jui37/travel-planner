import { expect, test } from '@playwright/test'
import {
  addExpenseViaExpensePage,
  createTrip,
  gotoTab,
  placeMenu,
  recordOnPlace,
  signUp,
} from './helpers'

test('備註是選填的：沒內容時只有一個連結', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])

  // 預設不該有備註輸入框——大多數地點不會有備註，常駐的空欄位只是佔位
  await expect(page.getByLabel('「祇園」的備註')).toHaveCount(0)
  await expect(page.getByLabel('第 1 天的備註')).toHaveCount(0)

  await placeMenu(page, '祇園', '新增備註')
  await page.getByLabel('「祇園」的備註').fill('要早點去')
  // 等存檔的回應回來再往下走。移開焦點只是「送出」請求；緊接著重新整理的話
  // 瀏覽器會把還在路上的請求取消掉，備註就沒存到——那是測試跑太快，不是功能壞了
  const saved = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().includes('/api/places/'),
  )
  await page.getByRole('heading', { name: '京都四日' }).click() // 移開焦點觸發儲存
  await saved

  // 重整之後有內容，所以直接顯示，不再需要那個連結
  await page.reload()
  await expect(page.getByLabel('「祇園」的備註')).toHaveValue('要早點去')
  // 有內容之後，選單裡的字樣從「新增」變成「編輯」
  await page.getByRole('button', { name: '「祇園」的操作' }).click()
  await expect(page.getByRole('menuitem', { name: '編輯備註' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: '新增備註' })).toHaveCount(0)
})

test('分帳頁籤的兩個表單預設都是收合的', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await gotoTab(page, '分帳')

  // 收合時輸入框根本不存在，不是被藏起來
  await expect(page.getByLabel('新增成員名稱')).toHaveCount(0)
  await page.getByRole('button', { name: '＋ 新增成員' }).click()
  await expect(page.getByLabel('新增成員名稱')).toBeVisible()

  // 花費區塊要先有成員才會出現——沒有成員時 SplitPanel 顯示的是空狀態，
  // 整個 ExpenseSection 根本不 render
  await page.getByLabel('新增成員名稱').fill('Alice')
  await page.getByRole('button', { name: '新增', exact: true }).click()
  await expect(page.getByRole('button', { name: '刪除 Alice' })).toBeVisible()

  await expect(page.getByLabel('花費項目')).toHaveCount(0)
  await page.getByRole('button', { name: '＋ 新增花費' }).click()
  await expect(page.getByLabel('花費項目')).toBeVisible()

  // 觸發鍵與送出鍵不可撞名，否則 getByRole 的子字串比對會同時命中兩個
  await expect(page.getByRole('button', { name: '新增', exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: '記一筆', exact: true })).toHaveCount(1)
})

test('選單裡的刪除是紅色，而且選單平常是收起來的', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])

  // 平常畫面上一個紅字都沒有：破壞性操作收在選單裡，不搶注意力
  await expect(page.getByRole('menuitem')).toHaveCount(0)

  await page.getByRole('button', { name: '「祇園」的操作' }).click()
  const del = page.getByRole('menuitem', { name: '刪除地點' })
  // danger #a3241c。選單是使用者自己打開的，裡面只有這一項是紅的
  expect(await del.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(163, 36, 28)')
  const other = page.getByRole('menuitem', { name: '記一筆' })
  expect(await other.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(163, 36, 28)')
})

test('確認對話框的確認鍵是紅底', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await page.getByRole('link', { name: '← 回到行程列表' }).click()

  await page.getByRole('button', { name: '刪除', exact: true }).click()
  const confirmButton = page.getByRole('button', { name: '確定刪除' })
  await expect(confirmButton).toBeVisible()

  // 不可逆的那一步，常駐紅
  expect(await confirmButton.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(163, 36, 28)',
  )
})

test('Day 標題是大字，地點是卡片', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['伏見稻荷大社'])

  const heading = page.getByRole('heading', { name: 'Day 1' })
  const size = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(size).toBeGreaterThanOrEqual(28)

  const card = page.locator('li', { has: page.getByLabel('地點名稱：伏見稻荷大社') })
  expect(await card.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(255, 255, 255)',
  )
})

test('很長的地點名稱不會把操作擠出畫面', async ({ page }) => {
  // 這條只確認「卡片右側的操作留在畫面內」。名稱本身有沒有換行、
  // 看不看得到全名，由 menu.spec.ts 的多行輸入框那幾條守；
  // 檢視模式會不會被撐破，看下面那一條
  await page.setViewportSize({ width: 375, height: 700 })
  await signUp(page)
  const long = '很長的名稱'.repeat(20)
  await createTrip(page, 1, [long])

  const del = page.getByRole('button', { name: `「${long}」的操作` })
  const box = await del.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('檢視模式：一長串沒有空白的名稱與備註不會撐破頁面', async ({ page }) => {
  // 中文每個字都是斷行點，測不出這個問題；沒有空白的英文、網址、代碼才會。
  // 檢視模式的名稱是純文字，會不會撐破版面完全看 CSS 的換行規則——
  // 而檢視模式正是公開分享頁用的那個元件
  await page.setViewportSize({ width: 375, height: 700 })
  await signUp(page)
  const long = 'Supercalifragilisticexpialidocious'.repeat(3)
  await createTrip(page, 1, [long])

  await placeMenu(page, long, '新增備註')
  await page.getByLabel(`「${long}」的備註`).fill('https://example.com/' + 'a'.repeat(100))
  await page.getByRole('heading', { name: '京都四日' }).click() // 移開焦點觸發儲存

  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(page.getByText(long)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('選單按 Esc 關閉並把焦點還給按鈕；點外面也會關', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['錦市場'])

  const trigger = page.getByRole('button', { name: '「錦市場」的操作' })
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')

  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(trigger).toBeFocused()

  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.getByRole('heading', { name: '京都四日' }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
})

test('很長的花費標題不會把金額擠出畫面（編輯與檢視）', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await signUp(page)
  await createTrip(page, 1, ['錦市場'])
  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '機票', amount: '8520' })

  const long = 'Supercalifragilisticexpialidocious'.repeat(3)
  await recordOnPlace(page, '錦市場', { title: long, amount: '300', payer: 'Alice' })
  await expect(page.getByText(long)).toBeVisible()
  const width = () => page.evaluate(() => document.documentElement.scrollWidth)
  expect(await width()).toBeLessThanOrEqual(375)

  await page.getByRole('button', { name: '檢視模式' }).click()
  await page.getByRole('button', { name: /1 筆花費/ }).click()
  await expect(page.getByText(long)).toBeVisible()
  expect(await width()).toBeLessThanOrEqual(375)
})

test('切換編輯／檢視模式時留在同一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, ['祇園'])
  await gotoTab(page, 'Day 2')

  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(page).toHaveURL(/view=1/)
  await expect(page).toHaveURL(/day=2/)
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()

  await page.getByRole('button', { name: '編輯' }).click()
  await expect(page).toHaveURL(/day=2/)
  await expect(page).not.toHaveURL(/view=1/)
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()
})

test('刪掉目前所在的最後一天，落在新的最後一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 3, [])
  await gotoTab(page, 'Day 3')

  await page.getByRole('button', { name: '第 3 天的操作' }).click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  await page.getByRole('button', { name: '確定刪除' }).click()

  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await expect(tabs.getByRole('link', { name: 'Day 3', exact: true })).toHaveCount(0)
  await expect(tabs.getByRole('link', { name: 'Day 2', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()
})

test('刪掉中間的一天，原本的下一天遞補', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 3, [])
  await gotoTab(page, 'Day 3')
  await page.getByRole('button', { name: '＋ 新增地點' }).click()
  await page.getByLabel('新增地點名稱').fill('原本在第三天')
  await page.getByRole('button', { name: '新增', exact: true }).click()
  await expect(page.getByLabel('地點名稱：原本在第三天')).toBeVisible()

  await gotoTab(page, 'Day 2')
  await page.getByRole('button', { name: '第 2 天的操作' }).click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  await page.getByRole('button', { name: '確定刪除' }).click()

  // 還是停在第 2 個位置，內容是原本的第三天
  await expect(page.getByLabel('地點名稱：原本在第三天')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()
})

test('刪掉唯一的一天，顯示空狀態而不是白畫面', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, [])

  await page.getByRole('button', { name: '第 1 天的操作' }).click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  await page.getByRole('button', { name: '確定刪除' }).click()

  await expect(page.getByText('還沒有安排任何一天')).toBeVisible()
  await expect(page.getByRole('button', { name: '新增一天', exact: true })).toBeVisible()
})

test('壞掉的網址參數會回到第 1 天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, ['祇園'])
  const base = page.url().split('?')[0]

  for (const query of ['?day=99', '?day=abc', '?tab=nope', '?day=0']) {
    await page.goto(base + query)
    await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
    await expect(page.getByLabel('地點名稱：祇園')).toBeVisible()
  }
})

test('切換模式時也保留「分帳」頁籤；檢視模式沒有的頁籤則退回第 1 天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])

  // 還沒有任何花費：編輯模式有「未指定花費」頁籤（那是新增的入口），檢視模式沒有
  await gotoTab(page, '未指定花費')
  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
  await page.getByRole('button', { name: '編輯' }).click()

  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '晚餐', amount: '600' })
  await gotoTab(page, '分帳')
  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(page).toHaveURL(/tab=split/)
  await expect(page.getByText('Bob → Alice')).toBeVisible()
  await page.getByRole('button', { name: '編輯' }).click()
  await expect(page).toHaveURL(/tab=split/)
  await expect(page.getByRole('heading', { name: '分帳' })).toBeVisible()
  await expect(page.getByRole('button', { name: '＋ 新增成員' })).toBeVisible()
})

test('瀏覽器的上一頁會回到上一個頁籤', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 3, [])
  await gotoTab(page, 'Day 2')
  await gotoTab(page, 'Day 3')

  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await page.goBack()
  await expect(tabs.getByRole('link', { name: 'Day 2', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('刪除一天不會在歷史紀錄留下已經不存在的那一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 3, [])
  await gotoTab(page, 'Day 2')
  await gotoTab(page, 'Day 3')

  await page.getByRole('button', { name: '第 3 天的操作' }).click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  await page.getByRole('button', { name: '確定刪除' }).click()
  await expect(page).toHaveURL(/day=2/)

  // 上一頁應該回到刪除之前的上一個頁籤（Day 2），而不是回到已經被刪掉的 ?day=3
  await page.goBack()
  await expect(page).not.toHaveURL(/day=3/)
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()
})
