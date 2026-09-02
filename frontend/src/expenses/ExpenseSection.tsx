import { useRef, useState } from 'react'
import { dayLabel } from '../lib/date'
import { formatCents, toCents } from '../lib/money'
import { useTrip } from '../trips/useTrip'
import { AddPanel } from '../ui/AddPanel'
import { Button } from '../ui/Button'
import { useCreateExpense, useDeleteExpense, useExpenseList, type Member } from './useExpenses'

export function ExpenseSection({ tripId, members }: { tripId: number; members: Member[] }) {
  const { data: expenses, isPending } = useExpenseList(tripId)
  const createExpense = useCreateExpense(tripId)
  const deleteExpense = useDeleteExpense(tripId)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState<number | ''>('')
  const [participants, setParticipants] = useState<number[]>([])
  const { data: trip } = useTrip(tripId)
  // 值的形狀是 '' | `day:${id}` | `place:${id}`——用單一字串表達三種歸屬，
  // 因為 <select> 的 value 本來就只能是字串
  const [attachment, setAttachment] = useState('')
  const [adding, setAdding] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  function close() {
    setAdding(false)
    setTitle('')
    setAmount('')
    setParticipants([])
    setAttachment('')
  }

  const nameOf = (id: number) => members.find((m) => m.id === id)?.name ?? '（已刪除）'

  if (isPending || !expenses) return <p className="text-ink-soft">載入中…</p>

  return (
    <section className="mb-12">
      <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
        花費
      </h2>

      <ul className="mb-6">
        {expenses.length === 0 && (
          <li className="py-3 text-sm text-ink-faint">還沒有任何花費。</li>
        )}
        {expenses.map((expense) => (
          <li key={expense.id} className="flex items-start gap-3 border-b border-rule py-3">
            <div className="min-w-0 flex-1">
              <p>{expense.title}</p>
              <p className="text-sm text-ink-soft">
                {formatCents(expense.amount_cents)} 元 · {nameOf(expense.paid_by)} 付 ·{' '}
                {expense.splits.length} 人分攤
              </p>
            </div>
            <Button
              variant="danger"
              className="px-0 text-sm"
              aria-label={`刪除 ${expense.title}`}
              disabled={deleteExpense.isPending}
              onClick={() => deleteExpense.mutate(expense.id)}
            >
              刪除
            </Button>
          </li>
        ))}
      </ul>

      {adding ? (
        <AddPanel onCancel={close}>
          {/* 原本的 border-t border-rule pt-4 拿掉——白底虛線框本身已經是分隔了 */}
          <form
            onSubmit={(e) => {
          e.preventDefault()
          if (paidBy === '' || participants.length === 0) return
          const [kind, id] = attachment.split(':')
          createExpense.mutate(
            {
              title: title.trim(),
              amount_cents: toCents(amount),
              day_id: kind === 'day' ? Number(id) : null,
              place_id: kind === 'place' ? Number(id) : null,
              paid_by: paidBy,
              participant_ids: participants,
            },
            {
              onSuccess: () => {
                setTitle('')
                setAmount('')
                setParticipants([])
                setAttachment('')
                // 成功後不收合，焦點回到第一欄
                titleRef.current?.focus()
              },
            },
          )
        }}
      >
        <div className="mb-4 flex flex-wrap gap-3">
          <input
            ref={titleRef}
            required
            maxLength={120}
            aria-label="花費項目"
            placeholder="項目（例如：晚餐）"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-11 flex-1 border-b border-rule bg-transparent outline-none focus:border-accent"
          />
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            aria-label="金額"
            placeholder="金額"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-11 w-32 border-b border-rule bg-transparent outline-none focus:border-accent"
          />
        </div>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-xs tracking-widest text-ink-soft uppercase">
            歸到哪
          </span>
          <select
            value={attachment}
            onChange={(e) => setAttachment(e.target.value)}
            className="min-h-11 w-full border-b border-rule bg-transparent outline-none focus:border-accent"
          >
            <option value="">不指定（行前／整趟）</option>
            {trip?.days.map((day, index) => (
              <optgroup key={day.id} label={dayLabel(trip.start_date, index + 1)}>
                <option value={`day:${day.id}`}>這一天</option>
                {day.places.map((place) => (
                  <option key={place.id} value={`place:${place.id}`}>
                    {place.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-xs tracking-widest text-ink-soft uppercase">
            誰付的
          </span>
          <select
            required
            value={paidBy}
            onChange={(e) => setPaidBy(Number(e.target.value))}
            className="min-h-11 w-full border-b border-rule bg-transparent outline-none focus:border-accent"
          >
            <option value="">請選擇</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="mb-4">
          <legend className="mb-1.5 text-xs tracking-widest text-ink-soft uppercase">
            誰參與分攤
          </legend>
          <div className="flex flex-wrap gap-4">
            {members.map((m) => (
              <label key={m.id} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={participants.includes(m.id)}
                  onChange={(e) =>
                    setParticipants((prev) =>
                      e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                    )
                  }
                />
                {m.name}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex gap-3">
          <Button type="submit" disabled={createExpense.isPending || participants.length === 0}>
            {createExpense.isPending ? '記錄中…' : '記一筆'}
          </Button>
          <Button type="button" variant="ghost" onClick={close}>
            取消
          </Button>
        </div>
        {createExpense.isError && (
          <p role="alert" className="mt-3 text-sm text-accent">
            記錄失敗，請確認欄位後再試一次
          </p>
        )}
          </form>
        </AddPanel>
      ) : (
        <Button
          variant="ghost"
          className="border border-rule px-4"
          onClick={() => setAdding(true)}
        >
          ＋ 新增花費
        </Button>
      )}
    </section>
  )
}
