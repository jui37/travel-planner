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
