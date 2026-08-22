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
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { Button } from '../ui/Button'
import { PageSpinner } from '../ui/Spinner'
import { DayCard } from './DayCard'
import { PlaceList } from './PlaceList'
import { ShareSection } from './ShareSection'
import { useCreateDay } from './useDays'
import { useMovePlace } from './usePlaces'
import { useTrip, useUpdateTrip } from './useTrip'

export function TripDetailPage() {
  const { tripId: tripIdParam } = useParams()
  const tripId = Number(tripIdParam)
  const validId = Number.isInteger(tripId) && tripId > 0
  // 網址是 /trips/abc 的話別浪費一次請求——後端會回 422，訊息還會變成「讀取失敗」
  const { data: trip, isPending, error } = useTrip(validId ? tripId : Number.NaN, validId)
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

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || !trip) return

    const sourceDayId = active.data.current?.dayId as number | undefined
    const overData = over.data.current
    if (sourceDayId === undefined || !overData) return

    const targetDayId = overData.dayId as number
    const targetDay = trip.days.find((day) => day.id === targetDayId)
    if (!targetDay) return

    // 拖到空白容器本身 → 放最後面；拖到某一列上 → 取代那一列的位置
    const position =
      overData.type === 'day'
        ? targetDay.places.length + 1
        : targetDay.places.findIndex((p) => p.id === over.id) + 1

    if (sourceDayId === targetDayId && active.id === over.id) return
    movePlace.mutate({ placeId: Number(active.id), dayId: targetDayId, position })
  }

  // 只有「手上完全沒有資料」時才整頁換成錯誤畫面。
  // 背景重抓失敗也會設定 error，那時把已經看得到的行程整個丟掉太粗暴。
  if (!trip) {
    if (isPending) return <PageSpinner />
    // 404 包含「別人的行程」——M5 拍板過不可與「不存在」區分
    const notFound = !validId || (error instanceof ApiError && error.status === 404)
    return (
      <div>
        <p className="mb-6 text-ink-soft">{notFound ? '找不到這個行程' : '讀取失敗'}</p>
        <Link to="/trips" className="text-accent underline underline-offset-4">
          回到行程列表
        </Link>
      </div>
    )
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
            </p>
          </>
        )}
        {/* 編輯標題時不顯示分享區塊——一次只讓使用者面對一件事 */}
        {!editing && <ShareSection trip={trip} />}
      </header>

      {trip.days.length === 0 && <p className="mb-8 text-ink-soft">還沒有安排任何一天。</p>}

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
        {trip.days.map((day, index) => (
          <DayCard key={day.id} trip={trip} day={day} dayNumber={index + 1}>
            <PlaceList tripId={trip.id} day={day} />
          </DayCard>
        ))}

        <Button
          variant="ghost"
          className="border border-rule px-4"
          disabled={createDay.isPending}
          onClick={() => createDay.mutate({ note: null })}
        >
          ＋ 新增一天
        </Button>
      </DndContext>

      <p className="mt-14 border-t border-rule pt-6 text-sm">
        <Link
          to={`/trips/${trip.id}/expenses`}
          className="text-accent underline underline-offset-4"
        >
          記帳分帳 →
        </Link>
      </p>

      <p className="mt-4 text-sm">
        <Link to="/trips" className="text-ink-soft hover:text-ink">
          ← 回到行程列表
        </Link>
      </p>
    </>
  )
}
