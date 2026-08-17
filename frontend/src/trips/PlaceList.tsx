import { useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { isSafeHttpUrl } from '../lib/url'
import { Button } from '../ui/Button'
import type { Day } from './useTrip'
import { useCreatePlace, useDeletePlace, useUpdatePlace } from './usePlaces'

export function PlaceList({ tripId, day }: { tripId: number; day: Day }) {
  const createPlace = useCreatePlace(tripId)
  const updatePlace = useUpdatePlace(tripId)
  const deletePlace = useDeletePlace(tripId)
  const [name, setName] = useState('')
  const [gmapsUrl, setGmapsUrl] = useState('')

  // 記住「最後送出的值」而不是拿 props 比較。拿 props 比的話，
  // 在請求還沒回來時把內容改回原樣，會被誤判成「沒變」而不送出，
  // 伺服器停在中間值、畫面顯示改回來的值，兩邊從此不一致。
  const lastSent = useRef<Record<string, string>>({})
  const sentValue = (key: string, fallback: string) => lastSent.current[key] ?? fallback

  const urlRejected = createPlace.error instanceof ApiError && createPlace.error.status === 422

  return (
    <>
      <ul>
        {day.places.map((place, index) => (
          <li key={place.id} className="flex items-start gap-3 border-b border-rule py-3">
            {/* 序號的位置，M7 的拖拉握把會取代它 */}
            <span className="w-6 shrink-0 pt-3 text-xs text-ink-faint">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="min-w-0 flex-1">
              <input
                aria-label={`地點名稱：${place.name}`}
                defaultValue={place.name}
                maxLength={120}
                onBlur={(e) => {
                  const next = e.target.value.trim()
                  if (!next) {
                    e.target.value = sentValue(`${place.id}:name`, place.name) // 名稱不可為空，還原
                    return
                  }
                  if (next === sentValue(`${place.id}:name`, place.name)) return
                  lastSent.current[`${place.id}:name`] = next
                  updatePlace.mutate({ placeId: place.id, name: next })
                }}
                className="min-h-11 w-full border-b border-transparent bg-transparent outline-none focus:border-accent focus:text-accent"
              />
              <input
                aria-label={`「${place.name}」的備註`}
                defaultValue={place.note ?? ''}
                placeholder="備註…"
                onBlur={(e) => {
                  const next = e.target.value.trim()
                  if (next === sentValue(`${place.id}:note`, place.note ?? '')) return
                  lastSent.current[`${place.id}:note`] = next
                  updatePlace.mutate({ placeId: place.id, note: next || null })
                }}
                className="min-h-11 w-full border-b border-transparent bg-transparent text-sm text-ink-soft outline-none focus:border-accent focus:text-ink"
              />
              {isSafeHttpUrl(place.gmaps_url) && (
                <a
                  href={place.gmaps_url ?? undefined}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-sm text-accent underline underline-offset-4"
                >
                  在 Google Maps 開啟
                </a>
              )}
            </div>
            <Button
              variant="ghost"
              className="px-0 text-sm"
              aria-label={`刪除 ${place.name}`}
              disabled={deletePlace.isPending}
              onClick={() => deletePlace.mutate(place.id)}
            >
              刪除
            </Button>
          </li>
        ))}
      </ul>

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
