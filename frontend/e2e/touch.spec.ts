import { expect, test } from '@playwright/test'
import { createTrip, namesInDay, signUp, touchDrag } from './helpers'

/**
 * 觸控裝置上的拖拉排序。
 *
 * 這支測試存在的理由：M7 的拖拉測試全部走滑鼠或鍵盤，觸控是完全沒被涵蓋的
 * 一條程式路徑——而它當時是壞的，壞了一整個里程碑沒有人發現。
 *
 * 教訓的形狀跟 M9 那個「測試資料在排序維度上是常數」一模一樣：
 * 這裡的常數維度是「輸入裝置」。
 */
test('觸控拖拉：把第一個地點拖到最後', async ({ page }) => {
  await signUp(page)
  await createTrip(page, 1, ['清水寺', '祇園', '伏見稻荷'])
  expect(await namesInDay(page, 0)).toEqual(['清水寺', '祇園', '伏見稻荷'])

  await touchDrag(
    page,
    page.getByRole('button', { name: '拖曳排序：清水寺' }),
    page.getByLabel('地點名稱：伏見稻荷'),
  )

  // 用 expect.poll 而不是先 sleep 再斷言：等的是「順序變成這樣」這個條件，
  // 達成就立刻往下走
  await expect.poll(() => namesInDay(page, 0)).toEqual(['祇園', '伏見稻荷', '清水寺'])
})
