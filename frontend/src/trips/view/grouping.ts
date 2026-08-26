import type { ViewDay, ViewExpense } from './viewModel'

export type ExpenseGroups = {
  /** 掛在某個地點上的花費 */
  byPlace: Map<number, ViewExpense[]>
  /** 掛在某一天、沒有指定地點的花費 */
  byDay: Map<number, ViewExpense[]>
  /** 沒有歸屬，或歸屬對象已經不在這份行程裡的花費 */
  unassigned: ViewExpense[]
}

/**
 * 把花費歸到它所屬的地點或那一天。純函式，不碰 DOM 也不碰網路。
 *
 * **不變條件：每一筆花費都必須出現在恰好一個桶子裡。** 歸屬對象找不到時
 * （地點剛被刪、資料短暫過期）要掉進 unassigned，不能就這樣消失——花費在
 * 畫面上不見了卻仍算進總額，使用者會對不出帳而且完全找不到原因。
 */
export function groupExpenses(days: ViewDay[], expenses: ViewExpense[]): ExpenseGroups {
  const placeIds = new Set(days.flatMap((day) => day.places.map((place) => place.id)))
  const dayIds = new Set(days.map((day) => day.id))

  const groups: ExpenseGroups = { byPlace: new Map(), byDay: new Map(), unassigned: [] }
  for (const expense of expenses) {
    if (expense.placeId !== null && placeIds.has(expense.placeId)) {
      push(groups.byPlace, expense.placeId, expense)
    } else if (expense.dayId !== null && dayIds.has(expense.dayId)) {
      push(groups.byDay, expense.dayId, expense)
    } else {
      groups.unassigned.push(expense)
    }
  }
  return groups
}

function push(map: Map<number, ViewExpense[]>, key: number, expense: ViewExpense): void {
  const existing = map.get(key)
  if (existing) existing.push(expense)
  else map.set(key, [expense])
}

/**
 * 這一天的小計＝直接掛這天的 ＋ 這天所有地點掛的。
 *
 * 注意它是從 day.places 推導的，花費本身沒有記「哪一天」——所以地點被拖到
 * 別天之後，小計自動跟著走，沒有任何欄位需要同步。
 */
export function dayTotal(day: ViewDay, groups: ExpenseGroups): number {
  const own = sum(groups.byDay.get(day.id) ?? [])
  const fromPlaces = day.places.reduce(
    (acc, place) => acc + sum(groups.byPlace.get(place.id) ?? []),
    0,
  )
  return own + fromPlaces
}

/** 整趟總額。 */
export function tripTotal(expenses: ViewExpense[]): number {
  return sum(expenses)
}

function sum(expenses: ViewExpense[]): number {
  return expenses.reduce((acc, expense) => acc + expense.amountCents, 0)
}
