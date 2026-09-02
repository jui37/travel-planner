import { useEffect, useRef } from 'react'
import { Button } from './Button'
import type { ConfirmOptions } from './confirmController'

export function ConfirmDialog({
  options,
  onConfirm,
  onCancel,
}: {
  options: ConfirmOptions
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    // showModal() 而不是 show()：只有 modal 模式才會給焦點囚禁、背景 inert
    // 與 ::backdrop。這三件事自己實作都很容易做錯，原生免費給
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      // 使用者按 Esc 時瀏覽器發 cancel。preventDefault 之後由我們自己收尾，
      // 讓「關閉」永遠走同一條路徑
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      className="m-auto w-[calc(100vw-2rem)] max-w-[26rem] border border-rule bg-surface p-6 text-ink backdrop:bg-ink/30"
    >
      <h2 className="mb-2 font-display text-xl tracking-tight">{options.title}</h2>
      {options.body && (
        <p className="mb-5 text-sm whitespace-pre-line text-ink-soft">{options.body}</p>
      )}
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        {/* 目前四個呼叫端全是破壞性或不可逆的動作，所以不需要再加一個
            「這次要不要紅」的參數——多一個參數就多一個會傳錯的地方 */}
        <Button variant="dangerSolid" onClick={onConfirm}>
          {options.confirmLabel ?? '確定'}
        </Button>
      </div>
    </dialog>
  )
}
