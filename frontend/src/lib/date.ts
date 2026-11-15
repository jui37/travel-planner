const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const

/**
 * 日期運算一律走 UTC。
 *
 * 原因：new Date("2026-11-03") 依規範解析為 UTC 午夜，再用本地時區的
 * getDate()/getFullYear() 讀出來，在 UTC-8 就會倒退成 11/02。
 * 這裡自己拆字串、用 Date.UTC 組合、再用 getUTC* 讀回來，
 * 全程不碰本地時區，所以在哪個時區跑結果都一樣。
 *
 * Date.UTC 會自動處理進位（day 超過當月天數就往下個月跑），跨月跨年免特判。
 */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(shifted.getUTCDate()).padStart(2, '0')
  return `${shifted.getUTCFullYear()}-${mm}-${dd}`
}

/**
 * 第 N 天的標籤，拆成「Day N」與日期兩段。
 *
 * 拆開是為了讓 Day 大標題可以把兩段排成不同字級；需要單一字串的地方
 * （下拉選單、選單項目）用下面的 dayLabel。
 */
export function dayLabelParts(
  startDate: string | null,
  position: number,
): { day: string; date: string | null } {
  const day = `Day ${position}`
  if (!startDate) return { day, date: null }
  const iso = addDays(startDate, position - 1)
  const [year, month, dayOfMonth] = iso.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()]
  const mm = String(month).padStart(2, '0')
  const dd = String(dayOfMonth).padStart(2, '0')
  return { day, date: `${mm}/${dd}（${weekday}）` }
}

/** 第 N 天的顯示標籤（合併成一個字串）。沒有起始日就只回「Day N」。 */
export function dayLabel(startDate: string | null, position: number): string {
  const { day, date } = dayLabelParts(startDate, position)
  return date ? `${day} · ${date}` : day
}
