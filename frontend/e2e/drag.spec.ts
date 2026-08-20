import { expect, test } from '@playwright/test'
import { createTrip, namesInDay, pressDragKey, signUp } from './helpers'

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

test('跨天搬移到空的一天', async ({ page }) => {
  await createTrip(page, 2, ['伏見稻荷大社', '錦市場'])

  await page.getByRole('button', { name: '拖曳排序：錦市場' }).hover()
  await page.mouse.down()
  const target = page.locator('section').nth(1).getByText('把地點拖來這裡')
  const box = await target.boundingBox()
  if (box) {
    // dnd-kit 要看到連續的移動事件才會判定為拖拉，一步到位常常無效
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 })
  }
  await page.mouse.up()

  await expect.poll(() => namesInDay(page, 0)).toEqual(['伏見稻荷大社'])
  await expect.poll(() => namesInDay(page, 1)).toEqual(['錦市場'])

  await page.reload()
  await expect.poll(() => namesInDay(page, 1)).toEqual(['錦市場'])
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
