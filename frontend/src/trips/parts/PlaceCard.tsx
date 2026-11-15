import type { CSSProperties, ReactNode, Ref } from 'react'

/**
 * 一個地點的卡片外框。只管長相（見 DayHeader 檔頭的說明）。
 *
 * 四個位置：左上的序號、中間的名稱區、右上的操作、下半部的花費與表單。
 * 檢視模式只填前兩個與花費；編輯模式把拖曳握把放進 badge、把選單放進 actions。
 */
export function PlaceCard({
  badge,
  title,
  actions,
  children,
  className = '',
  style,
  ref,
}: {
  /** 左上角。檢視模式傳序號文字，編輯模式傳拖曳握把（一個 button） */
  badge: ReactNode
  /** 名稱、備註、地圖連結 */
  title: ReactNode
  actions?: ReactNode
  children?: ReactNode
  className?: string
  /** dnd-kit 拖拉時的位移要掛在根元素上 */
  style?: CSSProperties
  ref?: Ref<HTMLLIElement>
}) {
  return (
    <li
      ref={ref}
      style={style}
      className={`mb-3 rounded-lg border border-rule bg-surface p-3 ${className}`}
    >
      <div className="flex items-start gap-3">
        {/* 固定 44px 高的格子：編輯模式的握把按鈕會填滿它（觸控目標），
            檢視模式的序號在裡面置中——兩個模式的名稱因此對在同一條線上 */}
        <div className="grid h-11 w-9 shrink-0 place-items-center">{badge}</div>
        {/* min-w-0 不能拿掉：flex 子項預設不會縮到比內容窄，
            很長的地點名稱會把右邊的操作擠出卡片 */}
        <div className="min-w-0 flex-1">{title}</div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
      {/* 與名稱區左緣對齊：序號寬 2.25rem ＋ 間距 0.75rem */}
      {children && <div className="pl-12">{children}</div>}
    </li>
  )
}

/** 序號的圓底。檢視模式直接放進 badge；編輯模式包在握把按鈕裡。 */
export function PlaceBadge({ children }: { children: ReactNode }) {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent tabular-nums">
      {children}
    </span>
  )
}
