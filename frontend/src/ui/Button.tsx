import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost'
}

const STYLES = {
  primary: 'bg-accent text-white hover:opacity-90',
  ghost: 'text-ink-soft hover:text-ink',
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
