import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { sameTab, type TabKey } from './tabs'

export type TabItem = { key: TabKey; label: string }

/**
 * 行程頁上方的頁籤列：每一天、未指定花費、分帳。只管長相（見 DayHeader 檔頭）。
 *
 * 做成一排**連結**而不是 ARIA tabs：每個頁籤真的會改網址，是導覽，不是同一頁裡的
 * 面板切換。用連結的話，鍵盤操作、讀屏的念法、中鍵開新分頁、長按複製網址
 * 全部免費正確，不必自己實作方向鍵與 roving tabindex。
 */
export function DayTabs({
  tabs,
  active,
  hrefFor,
  trailing,
}: {
  tabs: TabItem[]
  active: TabKey
  /** 回傳這個頁籤的網址參數字串（不含問號）。呼叫端用 withTab 組出來 */
  hrefFor: (key: TabKey) => string
  /** 排在最後面。編輯模式放「＋」新增一天 */
  trailing?: ReactNode
}) {
  const activeRef = useRef<HTMLAnchorElement>(null)
  const activeIndex = tabs.findIndex((tab) => sameTab(tab.key, active))

  // 天數多的時候頁籤列會橫向捲動；直接用網址進到第 15 天時，
  // 目前的頁籤要自己捲進可見範圍，不然使用者看不到自己在哪
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [activeIndex, tabs.length])

  // 沒有任何頁籤也沒有「＋」（檢視模式下一天都沒有、也沒有花費的行程）就整個不畫：
  // 空的導覽區對讀屏只是雜訊
  if (tabs.length === 0 && !trailing) return null

  return (
    <nav aria-label="行程分頁" className="mb-8 flex items-center gap-2">
      {/* 橫向捲動只發生在這一層，整頁不會跟著出現橫向捲軸。

          「＋」刻意放在捲動範圍外面：天數一多它會被推到一千多 px 之外，而手機的
          捲軸平常是隱藏的，使用者不會知道要往右捲才找得到「新增一天」。

          右緣的漸層是「右邊還有東西」的提示，理由同上；pr-8 讓最後一個頁籤
          捲到底時可以離開漸層，不會永遠是半透明的。

          px-1／py-1：鍵盤焦點的外框（2px 加 2px 間距）才不會被 overflow 裁掉 */}
      <div className="-mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 py-1 pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]">
        {tabs.map((tab, index) => {
          const isActive = index === activeIndex
          return (
            <Link
              key={index}
              ref={isActive ? activeRef : undefined}
              to={{ search: hrefFor(tab.key) }}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm whitespace-nowrap transition ${
                isActive
                  ? 'border-accent bg-accent font-bold text-white'
                  : 'border-rule bg-surface text-ink-soft hover:border-ink-faint hover:text-ink'
              }`}
            >
              {tab.label}
            </Link>
          )
        })}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </nav>
  )
}
