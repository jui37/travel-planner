/**
 * 行程頁目前在哪個頁籤，存在網址參數裡：
 *
 *   （沒有參數）      第 1 天
 *   ?day=3           第 3 天（給人看的數字，從 1 起算）
 *   ?tab=unassigned  未指定花費
 *   ?tab=split       分帳
 *
 * 放網址而不是元件狀態：重新整理、上一頁、書籤、分享出去的連結都不會跑掉，
 * 跟「檢視模式寫在 ?view=1」是同一個原則。
 *
 * 用「第幾天」而不是資料庫的 day id：連結的語意是「第 2 天」，不該綁在後端的編號上。
 *
 * 這個檔案是純函式，不碰 React 也不碰網路——網址解析最容易錯的是各種壞掉的輸入，
 * 寫成純函式才能在 tabs.test.ts 一條一條列出來。
 */

export type TabKey =
  /** index 是陣列位置，從 0 起算 */
  | { kind: 'day'; index: number }
  | { kind: 'unassigned' }
  | { kind: 'split' }
  /** 行程沒有任何一天，網址也沒有指向別的頁籤 */
  | { kind: 'none' }

/** 這兩個頁籤不一定存在：檢視模式下沒有那類資料就不顯示 */
export type TabAvailability = { unassigned: boolean; split: boolean }

/**
 * 壞掉或過期的參數一律退回第 1 天，不報錯——那多半是貼錯的連結，
 * 或是那一天後來被刪掉了，給錯誤畫面對使用者沒有幫助。
 */
export function resolveTab(
  params: URLSearchParams,
  dayCount: number,
  available: TabAvailability,
): TabKey {
  const tab = params.get('tab')
  if (tab === 'unassigned' && available.unassigned) return { kind: 'unassigned' }
  if (tab === 'split' && available.split) return { kind: 'split' }

  if (dayCount === 0) return { kind: 'none' }

  const raw = params.get('day')
  // 只接受純數字。Number('2x') 是 NaN、Number('1.5') 是 1.5、Number('') 是 0，
  // 用正規表示式一次擋掉，不必逐一判斷
  if (raw !== null && /^[1-9]\d*$/.test(raw)) {
    const day = Number(raw)
    if (day <= dayCount) return { kind: 'day', index: day - 1 }
  }
  return { kind: 'day', index: 0 }
}

/**
 * 換到某個頁籤後的網址參數。回傳新的物件；day／tab 以外的參數原樣保留，
 * 所以切頁籤不會把檢視模式（view=1）洗掉。
 */
export function withTab(params: URLSearchParams, tab: TabKey): URLSearchParams {
  const next = new URLSearchParams(params)
  next.delete('day')
  next.delete('tab')
  // 第 1 天是預設值，不寫進網址
  if (tab.kind === 'day' && tab.index > 0) next.set('day', String(tab.index + 1))
  if (tab.kind === 'unassigned' || tab.kind === 'split') next.set('tab', tab.kind)
  return next
}

/** 兩個頁籤是不是同一個。DayTabs 用它決定哪一個要標成目前頁 */
export function sameTab(a: TabKey, b: TabKey): boolean {
  if (a.kind === 'day' && b.kind === 'day') return a.index === b.index
  return a.kind === b.kind
}
