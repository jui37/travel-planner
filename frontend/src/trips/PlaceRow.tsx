import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useRef, useState } from 'react'
import { QuickExpenseForm } from '../expenses/QuickExpenseForm'
import { useDeleteExpense, useExpenseList } from '../expenses/useExpenses'
import { isSafeHttpUrl } from '../lib/url'
import { Button } from '../ui/Button'
import { Menu } from '../ui/Menu'
import { useConfirm } from '../ui/useConfirm'
import { ExpenseFold } from './parts/ExpenseFold'
import { PlaceBadge, PlaceCard } from './parts/PlaceCard'
import type { Place } from './useTrip'
import { useDeletePlace, useMovePlace, useUpdatePlace } from './usePlaces'

/** 讓 textarea 的高度剛好等於內容：先歸零再量，否則刪字之後不會縮回去 */
function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/** 「移到其他天」選單裡的一個目的地 */
export type MoveTarget = { id: number; label: string; placeCount: number }

export function PlaceRow({
  tripId,
  dayId,
  place,
  index,
  otherDays,
}: {
  tripId: number
  dayId: number
  place: Place
  index: number
  /** 目前這一天以外的每一天。空陣列（行程只有一天）時選單不出現「移到其他天」 */
  otherDays: MoveTarget[]
}) {
  const updatePlace = useUpdatePlace(tripId)
  const movePlace = useMovePlace(tripId)
  const deletePlace = useDeletePlace(tripId)
  const [recording, setRecording] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  // 花費預設收合。按「記一筆」時打開，記完就能看到剛才那一筆
  const [expensesOpen, setExpensesOpen] = useState(false)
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
  const attachedTotal = attached.reduce((sum, expense) => sum + expense.amount_cents, 0)

  // 記住「最後送出的值」而不是拿 props 比較（見 M6 的 onBlur 兩個坑）
  const lastSent = useRef<Record<string, string>>({})
  const sentValue = (key: string, fallback: string) => lastSent.current[key] ?? fallback

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: place.id,
    data: { type: 'place', dayId },
  })

  function startRecording() {
    setRecording(true)
    setExpensesOpen(true)
  }

  async function removePlace() {
    // 刪除不是樂觀更新：請求回來之前卡片還在，選單還能再開一次。
    // 第二個請求會打到已經不存在的地點而跳錯誤，所以在這裡擋掉
    if (deletePlace.isPending) return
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
  }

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
          className="grid h-full w-full touch-none cursor-grab place-items-center active:cursor-grabbing"
        >
          <PlaceBadge>{String(index + 1).padStart(2, '0')}</PlaceBadge>
        </button>
      }
      title={
        <>
          {/* textarea 而不是 input：卡片讓名稱欄變窄，單行輸入框在手機上只看得到
              十來個字，長名稱在編輯模式看不到全名。textarea 會換行並自己長高。
              它仍然是「一行的欄位」——Enter 是送出，不是換行 */}
          <textarea
            ref={fitHeight}
            rows={1}
            aria-label={`地點名稱：${place.name}`}
            defaultValue={place.name}
            maxLength={120}
            onInput={(e) => fitHeight(e.currentTarget)}
            onKeyDown={(e) => {
              // 輸入法組字中的 Enter 是「確認選字」，不是送出。少了這行，用注音打字
              // 每選一次字欄位就失焦、存下半截名稱。Chrome 會標 isComposing，
              // Safari 是在組字結束後補一個 keyCode 229 的 Enter，兩種都要擋
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              // 貼上的文字可能帶換行，名稱是單行的概念，一律攤平
              const next = e.target.value.replace(/\s*\n\s*/g, ' ').trim()
              if (!next) {
                e.target.value = sentValue(`${place.id}:name`, place.name)
                fitHeight(e.target)
                return
              }
              e.target.value = next
              fitHeight(e.target)
              if (next === sentValue(`${place.id}:name`, place.name)) return
              lastSent.current[`${place.id}:name`] = next
              updatePlace.mutate({ placeId: place.id, name: next })
            }}
            className="block min-h-11 w-full resize-none overflow-hidden border-b border-transparent bg-transparent py-2.5 leading-6 font-semibold wrap-anywhere outline-none focus:border-accent focus:text-accent"
          />
          {/* 備註是選填的，沒內容時整列不出現（入口在「⋯」選單）。
              有內容時這個 input 因為 border-transparent bg-transparent
              本來就渲染成一行純文字，所以不需要再多做一個唯讀狀態 */}
          {(place.note || noteOpen) && (
            <input
              ref={noteRef}
              aria-label={`「${place.name}」的備註`}
              defaultValue={place.note ?? ''}
              placeholder="備註…"
              onBlur={(e) => {
                const next = e.target.value.trim()
                // 清空並離開就收起來，不留一個空欄位在那裡
                if (!next) setNoteOpen(false)
                if (next === sentValue(`${place.id}:note`, place.note ?? '')) return
                lastSent.current[`${place.id}:note`] = next
                updatePlace.mutate({ placeId: place.id, note: next || null })
              }}
              className="min-h-11 w-full border-b border-transparent bg-transparent text-sm text-ink-soft outline-none focus:border-accent focus:text-ink"
            />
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
        <Menu
          label={`「${place.name}」的操作`}
          items={[
            { label: '記一筆', onSelect: startRecording },
            // 一天一頁之後跨天沒有地方可以拖，改從這裡搬。放到目標那天的最後；
            // 搬完留在原本這一天——通常是在整理「這一天」，跳走會打斷
            ...(otherDays.length > 0
              ? [
                  {
                    label: '移到其他天',
                    children: otherDays.map((target) => ({
                      label: target.label,
                      onSelect: () =>
                        movePlace.mutate({
                          placeId: place.id,
                          dayId: target.id,
                          position: target.placeCount + 1,
                        }),
                    })),
                  },
                ]
              : []),
            {
              label: place.note ? '編輯備註' : '新增備註',
              onSelect: () => {
                setNoteOpen(true)
                // 備註列已經開著時 noteOpen 不會變，上面的 effect 不會跑，
                // 所以這裡自己再把焦點送過去一次
                requestAnimationFrame(() => noteRef.current?.focus())
              },
            },
            { label: '刪除地點', danger: true, onSelect: () => void removePlace() },
          ]}
        />
      }
    >
      <ExpenseFold
        label={`${attached.length} 筆花費`}
        totalCents={attachedTotal}
        items={attached.map((expense) => ({
          id: expense.id,
          title: expense.title,
          amountCents: expense.amount_cents,
        }))}
        open={expensesOpen}
        onOpenChange={setExpensesOpen}
        renderItemExtra={(item) => (
          // 不彈確認對話框：花費是葉節點、金額就在旁邊、重記很便宜
          <Button
            variant="danger"
            className="px-0 text-sm"
            aria-label={`刪除花費 ${item.title}`}
            disabled={deleteExpense.isPending}
            onClick={() => deleteExpense.mutate(item.id)}
          >
            ×
          </Button>
        )}
        footer={
          !recording && (
            <button
              type="button"
              onClick={startRecording}
              className="min-h-11 text-sm text-accent hover:underline"
            >
              ＋ 記一筆
            </button>
          )
        }
      />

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
