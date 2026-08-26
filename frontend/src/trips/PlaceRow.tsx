import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useExpenseList } from '../expenses/useExpenses'
import { isSafeHttpUrl } from '../lib/url'
import { Button } from '../ui/Button'
import { useConfirm } from '../ui/useConfirm'
import type { Place } from './useTrip'
import { useDeletePlace, useUpdatePlace } from './usePlaces'

export function PlaceRow({
  tripId,
  dayId,
  place,
  index,
}: {
  tripId: number
  dayId: number
  place: Place
  index: number
}) {
  const updatePlace = useUpdatePlace(tripId)
  const deletePlace = useDeletePlace(tripId)
  const [recording, setRecording] = useState(false)
  const confirm = useConfirm()
  const { data: expenses } = useExpenseList(tripId)

  // 記住「最後送出的值」而不是拿 props 比較（見 M6 的 onBlur 兩個坑）
  const lastSent = useRef<Record<string, string>>({})
  const sentValue = (key: string, fallback: string) => lastSent.current[key] ?? fallback

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: place.id,
    data: { type: 'place', dayId },
  })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-start gap-3 border-b border-rule py-3 ${isDragging ? 'opacity-40' : ''}`}
    >
      {/* 握把單獨一個 button：整列可拖的話，點進下面的輸入框就會變成拖拉。
          M6 在這個位置預留的序號欄寬在這裡兌現。

          touch-none（＝ touch-action: none）不能拿掉：沒有它，瀏覽器會把
          握把上的觸控手勢當成「使用者要捲動頁面」，一開始移動就發 pointercancel，
          dnd-kit 的拖拉當場被取消——手機上完全不能用。e2e/touch.spec.ts 守著這件事。 */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖曳排序：${place.name}`}
        className="min-h-11 w-6 shrink-0 touch-none cursor-grab text-xs text-ink-faint focus:text-accent active:cursor-grabbing"
      >
        {String(index + 1).padStart(2, '0')}
      </button>

      <div className="min-w-0 flex-1">
        <input
          aria-label={`地點名稱：${place.name}`}
          defaultValue={place.name}
          maxLength={120}
          onBlur={(e) => {
            const next = e.target.value.trim()
            if (!next) {
              e.target.value = sentValue(`${place.id}:name`, place.name)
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
        {recording && (
          <QuickExpenseForm
            tripId={tripId}
            attach={{ placeId: place.id }}
            onDone={() => setRecording(false)}
          />
        )}
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-baseline sm:gap-3">
        <Button
          variant="ghost"
          className="px-0 text-sm"
          aria-label={`為 ${place.name} 記一筆`}
          onClick={() => setRecording(true)}
        >
          記一筆
        </Button>
        <Button
          variant="ghost"
          className="px-0 text-sm"
          aria-label={`刪除 ${place.name}`}
          disabled={deletePlace.isPending}
          onClick={async () => {
            // 沒有花費就直接刪，維持原本的順手。有花費才問——因為那些金額
            // 會掉進「未指定」，位置變了而使用者不會知道為什麼
            const attached = (expenses ?? []).filter(
              (expense) => expense.place_id === place.id,
            ).length
            if (attached > 0) {
              const ok = await confirm({
                title: `刪除「${place.name}」？`,
                body: `掛在這個地點的 ${attached} 筆花費會變成「未指定」，金額不會消失。`,
                confirmLabel: '確定刪除',
              })
              if (!ok) return
            }
            deletePlace.mutate(place.id)
          }}
        >
          刪除
        </Button>
      </div>
    </li>
  )
}
