import type { Expense, Member, Settlement } from '../../expenses/useExpenses'
import type { SharedTrip } from '../../share/useSharedTrip'
import type { TripDetail } from '../useTrip'

/**
 * 檢視模式的資料合約。
 *
 * **為什麼不讓 TripView 直接吃 API 型別**：元件的 props 型別是它的合約。
 * 直接吃 API 型別的話，後端 schema 一動元件就被迫跟著動；而且登入端與
 * 分享端的型別永遠不會自己收斂，最後會長成兩個很像、但慢慢漂移的元件
 * ——「分享頁跟檢視模式不一樣」這種 bug 就是這樣來的。
 *
 * **為什麼刻意改成 camelCase**：TypeScript 是結構型別。若這裡沿用 snake_case，
 * 一個原始的 SharedTrip 物件會「剛好」符合 TripViewData 的形狀，於是有人
 * 可以繞過 mapper 直接把 API 回應塞進 TripView，而型別檢查不會抗議。
 * 改成 camelCase 之後，那條捷徑在型別上就不存在——mapper 是唯一的入口。
 */

export type ViewPlace = {
  id: number
  name: string
  note: string | null
  gmapsUrl: string | null
}

export type ViewDay = {
  id: number
  note: string | null
  places: ViewPlace[]
}

export type ViewExpense = {
  id: number
  title: string
  amountCents: number
  dayId: number | null
  placeId: number | null
  paidBy: number
}

export type ViewMember = {
  id: number
  name: string
}

export type ViewTransfer = {
  fromMemberId: number
  toMemberId: number
  amountCents: number
}

export type ViewBalance = {
  memberId: number
  name: string
  paidCents: number
  owedCents: number
  netCents: number
}

export type TripViewData = {
  title: string
  startDate: string | null
  days: ViewDay[]
  members: ViewMember[]
  expenses: ViewExpense[]
  balances: ViewBalance[]
  transfers: ViewTransfer[]
}

/** 兩邊的欄位名稱一致，用結構型別接住就好，不必依賴哪一個具名 schema。 */
type ApiPlace = {
  id: number
  name: string
  note?: string | null
  gmaps_url?: string | null
}

type ApiDay = {
  id: number
  note?: string | null
  places: ApiPlace[]
}

type ApiExpense = {
  id: number
  title: string
  amount_cents: number
  day_id?: number | null
  place_id?: number | null
  paid_by: number
}

type ApiTransfer = {
  from_member_id: number
  to_member_id: number
  amount_cents: number
}

type ApiBalance = {
  member_id: number
  name: string
  paid_cents: number
  owed_cents: number
  net_cents: number
}

function toViewDay(day: ApiDay): ViewDay {
  return {
    id: day.id,
    note: day.note ?? null,
    places: day.places.map((place) => ({
      id: place.id,
      name: place.name,
      note: place.note ?? null,
      gmapsUrl: place.gmaps_url ?? null,
    })),
  }
}

function toViewExpense(expense: ApiExpense): ViewExpense {
  return {
    id: expense.id,
    title: expense.title,
    amountCents: expense.amount_cents,
    dayId: expense.day_id ?? null,
    placeId: expense.place_id ?? null,
    paidBy: expense.paid_by,
  }
}

function toViewTransfer(transfer: ApiTransfer): ViewTransfer {
  return {
    fromMemberId: transfer.from_member_id,
    toMemberId: transfer.to_member_id,
    amountCents: transfer.amount_cents,
  }
}

function toViewBalance(balance: ApiBalance): ViewBalance {
  return {
    memberId: balance.member_id,
    name: balance.name,
    paidCents: balance.paid_cents,
    owedCents: balance.owed_cents,
    netCents: balance.net_cents,
  }
}

/** 編輯模式也要用這兩個轉換，才能跟檢視模式共用 grouping.ts 的純函式。
 *  歸屬與小計的規則因此只存在一份，兩個模式的數字不可能對不上。 */
export function toViewDays(days: ApiDay[]): ViewDay[] {
  return days.map(toViewDay)
}

export function toViewExpenses(expenses: ApiExpense[]): ViewExpense[] {
  return expenses.map(toViewExpense)
}

/** 登入端：四個 query 的結果組成檢視模型。 */
export function fromOwnerData(
  trip: TripDetail,
  members: Member[],
  expenses: Expense[],
  settlement: Settlement,
): TripViewData {
  return {
    title: trip.title,
    startDate: trip.start_date ?? null,
    days: trip.days.map(toViewDay),
    members: members.map((member) => ({ id: member.id, name: member.name })),
    expenses: expenses.map(toViewExpense),
    balances: settlement.balances.map(toViewBalance),
    transfers: settlement.transfers.map(toViewTransfer),
  }
}

/** 分享端：單一個公開回應組成檢視模型。 */
export function fromSharedData(trip: SharedTrip): TripViewData {
  return {
    title: trip.title,
    startDate: trip.start_date ?? null,
    days: trip.days.map(toViewDay),
    members: trip.members.map((member) => ({ id: member.id, name: member.name })),
    expenses: trip.expenses.map(toViewExpense),
    balances: trip.settlement.balances.map(toViewBalance),
    transfers: trip.settlement.transfers.map(toViewTransfer),
  }
}
