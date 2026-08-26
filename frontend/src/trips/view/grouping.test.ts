import { describe, expect, it } from 'vitest'
import { dayTotal, groupExpenses, tripTotal } from './grouping'
import type { ViewDay, ViewExpense } from './viewModel'

function place(id: number, name: string) {
  return { id, name, note: null, gmapsUrl: null }
}

function day(id: number, ...places: ReturnType<typeof place>[]): ViewDay {
  return { id, note: null, places }
}

function expense(
  id: number,
  amountCents: number,
  attach: { dayId?: number; placeId?: number } = {},
): ViewExpense {
  return {
    id,
    title: `花費${id}`,
    amountCents,
    dayId: attach.dayId ?? null,
    placeId: attach.placeId ?? null,
    paidBy: 1,
  }
}

const DAYS: ViewDay[] = [
  day(10, place(100, '清水寺'), place(101, '祇園')),
  day(20, place(200, '伏見稻荷')),
]

describe('groupExpenses', () => {
  it('掛地點的歸到那個地點', () => {
    const groups = groupExpenses(DAYS, [expense(1, 400, { placeId: 100 })])
    expect(groups.byPlace.get(100)?.map((e) => e.id)).toEqual([1])
  })

  it('掛整天的歸到那一天', () => {
    const groups = groupExpenses(DAYS, [expense(1, 280, { dayId: 10 })])
    expect(groups.byDay.get(10)?.map((e) => e.id)).toEqual([1])
  })

  it('兩者皆空的是未指定', () => {
    const groups = groupExpenses(DAYS, [expense(1, 8520)])
    expect(groups.unassigned.map((e) => e.id)).toEqual([1])
  })

  it('歸屬的地點已經不存在時掉進未指定，而不是消失', () => {
    const groups = groupExpenses(DAYS, [expense(1, 400, { placeId: 999 })])
    expect(groups.unassigned.map((e) => e.id)).toEqual([1])
  })

  it('歸屬的天已經不存在時掉進未指定，而不是消失', () => {
    const groups = groupExpenses(DAYS, [expense(1, 280, { dayId: 999 })])
    expect(groups.unassigned.map((e) => e.id)).toEqual([1])
  })

  it('不變條件：畫面上看得到的金額加起來 ＝ 總額', () => {
    const expenses = [
      expense(1, 400, { placeId: 100 }),
      expense(2, 3200, { placeId: 101 }),
      expense(3, 280, { dayId: 10 }),
      expense(4, 8520),
      expense(5, 999, { placeId: 12345 }), // 找不到的歸屬
    ]
    const groups = groupExpenses(DAYS, expenses)

    // 為什麼要用「畫面上看得到的」而不是「所有桶子的總和」：
    // TripView 只 render 每一天的小計與「未指定」這兩種區塊。一筆掛在不存在
    // 的 id 上的花費，若被留在一個以那個 id 為鍵的桶子裡，它在任何地方都不會
    // 出現，卻仍然算進 tripTotal——使用者會對不出帳而且完全找不到原因。
    //
    // 這條原本寫成「所有桶子加起來 ＝ 總額」，實測發現把存在性檢查拿掉之後
    // 它照樣是綠的：假桶子也被算進去了。量錯了維度的不變條件等於沒有。
    const onScreen =
      DAYS.reduce((acc, day) => acc + dayTotal(day, groups), 0) +
      groups.unassigned.reduce((acc, e) => acc + e.amountCents, 0)

    expect(onScreen).toBe(tripTotal(expenses))
  })
})

describe('dayTotal', () => {
  it('小計＝直接掛這天的 ＋ 這天所有地點掛的', () => {
    const expenses = [
      expense(1, 400, { placeId: 100 }),
      expense(2, 3200, { placeId: 101 }),
      expense(3, 280, { dayId: 10 }),
      expense(4, 8520), // 未指定，不該算進任何一天
    ]
    const groups = groupExpenses(DAYS, expenses)
    expect(dayTotal(DAYS[0], groups)).toBe(3880)
    expect(dayTotal(DAYS[1], groups)).toBe(0)
  })

  it('地點被拖到別天之後，小計跟著換天', () => {
    // 同一批花費，只有 days 的結構不同——祇園（101）從 Day 10 搬到 Day 20
    const moved: ViewDay[] = [
      day(10, place(100, '清水寺')),
      day(20, place(200, '伏見稻荷'), place(101, '祇園')),
    ]
    const expenses = [expense(1, 400, { placeId: 100 }), expense(2, 3200, { placeId: 101 })]

    const before = groupExpenses(DAYS, expenses)
    expect(dayTotal(DAYS[0], before)).toBe(3600)
    expect(dayTotal(DAYS[1], before)).toBe(0)

    const after = groupExpenses(moved, expenses)
    expect(dayTotal(moved[0], after)).toBe(400)
    expect(dayTotal(moved[1], after)).toBe(3200)
  })
})
