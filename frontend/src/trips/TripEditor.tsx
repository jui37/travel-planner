import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SplitPanel } from '../expenses/SplitPanel'
import { useExpenseList } from '../expenses/useExpenses'
import { dayLabel } from '../lib/date'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { DayCard } from './DayCard'
import { PlaceList } from './PlaceList'
import { DayTabs, type TabItem } from './parts/DayTabs'
import { PanelHeader } from './parts/PanelHeader'
import { resolveTab, withTab, type TabKey } from './parts/tabs'
import { ShareSection } from './ShareSection'
import { UnassignedPanel } from './UnassignedPanel'
import { useCreateDay } from './useDays'
import { useMovePlace } from './usePlaces'
import { useUpdateTrip, type TripDetail } from './useTrip'
import { groupExpenses } from './view/grouping'
import { toViewDays, toViewExpenses } from './view/viewModel'

export function TripEditor({ trip, onView }: { trip: TripDetail; onView: () => void }) {
  const tripId = trip.id
  const updateTrip = useUpdateTrip(tripId)
  const createDay = useCreateDay(tripId)
  const movePlace = useMovePlace(tripId)
  const [editing, setEditing] = useState(false)

  const sensors = useSensors(
    // 移動 5px 才算拖拉，否則點擊握把會被誤判成拖曳
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // 鍵盤支援：Tab 到握把 → Space 拿起 → 方向鍵移動 → Space 放下。
    // 拖拉介面對純鍵盤使用者本來完全不可用，這裡幾乎是免費補上的
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const [searchParams, setSearchParams] = useSearchParams()
  const { data: expenses } = useExpenseList(tripId)

  // 編輯模式下「未指定花費」與「分帳」永遠都在：這裡是新增它們的入口，
  // 不能因為還沒有資料就藏起來
  const active = resolveTab(searchParams, trip.days.length, { unassigned: true, split: true })
  const day = active.kind === 'day' ? trip.days[active.index] : undefined
  // replace：用在「目前這個網址指的東西已經不存在了」的時候（刪掉一天之後）。
  // 那個網址不該留在歷史紀錄裡，不然按上一頁會回到一個已經被刪掉的 ?day=3
  const goTo = (tab: TabKey, options?: { replace: boolean }) =>
    setSearchParams((prev) => withTab(prev, tab), options)

  const tabs: TabItem[] = [
    ...trip.days.map((_, index) => ({
      key: { kind: 'day' as const, index },
      label: `Day ${index + 1}`,
    })),
    { key: { kind: 'unassigned' }, label: '未指定花費' },
    { key: { kind: 'split' }, label: '分帳' },
  ]

  // 「哪些花費算未指定」用檢視模式那套純函式算，規則只有一份
  const unassigned = groupExpenses(toViewDays(trip.days), toViewExpenses(expenses ?? [])).unassigned

  // 花費的「屬於哪一天」下拉選單。只寫「Day 2」不帶日期：它是擠在一列花費裡的
  // 小標籤，帶日期在手機上會被截斷，還會把花費標題擠成兩行
  const dayOptions = trip.days.map((other, index) => ({
    id: other.id,
    label: `Day ${index + 1}`,
  }))

  // 地點的「移到其他天」選單：目前這一天以外的每一天。這裡空間夠，帶日期
  const otherDays = trip.days
    .map((other, index) => ({
      id: other.id,
      label: dayLabel(trip.start_date, index + 1),
      placeCount: other.places.length,
    }))
    .filter((other) => other.id !== day?.id)

  // 一天一頁之後，畫面上只有一天，拖拉只可能發生在同一天之內。
  // 跨天改用地點選單裡的「移到其他天」
  function handleDragEnd(event: DragEndEvent) {
    const { active: dragged, over } = event
    if (!over || !day || dragged.id === over.id) return

    const position = day.places.findIndex((p) => p.id === over.id) + 1
    if (position === 0) return
    movePlace.mutate({ placeId: Number(dragged.id), dayId: day.id, position })
  }

  return (
    <>
      <header className="mb-12">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              // required 只擋空字串，全空白會通過；後端 min_length=1 也擋不住
              const title = String(form.get('title')).trim()
              if (!title) return
              updateTrip.mutate(
                {
                  title,
                  start_date: String(form.get('start_date')) || null,
                },
                { onSuccess: () => setEditing(false) },
              )
            }}
          >
            <input
              name="title"
              aria-label="行程標題"
              defaultValue={trip.title}
              required
              maxLength={120}
              className="mb-3 block w-full border-b border-rule bg-transparent pb-2 font-display text-4xl tracking-tight outline-none focus:border-accent"
            />
            <input
              name="start_date"
              type="date"
              aria-label="起始日"
              defaultValue={trip.start_date ?? ''}
              className="mb-4 block min-h-11 border-b border-rule bg-transparent text-sm outline-none focus:border-accent"
            />
            <div className="flex gap-3">
              <Button type="submit" disabled={updateTrip.isPending}>
                {updateTrip.isPending ? '儲存中…' : '儲存'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                取消
              </Button>
            </div>
          </form>
        ) : (
          <>
            <h1 className="font-display text-4xl tracking-tight">{trip.title}</h1>
            <p className="mt-2 text-sm text-ink-soft">
              {trip.start_date ? `${trip.start_date} 起` : '未定日期'} · 共 {trip.days.length} 天
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="ml-3 text-accent underline underline-offset-4"
              >
                編輯
              </button>
              <button
                type="button"
                onClick={onView}
                className="ml-3 text-accent underline underline-offset-4"
              >
                檢視模式
              </button>
            </p>
          </>
        )}
        {/* 編輯標題時不顯示分享區塊——一次只讓使用者面對一件事 */}
        {!editing && <ShareSection trip={trip} />}
      </header>

      <DayTabs
        tabs={tabs}
        active={active}
        hrefFor={(key) => withTab(searchParams, key).toString()}
        trailing={
          <button
            type="button"
            aria-label="新增一天"
            disabled={createDay.isPending}
            onClick={() =>
              createDay.mutate(
                { note: null },
                // 新增完直接跳到新的那一天（它會排在最後）
                { onSuccess: () => goTo({ kind: 'day', index: trip.days.length }) },
              )
            }
            className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-rule text-lg text-ink-soft transition hover:border-accent hover:text-accent disabled:opacity-40"
          >
            <span aria-hidden="true">＋</span>
          </button>
        }
      />

      {active.kind === 'none' && (
        <EmptyState title="還沒有安排任何一天" hint="按上方的「＋」新增第一天。" />
      )}

      {day && active.kind === 'day' && (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          {/* key 不能省：換到另一天時整塊重建，備註輸入框、展開狀態才不會
              留著上一天的內容 */}
          <DayCard
            key={day.id}
            trip={trip}
            day={day}
            dayNumber={active.index + 1}
            dayOptions={dayOptions}
            onDeleted={() => {
              // 刪掉之後停在同一個位置（原本的下一天遞補）；
              // 刪的是最後一天就退一格；一天都不剩就回到空狀態
              const remaining = trip.days.length - 1
              goTo(
                remaining === 0
                  ? { kind: 'none' }
                  : { kind: 'day', index: Math.min(active.index, remaining - 1) },
                { replace: true },
              )
            }}
          >
            <PlaceList tripId={trip.id} day={day} otherDays={otherDays} />
          </DayCard>
        </DndContext>
      )}

      {active.kind === 'unassigned' && (
        <UnassignedPanel tripId={trip.id} items={unassigned} days={dayOptions} />
      )}

      {active.kind === 'split' && (
        <section className="mb-12">
          <PanelHeader title="分帳" />
          <SplitPanel tripId={trip.id} />
        </section>
      )}

      <p className="mt-14 border-t border-rule pt-6 text-sm">
        <Link to="/trips" className="text-ink-soft hover:text-ink">
          ← 回到行程列表
        </Link>
      </p>
    </>
  )
}
