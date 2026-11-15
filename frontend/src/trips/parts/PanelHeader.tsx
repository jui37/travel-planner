import type { ReactNode } from 'react'

/**
 * 「未指定花費」「分帳」這類不是某一天的頁籤，用的大標題。
 * 與 DayHeader 同一個層級與粗細，只是沒有「Day N」與日期。只管長相。
 */
export function PanelHeader({
  title,
  left,
  right,
}: {
  title: string
  /** 標題下方左側的小字，例如「4 筆」 */
  left?: ReactNode
  /** 標題下方右側，例如合計金額 */
  right?: ReactNode
}) {
  return (
    <div className="mb-4">
      <h2 className="font-display text-3xl leading-tight font-bold tracking-tight">{title}</h2>
      <p className="mt-1 flex min-h-6 items-baseline justify-between gap-4 border-b-2 border-ink pb-3 text-sm text-ink-soft">
        <span>{left}</span>
        <span>{right}</span>
      </p>
    </div>
  )
}

/** 標題列右側「合計 12,800」的固定寫法 */
export function TotalLabel({ label, amount }: { label: string; amount: string }) {
  return (
    <span>
      {label} <span className="text-base font-bold text-ink tabular-nums">{amount}</span>
    </span>
  )
}
