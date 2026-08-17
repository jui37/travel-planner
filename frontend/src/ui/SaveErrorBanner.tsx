import { useMutationState } from '@tanstack/react-query'
import { ApiError } from '../api/client'
import { queryClient } from '../lib/queryClient'
import { Button } from './Button'

/**
 * 任何 mutation 失敗都要讓使用者知道。
 *
 * 為什麼需要這個：頁面上大量欄位是「移開焦點就儲存」，失敗時如果沒有任何提示，
 * 輸入框仍顯示新值、使用者合理認為存好了，重整才發現沒存——無聲的資料遺失。
 *
 * 用 useMutationState 而不是自己造一套全域狀態：它直接讀 MutationCache，
 * 新增的 mutation 自動被涵蓋，不會有人忘記接上。
 */
export function SaveErrorBanner() {
  const errors = useMutationState({
    filters: { status: 'error' },
    select: (mutation) => mutation.state.error,
  })

  // 401 由 queryClient 收斂成登出並導向登入頁，不需要再嚇使用者一次
  const visible = errors.filter((e) => !(e instanceof ApiError && e.status === 401))
  if (visible.length === 0) return null

  return (
    <div
      role="alert"
      className="mb-8 flex items-baseline justify-between gap-4 border border-accent px-4 py-3"
    >
      <p className="text-sm text-accent">
        有 {visible.length} 項變更沒有存成功，畫面上的內容可能與伺服器不一致。請重新整理確認。
      </p>
      <Button
        variant="ghost"
        className="shrink-0 px-0 text-sm"
        onClick={() => queryClient.getMutationCache().clear()}
      >
        知道了
      </Button>
    </div>
  )
}
