import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger' | 'dangerSolid'
}

const STYLES = {
  primary: 'bg-accent text-white hover:opacity-90',
  ghost: 'text-ink-soft hover:text-ink',
  // 破壞性操作。平常跟 ghost 一樣安靜，只有「即將按下去」才變紅——
  // 全部常駐紅的話，一個畫面會有六七個紅字，注意力被引到最不該按的地方，
  // 而且紅色會因為重複而失去警示意義（spec §4.1）
  danger: 'text-ink-soft hover:text-danger focus-visible:text-danger',
  // 不可逆的那一步（確認對話框），常駐紅
  dangerSolid: 'bg-danger text-white hover:opacity-90',
} as const

export function Button({ variant = 'primary', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-xs px-4 text-sm tracking-wide transition disabled:opacity-40 ${STYLES[variant]} ${className}`}
    />
  )
}
