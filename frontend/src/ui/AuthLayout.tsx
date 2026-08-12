import type { ReactNode } from 'react'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-16">
      <p className="mb-2 text-xs tracking-[0.18em] text-ink-faint uppercase">Travel Planner</p>
      <h1 className="mb-10 font-display text-3xl tracking-tight">{title}</h1>
      {children}
    </main>
  )
}
