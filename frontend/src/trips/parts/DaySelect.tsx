export type DayOption = { id: number; label: string }

/**
 * 「這筆花費是哪一天的」下拉選單，外觀做成一個小標籤。只管長相。
 *
 * 用原生 <select> 而不是自己刻一個彈出清單：手機上會跳出系統的選單
 * （大、好按、使用者熟悉），鍵盤與讀屏的行為也是瀏覽器免費給的。
 * 選項只有「未指定＋每一天」，不需要搜尋或分組，原生的就夠。
 */
export function DaySelect({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string
  /** 目前屬於哪一天的 id；null＝未指定 */
  value: number | null
  options: DayOption[]
  onChange: (dayId: number | null) => void
}) {
  return (
    <select
      aria-label={ariaLabel}
      // <select> 的 value 只能是字串，空字串代表「未指定」
      value={value === null ? '' : String(value)}
      onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
      className={`min-h-11 shrink-0 rounded-full border px-3 text-xs ${
        value === null
          ? 'border-rule bg-paper text-ink-soft'
          : 'border-accent/30 bg-accent-soft font-semibold text-accent'
      }`}
    >
      <option value="">未指定</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
