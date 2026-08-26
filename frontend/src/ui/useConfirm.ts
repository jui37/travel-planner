import { createContext, useContext } from 'react'
import type { ConfirmOptions } from './confirmController'

/** Provider 在 ConfirmProvider.tsx。分兩個檔案是因為同一個檔案同時匯出
 *  元件與 hook 會讓 React Fast Refresh 失效（oxlint 會警告）。 */
export const ConfirmContext = createContext<
  ((options: ConfirmOptions) => Promise<boolean>) | null
>(null)

export function useConfirm() {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm 必須在 ConfirmProvider 之內使用')
  return confirm
}
