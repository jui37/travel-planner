import { useEffect, useRef, useState } from 'react'

export type MenuItem = {
  label: string
  onSelect?: () => void
  /** 破壞性操作：紅字，並與上面的項目用分隔線隔開 */
  danger?: boolean
  /** 一層子選單。有 children 時 onSelect 不會被呼叫 */
  children?: MenuItem[]
}

/**
 * 「⋯」按鈕＋彈出的操作清單。
 *
 * 為什麼自己寫而不是裝套件：需求只有「一個按鈕、幾個項目、一層子選單」，
 * 而專案的確認對話框也是自己寫的。要自己顧好的只有四件事，都在下面：
 * Esc 關閉並把焦點還給按鈕、點外面關閉、方向鍵移動、打開時焦點進第一項。
 *
 * 子選單是「原地換一層」而不是往旁邊飛出去：手機螢幕旁邊沒有位置，
 * 桌機與手機用同一種行為也比較好記。
 */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const [submenu, setSubmenu] = useState<MenuItem | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  function close() {
    setOpen(false)
    setSubmenu(null)
  }

  // 點選單以外的任何地方就關閉。用 pointerdown 而不是 click：
  // 使用者按下去的那一刻就該關，不必等放開
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // 打開、或進出子選單時，把焦點放到清單的第一項——
  // 鍵盤使用者按下「⋯」之後不必再 Tab 一次
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open, submenu])

  if (items.length === 0) return null

  const visible = submenu?.children ?? items

  function moveFocus(delta: number) {
    const nodes = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    )
    if (nodes.length === 0) return
    const current = nodes.indexOf(document.activeElement as HTMLElement)
    nodes[(current + delta + nodes.length) % nodes.length].focus()
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (!open) return
        if (event.key === 'Escape') {
          // 停止往外傳：選單開在 AddPanel 之類也聽 Esc 的容器裡時，
          // 一次 Esc 只該關掉最裡面的那一層
          event.stopPropagation()
          close()
          triggerRef.current?.focus()
        } else if (event.key === 'ArrowDown') {
          event.preventDefault()
          moveFocus(1)
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          moveFocus(-1)
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={`grid h-11 w-11 place-items-center rounded-lg border text-lg leading-none transition ${
          open
            ? 'border-accent text-accent'
            : 'border-rule text-ink-soft hover:border-ink-faint hover:text-ink'
        }`}
      >
        <span aria-hidden="true">⋯</span>
      </button>

      {open && (
        <div
          ref={listRef}
          role="menu"
          aria-label={submenu ? submenu.label : label}
          className="absolute top-full right-0 z-20 mt-1 w-48 rounded-lg border border-rule bg-surface p-1 text-sm shadow-lg"
        >
          {submenu && (
            <button
              type="button"
              role="menuitem"
              onClick={() => setSubmenu(null)}
              className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-ink-soft hover:bg-paper"
            >
              ‹ 返回
            </button>
          )}
          {visible.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                if (item.children) {
                  setSubmenu(item)
                  return
                }
                close()
                item.onSelect?.()
              }}
              className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left hover:bg-paper ${
                item.danger ? 'mt-1 rounded-t-none border-t border-rule pt-1 text-danger' : ''
              }`}
            >
              <span className="min-w-0 wrap-anywhere">{item.label}</span>
              {item.children && <span aria-hidden="true">›</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
