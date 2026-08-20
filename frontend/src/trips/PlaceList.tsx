import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useState } from 'react'
import { ApiError } from '../api/client'
import { Button } from '../ui/Button'
import { PlaceRow } from './PlaceRow'
import type { Day } from './useTrip'
import { useCreatePlace } from './usePlaces'

export function PlaceList({ tripId, day }: { tripId: number; day: Day }) {
  const createPlace = useCreatePlace(tripId)
  const [name, setName] = useState('')
  const [gmapsUrl, setGmapsUrl] = useState('')

  // 空的一天沒有任何 item 可以碰撞，必須自己當一個可放置區，否則永遠拖不進去
  const { setNodeRef } = useDroppable({
    id: `day-${day.id}`,
    data: { type: 'day', dayId: day.id },
  })

  const urlRejected = createPlace.error instanceof ApiError && createPlace.error.status === 422

  return (
    <>
      <SortableContext items={day.places.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={day.places.length === 0 ? 'min-h-16 border-b border-rule' : ''}
        >
          {day.places.length === 0 && (
            <li className="py-5 text-sm text-ink-faint">把地點拖來這裡，或用下面的表單新增</li>
          )}
          {day.places.map((place, index) => (
            <PlaceRow key={place.id} tripId={tripId} dayId={day.id} place={place} index={index} />
          ))}
        </ul>
      </SortableContext>

      <form
        className="flex flex-wrap items-center gap-3 pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          createPlace.mutate(
            { dayId: day.id, name: name.trim(), gmaps_url: gmapsUrl.trim() || null, note: null },
            {
              onSuccess: () => {
                setName('')
                setGmapsUrl('')
              },
            },
          )
        }}
      >
        <input
          required
          maxLength={120}
          aria-label="新增地點名稱"
          placeholder="地點名稱"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-11 flex-1 border-b border-rule bg-transparent outline-none focus:border-accent"
        />
        <input
          type="url"
          aria-label="Google Maps 連結"
          placeholder="Google Maps 連結（可留空）"
          value={gmapsUrl}
          onChange={(e) => setGmapsUrl(e.target.value)}
          className="min-h-11 flex-1 border-b border-rule bg-transparent text-sm outline-none focus:border-accent"
        />
        <Button type="submit" variant="ghost" disabled={createPlace.isPending}>
          ＋ 新增地點
        </Button>
        {createPlace.isError && (
          <p role="alert" className="w-full text-sm text-accent">
            {urlRejected ? '連結必須是 http 或 https 開頭的網址' : '新增失敗，請再試一次'}
          </p>
        )}
      </form>
    </>
  )
}
