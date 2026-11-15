import { expect, test } from '@playwright/test'
import { addExpenseViaExpensePage, createTrip, gotoTab, recordOnPlace, signUp } from './helpers'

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
