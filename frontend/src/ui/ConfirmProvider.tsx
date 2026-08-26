import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog'
import { ConfirmController, type ConfirmOptions } from './confirmController'
import { ConfirmContext } from './useConfirm'

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<ConfirmOptions | null>(null)
  const controllerRef = useRef<ConfirmController | null>(null)
  controllerRef.current ??= new ConfirmController(setPending)
  const controller = controllerRef.current

  // 卸載時一律 resolve false。少了這段，對話框開著時使用者被導向登入頁，
  // 呼叫端那個 await 就永遠停在那一行
  useEffect(() => () => controller.settle(false), [controller])

  return (
    <ConfirmContext.Provider value={(options) => controller.ask(options)}>
      {children}
      {pending && (
        <ConfirmDialog
          options={pending}
          onConfirm={() => controller.settle(true)}
          onCancel={() => controller.settle(false)}
        />
      )}
    </ConfirmContext.Provider>
  )
}
