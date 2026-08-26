export type ConfirmOptions = {
  title: string
  /** 說明文字。用 \n 換行，元件端會保留換行 */
  body?: string
  /** 確認按鈕的文字，預設「確定」 */
  confirmLabel?: string
}

/**
 * 「開啟對話框 → 等使用者回答」的純邏輯。**刻意不含任何 React。**
 *
 * 為什麼拆出來：這裡唯一難的地方是「每一條路徑都要讓 promise 有出口」，
 * 而那是純邏輯。留在元件裡的話，要測它就得裝 jsdom 與 testing-library；
 * 拆出來之後用普通的 vitest 就測得到，React 那層只剩接線。
 *
 * 把命令式的 window.confirm 換成 promise 的代價就是這個：原本
 * 「一定會回傳」的保證，變成你自己要維護的東西。
 */
export class ConfirmController {
  private resolve: ((answer: boolean) => void) | null = null
  // 分開宣告而不是用建構子參數屬性：tsconfig 開了 erasableSyntaxOnly，
  // 那個語法會產生執行期程式碼，不被允許（api/client.ts 的 ApiError 同理）
  private readonly notify: (options: ConfirmOptions | null) => void

  constructor(notify: (options: ConfirmOptions | null) => void) {
    this.notify = notify
  }

  ask(options: ConfirmOptions): Promise<boolean> {
    // 前一個還開著就先讓它有出口，否則那個 await 永遠不會回來
    this.settle(false)
    return new Promise<boolean>((resolve) => {
      this.resolve = resolve
      this.notify(options)
    })
  }

  settle(answer: boolean): void {
    const resolve = this.resolve
    if (!resolve) return // 沒有東西在等，不要亂通知外界重繪
    this.resolve = null
    this.notify(null)
    resolve(answer)
  }
}
