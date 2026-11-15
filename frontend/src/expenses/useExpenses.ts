import { useMutation, useQuery } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from '../api/client'
import { queryClient } from '../lib/queryClient'

export type Member = Schemas['MemberOut']
export type Expense = Schemas['ExpenseOut']
export type Settlement = Schemas['SettlementOut']

/**
 * 成員、支出、結算三者互相牽動：改一個成員的名字會改變結算顯示的姓名，
 * 記一筆支出會同時改變支出列表與結算。所以任何異動都讓三個 query 一起失效。
 *
 * 這比逐一判斷「這個動作會影響哪些」可靠——判斷錯的成本是畫面靜靜顯示過期資料。
 */
function invalidateAll(tripId: number) {
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['members', tripId] })
    void queryClient.invalidateQueries({ queryKey: ['expenses', tripId] })
    void queryClient.invalidateQueries({ queryKey: ['settlement', tripId] })
    // 行程列表會顯示這趟的總額，記帳與刪帳都會改變它。
    // 少了這行，回到列表看到的是舊數字，而且不會有任何錯誤提示
    void queryClient.invalidateQueries({ queryKey: ['trips'] })
  }
}

export function useMembers(tripId: number) {
  return useQuery<Member[]>({
    queryKey: ['members', tripId],
    enabled: Number.isInteger(tripId) && tripId > 0,
    queryFn: () =>
      unwrap(api.GET('/api/trips/{trip_id}/members', { params: { path: { trip_id: tripId } } })),
  })
}

export function useCreateMember(tripId: number) {
  return useMutation({
    mutationFn: (name: string) =>
      unwrap<Member>(
        api.POST('/api/trips/{trip_id}/members', {
          params: { path: { trip_id: tripId } },
          body: { name },
        }),
      ),
    onSuccess: invalidateAll(tripId),
  })
}

export function useDeleteMember(tripId: number) {
  return useMutation({
    mutationFn: (memberId: number) =>
      unwrap<void>(
        api.DELETE('/api/members/{member_id}', { params: { path: { member_id: memberId } } }),
      ),
    onSuccess: invalidateAll(tripId),
  })
}

export function useExpenseList(tripId: number) {
  return useQuery<Expense[]>({
    queryKey: ['expenses', tripId],
    enabled: Number.isInteger(tripId) && tripId > 0,
    queryFn: () =>
      unwrap(api.GET('/api/trips/{trip_id}/expenses', { params: { path: { trip_id: tripId } } })),
  })
}

export function useCreateExpense(tripId: number) {
  return useMutation({
    mutationFn: (body: {
      title: string
      amount_cents: number
      day_id: number | null
      place_id: number | null
      paid_by: number
      participant_ids: number[]
    }) =>
      unwrap<Expense>(
        api.POST('/api/trips/{trip_id}/expenses', {
          params: { path: { trip_id: tripId } },
          body,
        }),
      ),
    onSuccess: invalidateAll(tripId),
  })
}

export function useDeleteExpense(tripId: number) {
  return useMutation({
    mutationFn: (expenseId: number) =>
      unwrap<void>(
        api.DELETE('/api/expenses/{expense_id}', { params: { path: { expense_id: expenseId } } }),
      ),
    onSuccess: invalidateAll(tripId),
  })
}

/**
 * 修改一筆花費屬於哪一天（null＝未指定）。樂觀更新。
 *
 * 形狀與 usePlaces.ts 的 useMovePlace 相同，五個步驟的理由寫在那裡。
 * 值得樂觀更新的原因：選了日期之後，這筆花費要從目前的頁籤「消失」、出現在
 * 另一個頁籤。等伺服器回應才動的話，使用者會看到選單已經換了字、
 * 東西卻還停在原地半秒，像是沒選到。
 */
export function useSetExpenseDay(tripId: number) {
  const key = ['expenses', tripId]
  return useMutation({
    mutationFn: ({ expenseId, dayId }: { expenseId: number; dayId: number | null }) =>
      unwrap<Expense>(
        api.PATCH('/api/expenses/{expense_id}', {
          params: { path: { expense_id: expenseId } },
          body: { day_id: dayId },
        }),
      ),

    onMutate: async ({ expenseId, dayId }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Expense[]>(key)
      queryClient.setQueryData<Expense[]>(key, (old) =>
        old?.map((expense) => (expense.id === expenseId ? { ...expense, day_id: dayId } : expense)),
      )
      return { previous }
    },

    // 失敗就把整份清單換回快照——花費回到原本的位置。
    // 錯誤訊息由 SaveErrorBanner 顯示（它讀所有失敗的 mutation）
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
    },

    // 不論成敗都重抓，讓伺服器有最後發言權
    onSettled: invalidateAll(tripId),
  })
}

export function useSettlement(tripId: number) {
  return useQuery<Settlement>({
    queryKey: ['settlement', tripId],
    enabled: Number.isInteger(tripId) && tripId > 0,
    queryFn: () =>
      unwrap(api.GET('/api/trips/{trip_id}/settlement', { params: { path: { trip_id: tripId } } })),
  })
}
