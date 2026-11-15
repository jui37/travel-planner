import { expect, test } from '@playwright/test'
import { createTrip, signUp } from './helpers'

test('備註是選填的：沒內容時只有一個連結', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])

  // 預設不該有備註輸入框——大多數地點不會有備註，常駐的空欄位只是佔位
  await expect(page.getByLabel('「祇園」的備註')).toHaveCount(0)
  await expect(page.getByLabel('第 1 天的備註')).toHaveCount(0)

  await page.getByRole('button', { name: '為「祇園」新增備註' }).click()
  await page.getByLabel('「祇園」的備註').fill('要早點去')
  await page.getByRole('heading', { name: '京都四日' }).click() // 移開焦點觸發儲存

  // 重整之後有內容，所以直接顯示，不再需要那個連結
  await page.reload()
  await expect(page.getByLabel('「祇園」的備註')).toHaveValue('要早點去')
  await expect(page.getByRole('button', { name: '為「祇園」新增備註' })).toHaveCount(0)
})

test('記帳頁的兩個表單預設都是收合的', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])
  await page.getByRole('link', { name: '記帳分帳 →' }).click()
  await expect(page.getByRole('heading', { name: '記帳分帳' })).toBeVisible()

  // 收合時輸入框根本不存在，不是被藏起來
  await expect(page.getByLabel('新增成員名稱')).toHaveCount(0)
  await page.getByRole('button', { name: '＋ 新增成員' }).click()
  await expect(page.getByLabel('新增成員名稱')).toBeVisible()

  // 花費區塊要先有成員才會出現——沒有成員時 ExpensePage 顯示的是空狀態，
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

test('刪除鍵平常是灰的，滑上去才變紅', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['祇園'])

  const del = page.getByRole('button', { name: '刪除 祇園' })
  const colorOf = () => del.evaluate((el) => getComputedStyle(el).color)

  // ink-soft #78716c。平常安靜——一個畫面有六七個刪除鍵，
  // 全部常駐紅的話眼睛第一個看到的會是所有的破壞性操作
  expect(await colorOf()).toBe('rgb(120, 113, 108)')

  await del.hover()
  // danger #a3241c。警示出現在「即將按下去」的那一刻。
  //
  // 用 expect.poll 而不是立刻讀：Button 有 transition，顏色是漸變的，
  // hover 之後馬上讀到的會是動畫中間值（實測是 rgb(120,112,107)，
  // 跟起點只差 1）。等的是「顏色變成這個值」這個條件，達成就立刻往下走
  await expect.poll(() => colorOf()).toBe('rgb(163, 36, 28)')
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
  // 注意這條守的範圍很窄：編輯模式的名稱是 <input>，寬度本來就與內容無關，
  // 所以它其實只確認「卡片右側的操作留在畫面內」。名稱本身會不會撐破版面，
  // 要看下面檢視模式那一條
  await page.setViewportSize({ width: 375, height: 700 })
  await signUp(page)
  const long = '很長的名稱'.repeat(20)
  await createTrip(page, 1, [long])

  const del = page.getByRole('button', { name: `刪除 ${long}` })
  const box = await del.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('檢視模式：一長串沒有空白的名稱與備註不會撐破頁面', async ({ page }) => {
  // 中文每個字都是斷行點，測不出這個問題；沒有空白的英文、網址、代碼才會。
  // 編輯模式的名稱是 <input>，寬度與內容無關，所以要到檢視模式才看得出來——
  // 而檢視模式正是公開分享頁用的那個元件
  await page.setViewportSize({ width: 375, height: 700 })
  await signUp(page)
  const long = 'Supercalifragilisticexpialidocious'.repeat(3)
  await createTrip(page, 1, [long])

  await page.getByRole('button', { name: `為「${long}」新增備註` }).click()
  await page.getByLabel(`「${long}」的備註`).fill('https://example.com/' + 'a'.repeat(100))
  await page.getByRole('heading', { name: '京都四日' }).click() // 移開焦點觸發儲存

  await page.getByRole('button', { name: '檢視模式' }).click()
  await expect(page.getByText(long)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
