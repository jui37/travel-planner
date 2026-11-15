import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useRef, useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useDeleteExpense, useExpenseList } from '../expenses/useExpenses'
import { formatCents } from '../lib/money'
import { isSafeHttpUrl } from '../lib/url'
import { Button } from '../ui/Button'
import { useConfirm } from '../ui/useConfirm'
import { PlaceBadge, PlaceCard } from './parts/PlaceCard'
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
  const [noteOpen, setNoteOpen] = useState(false)
  const noteRef = useRef<HTMLInputElement>(null)

  // 展開之後才 focus。setState 當下輸入框還不存在，所以要等這一輪 render 提交
  useEffect(() => {
    if (noteOpen) noteRef.current?.focus()
  }, [noteOpen])
  const confirm = useConfirm()
  const { data: expenses } = useExpenseList(tripId)
  const deleteExpense = useDeleteExpense(tripId)
  // 掛在這個地點上的花費。刪除確認的筆數也用同一份，不要算兩次
  const attached = (expenses ?? []).filter((expense) => expense.place_id === place.id)

  // 記住「最後送出的值」而不是拿 props 比較（見 M6 的 onBlur 兩個坑）
  const lastSent = useRef<Record<string, string>>({})
  const sentValue = (key: string, fallback: string) => lastSent.current[key] ?? fallback

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: place.id,
    data: { type: 'place', dayId },
  })

  return (
    <PlaceCard
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'opacity-40' : ''}
      badge={
        // 握把單獨一個 button：整張卡片可拖的話，點進輸入框就會變成拖拉。
        //
        // touch-none（＝ touch-action: none）不能拿掉：沒有它，瀏覽器會把
        // 握把上的觸控手勢當成「使用者要捲動頁面」，一開始移動就發 pointercancel，
        // dnd-kit 的拖拉當場被取消——手機上完全不能用。e2e/touch.spec.ts 守著這件事。
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`拖曳排序：${place.name}`}
          className="grid h-11 w-9 touch-none cursor-grab place-items-center active:cursor-grabbing"
        >
          <PlaceBadge>{String(index + 1).padStart(2, '0')}</PlaceBadge>
        </button>
      }
      title={
        <>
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
            className="min-h-11 w-full border-b border-transparent bg-transparent font-semibold outline-none focus:border-accent focus:text-accent"
          />
          {/* 備註是選填的。有內容時這個 input 因為 border-transparent bg-transparent
              本來就渲染成一行純文字，所以不需要再多做一個唯讀狀態 */}
          {place.note || noteOpen ? (
            <input
              ref={noteRef}
              aria-label={`「${place.name}」的備註`}
              defaultValue={place.note ?? ''}
              placeholder="備註…"
              onBlur={(e) => {
                const next = e.target.value.trim()
                // 清空並離開就收回成連結，不留一個空欄位在那裡
                if (!next) setNoteOpen(false)
                if (next === sentValue(`${place.id}:note`, place.note ?? '')) return
                lastSent.current[`${place.id}:note`] = next
                updatePlace.mutate({ placeId: place.id, note: next || null })
              }}
              className="min-h-11 w-full border-b border-transparent bg-transparent text-sm text-ink-soft outline-none focus:border-accent focus:text-ink"
            />
          ) : (
            <button
              type="button"
              aria-label={`為「${place.name}」新增備註`}
              onClick={() => setNoteOpen(true)}
              className="min-h-11 text-xs text-ink-soft hover:text-ink"
            >
              ＋ 備註
            </button>
          )}
          {isSafeHttpUrl(place.gmaps_url) && (
            <a
              href={place.gmaps_url ?? undefined}
              target="_blank"
              rel="noreferrer noopener"
              className="block text-sm text-accent underline underline-offset-4"
            >
              在 Google Maps 開啟
            </a>
          )}
        </>
      }
      actions={
        <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-baseline sm:gap-3">
          <Button
            variant="ghost"
            className="px-0 text-sm"
            aria-label={`為 ${place.name} 記一筆`}
            onClick={() => setRecording(true)}
          >
            記一筆
          </Button>
          <Button
            variant="danger"
            className="px-0 text-sm"
            aria-label={`刪除 ${place.name}`}
            disabled={deletePlace.isPending}
            onClick={async () => {
              // 沒有花費就直接刪，維持原本的順手。有花費才問——因為那些金額
              // 會掉進「未指定」，位置變了而使用者不會知道為什麼
              if (attached.length > 0) {
                const ok = await confirm({
                  title: `刪除「${place.name}」？`,
                  body: `掛在這個地點的 ${attached.length} 筆花費會變成「未指定」，金額不會消失。`,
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
      }
    >
      {attached.map((expense) => (
        <div key={expense.id} className="mt-1 flex items-baseline gap-3 text-sm text-ink-soft">
          <span className="min-w-0 flex-1 break-words">{expense.title}</span>
          <span className="shrink-0 tabular-nums">{formatCents(expense.amount_cents)}</span>
          {/* 不彈確認對話框：花費是葉節點、金額就在旁邊、重記很便宜。
              與 /expenses 頁的行為一致 */}
          <Button
            variant="danger"
            className="px-0 text-sm"
            aria-label={`刪除花費 ${expense.title}`}
            disabled={deleteExpense.isPending}
            onClick={() => deleteExpense.mutate(expense.id)}
          >
            ×
          </Button>
        </div>
      ))}

      {recording && (
        <QuickExpenseForm
          tripId={tripId}
          attach={{ placeId: place.id }}
          onDone={() => setRecording(false)}
        />
      )}
    </PlaceCard>
  )
}
