/**
 * 分 ↔ 元的唯一轉換點。
 *
 * 資料庫與 API 一律用整數分，畫面一律用元。兩個方向都只在這個檔案發生。
 * 散在各處的話，某一處忘了除以 100 就會讓畫面上多兩個零——而那種錯誤
 * 很容易被「顯示與寫入用同一條錯誤公式」互相掩蓋掉。
 */

/** 分 → 給人看的字串。不含「元」字，呼叫端自己加。 */
export function formatCents(cents: number): string {
  // 明確指定 locale：不指定的話會跟著執行環境的預設跑，Node、瀏覽器與 CI
  // 可能給出不同的分位符號，測試就不可重現
  return (cents / 100).toLocaleString('zh-TW')
}

/** 使用者輸入的元 → 分。 */
export function toCents(input: string): number {
  return Math.round(Number(input) * 100)
}
