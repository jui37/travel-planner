import { expect, test } from '@playwright/test'
import { createTrip, gotoTab, namesInDay, placeMenu, pressDragKey, signUp } from './helpers'

/**
 * 這些測試守的是「拖拉會不會真的落庫」，**不是** applyMove 的正確性。
 *
 * 原因：下面用的 expect.poll 會重試到超時。樂觀更新即使算錯位置，
 * onSettled 重抓之後伺服器的正確順序會落地，poll 就成功了。
 * 實測把 applyMove 改成 off-by-one，這三條全部照樣通過。
 *
 * applyMove 的正確性由 src/trips/applyMove.test.ts 守（同一個 off-by-one 會讓它紅兩支）。
 * 兩層各守各的，不要假設 E2E 涵蓋得到樂觀更新。
 */

test.beforeEach(async ({ page }) => {
  await signUp(page)
})

test('鍵盤拖拉重排，重整後仍在', async ({ page }) => {
  await createTrip(page, 2, ['伏見稻荷大社', '錦市場', '先斗町'])
  expect(await namesInDay(page, 0)).toEqual(['伏見稻荷大社', '錦市場', '先斗町'])

  // Tab 到握把 → Space 拿起 → ↓ 移動兩格 → Space 放下。
  // 走鍵盤而不是滑鼠：確定性的按鍵序列，沒有座標也沒有時序
  await page.getByRole('button', { name: '拖曳排序：伏見稻荷大社' }).focus()
  await pressDragKey(page, 'Space')
  await pressDragKey(page, 'ArrowDown')
  await pressDragKey(page, 'ArrowDown')
  await pressDragKey(page, 'Space')

  await expect.poll(() => namesInDay(page, 0)).toEqual(['錦市場', '先斗町', '伏見稻荷大社'])

  // 真正的驗收：重整後順序仍在，代表落庫了而不只是畫面動了
  await page.reload()
  await expect.poll(() => namesInDay(page, 0)).toEqual(['錦市場', '先斗町', '伏見稻荷大社'])
})

// 一天一頁之後，跨天沒有地方可以拖——改用選單裡的「移到其他天」。
// 同一天內的拖拉排序（上面那條與下面那條）維持不變
test('用選單把地點移到其他天', async ({ page }) => {
  await createTrip(page, 2, ['伏見稻荷大社', '錦市場'])

  await placeMenu(page, '錦市場', '移到其他天')
  await page.getByRole('menuitem', { name: /^Day 2/ }).click()

  // 留在原本那一天：通常是在整理「這一天」，連續搬幾個地點時跳走會打斷
  const tabs = page.getByRole('navigation', { name: '行程分頁' })
  await expect(tabs.getByRole('link', { name: 'Day 1', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByLabel('地點名稱：錦市場')).toHaveCount(0)

  await expect.poll(() => namesInDay(page, 0)).toEqual(['伏見稻荷大社'])
  await expect.poll(() => namesInDay(page, 1)).toEqual(['錦市場'])

  await page.reload()
  await expect.poll(() => namesInDay(page, 1)).toEqual(['錦市場'])
})

test('移到其他天會排在那一天的最後', async ({ page }) => {
  await createTrip(page, 2, ['A', 'B'])
  await placeMenu(page, 'A', '移到其他天')
  await page.getByRole('menuitem', { name: /^Day 2/ }).click()
  await expect(page.getByLabel('地點名稱：A')).toHaveCount(0)
  await placeMenu(page, 'B', '移到其他天')
  await page.getByRole('menuitem', { name: /^Day 2/ }).click()

  await expect.poll(() => namesInDay(page, 1)).toEqual(['A', 'B'])
  await gotoTab(page, 'Day 1')
  await expect(page.getByText('這一天還沒有地點')).toBeVisible()
})

test('只有一天時沒有「移到其他天」', async ({ page }) => {
  await createTrip(page, 1, ['A'])
  await page.getByRole('button', { name: '「A」的操作' }).click()
  await expect(page.getByRole('menuitem', { name: '記一筆' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: '移到其他天' })).toHaveCount(0)
})

test('滑鼠拖拉煙霧測試', async ({ page }) => {
  await createTrip(page, 1, ['A', 'B'])

  await page.getByRole('button', { name: '拖曳排序：A' }).hover()
  await page.mouse.down()
  const box = await page.getByLabel('地點名稱：B').boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 })
  }
  await page.mouse.up()

  await expect.poll(() => namesInDay(page, 0)).toEqual(['B', 'A'])
})

test('在第 1 天以外的那一天也能拖拉重排', async ({ page }) => {
  await createTrip(page, 2, [])
  await gotoTab(page, 'Day 2')
  await page.getByRole('button', { name: '＋ 新增地點' }).click()
  for (const name of ['甲', '乙', '丙']) {
    await page.getByLabel('新增地點名稱').fill(name)
    await page.getByRole('button', { name: '新增', exact: true }).click()
    await expect(page.getByLabel(`地點名稱：${name}`)).toBeVisible()
  }

  await page.getByRole('button', { name: '拖曳排序：甲' }).focus()
  await pressDragKey(page, 'Space')
  await pressDragKey(page, 'ArrowDown')
  await pressDragKey(page, 'ArrowDown')
  await pressDragKey(page, 'Space')

  await expect.poll(() => namesInDay(page, 1)).toEqual(['乙', '丙', '甲'])
  await page.reload()
  await expect.poll(() => namesInDay(page, 1)).toEqual(['乙', '丙', '甲'])
  // 第 1 天沒有被動到
  await expect.poll(() => namesInDay(page, 0)).toEqual([])
})
