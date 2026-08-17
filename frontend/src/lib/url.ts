/**
 * 這個網址可以安全地放進 <a href> 嗎？
 *
 * 後端已經在寫入端擋掉非 http(s) 的網址（schemas.py 的 SafeUrl），
 * 這裡是第二道防線：資料庫裡可能還躺著擋人之前存進去的舊資料，
 * 而 `javascript:` 一旦進了 href 就是儲存型 XSS。
 *
 * 渲染端多這一個判斷很便宜，漏掉的代價很貴。
 */
export function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false // 不是合法網址就不要渲染成連結
  }
}
