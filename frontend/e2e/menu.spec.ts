import { expect, test } from '@playwright/test'
import { createTrip, placeMenu, signUp } from './helpers'

test.beforeEach(async ({ page }) => {
  await signUp(page)
})

test('選單的鍵盤操作：開啟時焦點進第一項、方向鍵移動、Tab 離開就關閉', async ({ page }) => {
  await createTrip(page, 1, ['錦市場'])
  const trigger = page.getByRole('button', { name: '「錦市場」的操作' })

  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: '記一筆' })).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '新增備註' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp') // 從第一項往上會繞到最後一項
  await expect(page.getByRole('menuitem', { name: '刪除地點' })).toBeFocused()

  // Tab 離開之後選單不能還開著蓋住下面的東西
  await page.keyboard.press('Tab')
  await expect(page.getByRole('menu')).toHaveCount(0)
})

test('從選單開的確認對話框按取消後，焦點回到「⋯」按鈕', async ({ page }) => {
  await createTrip(page, 1, ['錦市場'])
  const trigger = page.getByRole('button', { name: '第 1 天的操作' })

  await trigger.click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  // 限定在對話框裡：新增地點的表單也有一顆「取消」
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()

  // 鍵盤使用者取消之後要留在原地，不是被丟回頁首
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
})

test('從選單刪除地點與刪除這天', async ({ page }) => {
  await createTrip(page, 1, ['錦市場', '先斗町'])

  // 沒有花費的地點直接刪，不問
  await placeMenu(page, '錦市場', '刪除地點')
  await expect(page.getByLabel('地點名稱：錦市場')).toHaveCount(0)
  await expect(page.getByLabel('地點名稱：先斗町')).toBeVisible()

  await page.getByRole('button', { name: '第 1 天的操作' }).click()
  await page.getByRole('menuitem', { name: '刪除這天' }).click()
  await page.getByRole('button', { name: '確定刪除' }).click()
  await expect(page.getByRole('heading', { name: 'Day 1' })).toHaveCount(0)
})

test('天的選單：新增備註與記一筆', async ({ page }) => {
  await createTrip(page, 1, ['錦市場'])
  const trigger = page.getByRole('button', { name: '第 1 天的操作' })

  await trigger.click()
  await page.getByRole('menuitem', { name: '新增備註' }).click()
  await expect(page.getByLabel('第 1 天的備註')).toBeFocused()
  await page.getByLabel('第 1 天的備註').fill('下雨備案：改去博物館')
  await page.getByRole('heading', { name: '京都四日' }).click()

  await trigger.click()
  await page.getByRole('menuitem', { name: '記一筆' }).click()
  // 還沒有成員：入口不隱藏，而是明說缺什麼
  await expect(page.getByText('先新增同行成員才能記帳')).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('第 1 天的備註')).toHaveValue('下雨備案：改去博物館')
})

test('刪除請求還沒回來時，再按一次不會送出第二個請求', async ({ page }) => {
  await createTrip(page, 1, ['錦市場'])

  let deletes = 0
  await page.route('**/api/places/*', async (route) => {
    if (route.request().method() !== 'DELETE') return route.continue()
    deletes += 1
    await new Promise((resolve) => setTimeout(resolve, 800))
    await route.continue()
  })

  await placeMenu(page, '錦市場', '刪除地點')
  await placeMenu(page, '錦市場', '刪除地點')

  await expect(page.getByLabel('地點名稱：錦市場')).toHaveCount(0)
  expect(deletes).toBe(1)
})

test.describe('地點名稱是多行輸入框', () => {
  test('輸入法選字時按 Enter 不會把欄位踢出焦點', async ({ page }) => {
    await createTrip(page, 1, ['錦市場'])
    const name = page.getByLabel('地點名稱：錦市場')
    await name.focus()

    // 注音／拼音組字中按 Enter 是「確認選字」，瀏覽器會送出 isComposing=true 的
    // keydown。把它當成送出的話，每選一次字欄位就失焦、存下半截名稱
    await name.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })
    await expect(name).toBeFocused()
  })

  test('Enter 是送出不是換行；重整後仍在', async ({ page }) => {
    await createTrip(page, 1, ['錦市場'])
    const name = page.getByLabel('地點名稱：錦市場')
    await name.fill('錦市場（早上去）')
    await name.press('Enter')

    await expect(name).not.toBeFocused()
    await page.reload()
    await expect(page.getByLabel('地點名稱：錦市場（早上去）')).toHaveValue('錦市場（早上去）')
  })

  test('貼上的換行會被攤平成一行', async ({ page }) => {
    await createTrip(page, 1, ['錦市場'])
    const name = page.getByLabel('地點名稱：錦市場')
    await name.fill('錦市場\n京都的廚房')
    await page.getByRole('heading', { name: '京都四日' }).click()

    await expect(name).toHaveValue('錦市場 京都的廚房')
  })

  test('長名稱會換行並自己長高，看得到全名', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    const long = '很長的名稱'.repeat(12)
    await createTrip(page, 1, [long])
    const name = page.getByLabel(`地點名稱：${long}`)

    const { height, scrollHeight } = await name.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      scrollHeight: el.scrollHeight,
    }))
    // 單行是 44px。長到不止一行，而且沒有任何一行被裁掉
    expect(height).toBeGreaterThan(60)
    expect(scrollHeight).toBeLessThanOrEqual(Math.ceil(height))
  })
})
