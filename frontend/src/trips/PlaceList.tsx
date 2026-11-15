import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { AddPanel } from '../ui/AddPanel'
import { Button } from '../ui/Button'
import { PlaceRow, type MoveTarget } from './PlaceRow'
import type { Day } from './useTrip'
import { useCreatePlace } from './usePlaces'

export function PlaceList({
  tripId,
  day,
  otherDays,
}: {
  tripId: number
  day: Day
  /** 「移到其他天」可以選的目的地，原樣傳給每個地點 */
  otherDays: MoveTarget[]
}) {
  const createPlace = useCreatePlace(tripId)
  const [name, setName] = useState('')
  const [gmapsUrl, setGmapsUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  function reset() {
    setName('')
    setGmapsUrl('')
  }

  function close() {
    setAdding(false)
    reset()
  }

  const urlRejected = createPlace.error instanceof ApiError && createPlace.error.status === 422

  return (
    <>
      <SortableContext items={day.places.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <ul>
          {day.places.length === 0 && (
            <li className="py-5 text-sm text-ink-soft">
              這一天還沒有地點，用下面的「＋ 新增地點」加入。
            </li>
          )}
          {day.places.map((place, index) => (
            <PlaceRow
              key={place.id}
              tripId={tripId}
              dayId={day.id}
              place={place}
              index={index}
              otherDays={otherDays}
            />
          ))}
        </ul>
      </SortableContext>

      {adding ? (
        <AddPanel onCancel={close}>
          <form
            className="flex flex-wrap items-center gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              createPlace.mutate(
                {
                  dayId: day.id,
                  name: name.trim(),
                  gmaps_url: gmapsUrl.trim() || null,
                  note: null,
                },
                {
                  onSuccess: () => {
                    reset()
                    // 成功後刻意**不收合**，焦點回到第一個欄位——
                    // 連加五個地點只需要按一次「＋」，不是五次
                    nameRef.current?.focus()
                  },
                },
              )
            }}
          >
            <input
              ref={nameRef}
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
            <Button type="submit" disabled={createPlace.isPending}>
              新增
            </Button>
            <Button type="button" variant="ghost" onClick={close}>
              取消
            </Button>
            {createPlace.isError && (
              <p role="alert" className="w-full text-sm text-accent">
                {urlRejected ? '連結必須是 http 或 https 開頭的網址' : '新增失敗，請再試一次'}
              </p>
            )}
          </form>
        </AddPanel>
      ) : (
        <Button
          variant="ghost"
          className="mt-4 border border-rule px-4"
          onClick={() => setAdding(true)}
        >
          ＋ 新增地點
        </Button>
      )}
    </>
  )
}
