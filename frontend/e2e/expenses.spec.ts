import { expect, test } from '@playwright/test'
import {
  addExpenseViaExpensePage,
  createTrip,
  gotoTab,
  placeMenu,
  recordOnPlace,
  signUp,
} from './helpers'

/**
 * 這條測試守的是「記帳流程接得起來」與「誠實命名有出現在畫面上」，
 * **不是** 結算演算法的正確性。
 *
 * 實測過：把 split_evenly 的餘數規則改壞，這條測試照樣通過——
 * 因為這裡用的金額（600 ÷ 2）剛好整除，碰不到餘數。
 * 演算法細節由 backend/tests/test_settlement.py 的單元測試守。
 *
 * 分層要對得上，不要假設 E2E 涵蓋得到演算法。
 */
test('記一筆支出後，結算金額正確', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['伏見稻荷大社'])

  await gotoTab(page, '分帳')

  // 兩個表單預設收合，成功後不收合，所以各開一次就好
  await page.getByRole('button', { name: '＋ 新增成員' }).click()
  for (const name of ['Alice', 'Bob']) {
    await page.getByLabel('新增成員名稱').fill(name)
    await page.getByRole('button', { name: '新增', exact: true }).click()
    await expect(page.getByRole('button', { name: `刪除 ${name}` })).toBeVisible()
  }

  await page.getByRole('button', { name: '＋ 新增花費' }).click()
  await page.getByLabel('花費項目').fill('晚餐')
  await page.getByLabel('金額').fill('600')
  await page.getByLabel('誰付的').selectOption({ label: 'Alice' })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '記一筆', exact: true }).click()

  // Alice 付 600、兩人均分 → Alice 應收 300、Bob 應付 300
  await expect(page.getByText('應收 300')).toBeVisible()
  await expect(page.getByText('應付 300')).toBeVisible()
  await expect(page.getByText('Bob → Alice')).toBeVisible()
  // 三欄的欄位標題有出現。不要用 listitem 過濾 'Alice' 去找 600——
  // 這一頁的成員列與結算列都含有 Alice，first() 抓到的是成員列
  await expect(page.getByText('分攤', { exact: true })).toBeVisible()

  // 誠實命名必須出現在畫面上，不只是程式碼註解
  await expect(page.getByText('不保證是轉帳次數最少的組合')).toBeVisible()
})

test('花費預設收合；從選單記一筆後該卡片自動展開', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['錦市場'])
  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '機票', amount: '8520' })

  await recordOnPlace(page, '錦市場', { title: '玉子燒', amount: '300', payer: 'Alice' })

  // 剛記完：自動展開，讓人看到剛才那一筆
  const fold = page.getByRole('button', { name: /1 筆花費/ })
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('玉子燒')).toBeVisible()

  // 重新整理後回到預設：收合，但筆數與金額仍看得到
  await page.reload()
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(fold).toContainText('300')
  await expect(page.getByText('玉子燒')).toHaveCount(0)

  await fold.click()
  await expect(page.getByText('玉子燒')).toBeVisible()
})

test('舊的記帳分帳網址會導到分帳頁籤', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, [])
  const tripId = new URL(page.url()).pathname.split('/').pop()

  await page.goto(`/trips/${tripId}/expenses`)
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}\\?tab=split$`))
  await expect(page.getByRole('button', { name: '＋ 新增成員' })).toBeVisible()
})

test('在未指定花費頁籤記一筆', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, [])
  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '旅平險', amount: '800' })

  await gotoTab(page, '未指定花費')
  await expect(page.getByText('旅平險')).toBeVisible()

  await page.getByRole('button', { name: '＋ 記一筆' }).click()
  await page.getByLabel('花費項目').fill('機票')
  await page.getByLabel('金額').fill('12000')
  await page.getByLabel('誰付的').selectOption({ label: 'Alice' })
  await page.getByRole('checkbox').first().check()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('button', { name: '記一筆', exact: true }).click()

  await expect(page.getByText('機票')).toBeVisible()
  await expect(page.getByText('合計 12,800')).toBeVisible()

  // 就地刪除
  await page.getByRole('button', { name: '刪除花費 旅平險' }).click()
  await expect(page.getByText('合計 12,000')).toBeVisible()
})

test('未指定的花費選了日期後搬到那一天，當日花費跟著變；也能改回未指定', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, [])
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '地鐵一日券',
    amount: '600',
  })

  await gotoTab(page, '未指定花費')
  await page.getByLabel('「地鐵一日券」屬於哪一天').selectOption({ label: 'Day 2' })
  // 選了就立刻從這個頁籤消失
  await expect(page.getByText('地鐵一日券')).toHaveCount(0)

  await gotoTab(page, 'Day 2')
  await expect(page.getByText('當日花費 600')).toBeVisible()
  await page.getByRole('button', { name: /當日其他花費 · 1 筆/ }).click()
  await expect(page.getByText('地鐵一日券')).toBeVisible()

  // 落庫了，不只是畫面動了
  await page.reload()
  await expect(page.getByText('當日花費 600')).toBeVisible()

  // 在那一天把它改回未指定
  await page.getByRole('button', { name: /當日其他花費 · 1 筆/ }).click()
  await page.getByLabel('「地鐵一日券」屬於哪一天').selectOption({ label: '未指定' })
  await expect(page.getByText('當日花費')).toHaveCount(0)
  await expect(page.getByText('地鐵一日券')).toHaveCount(0)

  await gotoTab(page, '未指定花費')
  await expect(page.getByText('地鐵一日券')).toBeVisible()
})

test('當日其他花費可以直接改到另一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, [])
  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '置物櫃', amount: '160' })
  await gotoTab(page, '未指定花費')
  await page.getByLabel('「置物櫃」屬於哪一天').selectOption({ label: 'Day 1' })
  await expect(page.getByText('置物櫃')).toHaveCount(0)

  await gotoTab(page, 'Day 1')
  await page.getByRole('button', { name: /當日其他花費 · 1 筆/ }).click()
  // 下拉選單顯示的是它現在屬於的那一天
  await expect(page.getByLabel('「置物櫃」屬於哪一天').locator('option:checked')).toHaveText(
    'Day 1',
  )
  await page.getByLabel('「置物櫃」屬於哪一天').selectOption({ label: 'Day 2' })
  await expect(page.getByText('當日花費')).toHaveCount(0)

  await gotoTab(page, 'Day 2')
  await expect(page.getByText('當日花費 160')).toBeVisible()
})

test('改日期失敗時花費回到原位並顯示錯誤', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 2, [])
  await addExpenseViaExpensePage(page, {
    members: ['Alice', 'Bob'],
    title: '地鐵一日券',
    amount: '600',
  })
  await gotoTab(page, '未指定花費')

  // 模擬伺服器連不上：改日期那一支失敗，**之後重抓花費清單也失敗**。
  // 第二條不能省——只擋 PATCH 的話，失敗後的重抓會把清單救回來，就算把
  // 「失敗時還原」那段程式整個刪掉這條測試也會過，等於沒測到還原
  await page.route('**/api/expenses/*', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.continue(),
  )
  await page.route('**/api/trips/*/expenses', (route) =>
    route.request().method() === 'GET' ? route.abort() : route.continue(),
  )
  await page.getByLabel('「地鐵一日券」屬於哪一天').selectOption({ label: 'Day 2' })

  // 樂觀更新先讓它消失，失敗後要回來——不能兩邊都不見
  await expect(page.getByText('地鐵一日券')).toBeVisible()
  await expect(page.getByLabel('「地鐵一日券」屬於哪一天')).toHaveValue('')
  await expect(page.getByRole('alert')).toBeVisible()

  await gotoTab(page, 'Day 2')
  await expect(page.getByText('當日花費')).toHaveCount(0)
})

test('刪掉地點後，掉進未指定的花費馬上可以改到某一天', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['錦市場'])
  await addExpenseViaExpensePage(page, { members: ['Alice', 'Bob'], title: '機票', amount: '8520' })
  await recordOnPlace(page, '錦市場', { title: '玉子燒', amount: '300', payer: 'Alice' })

  await placeMenu(page, '錦市場', '刪除地點')
  await page.getByRole('button', { name: '確定刪除' }).click()
  await expect(page.getByLabel('地點名稱：錦市場')).toHaveCount(0)

  // 不重新整理：玉子燒應該已經在未指定花費裡，而且跟其他筆一樣有日期選單。
  // 這正是最需要重新指定日期的時候
  await gotoTab(page, '未指定花費')
  await page.getByLabel('「玉子燒」屬於哪一天').selectOption({ label: 'Day 1' })
  await expect(page.getByText('玉子燒')).toHaveCount(0)

  await gotoTab(page, 'Day 1')
  await expect(page.getByText('當日花費 300')).toBeVisible()
})
