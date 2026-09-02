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
