import { useState } from 'react'
import { Link } from 'react-router'
import { toCents } from '../lib/money'
import { AddPanel } from '../ui/AddPanel'
import { Button } from '../ui/Button'
import { useCreateExpense, useMembers } from './useExpenses'

/**
 * 在行程頁裡直接記一筆花費。
 *
 * 這個表單**沒有「歸到哪」的選單**——歸屬由入口位置決定：從地點按進來就是
 * place_id，從某一天按進來就是 day_id，從「未指定花費」頁籤按進來就是兩者皆空
 * （attach 傳 null）。少一個要做的決定。
 * 「分帳」頁籤的表單才需要選單，因為在那裡沒有位置可以推斷。
 */
export function QuickExpenseForm({
  tripId,
  attach,
  onDone,
}: {
  tripId: number
  attach: { dayId: number } | { placeId: number } | null
  onDone: () => void
}) {
  const { data: members } = useMembers(tripId)
  const createExpense = useCreateExpense(tripId)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState<number | ''>('')
  const [participants, setParticipants] = useState<number[]>([])

  if (!members) return null

  // 沒有成員時**不隱藏入口**——隱藏會讓人以為功能不存在。
  // 明說缺什麼並給一條路過去
  if (members.length === 0) {
    return (
      <AddPanel onCancel={onDone}>
        <p className="text-sm text-ink-soft">
          先新增同行成員才能記帳。
          <Link
            to={`/trips/${tripId}?tab=split`}
            className="ml-2 text-accent underline underline-offset-4"
          >
            去分帳頁籤
          </Link>
        </p>
      </AddPanel>
    )
  }

  return (
    <AddPanel onCancel={onDone}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (paidBy === '' || participants.length === 0) return
          createExpense.mutate(
            {
              title: title.trim(),
              amount_cents: toCents(amount),
              day_id: attach && 'dayId' in attach ? attach.dayId : null,
              place_id: attach && 'placeId' in attach ? attach.placeId : null,
              paid_by: paidBy,
              participant_ids: participants,
            },
            { onSuccess: onDone },
          )
        }}
      >
        <div className="mb-3 flex flex-wrap gap-3">
          <input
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
            className="min-h-11 w-28 border-b border-rule bg-transparent outline-none focus:border-accent"
          />
        </div>

        <label className="mb-3 block">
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
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="mb-3">
          <legend className="mb-1.5 text-xs tracking-widest text-ink-soft uppercase">
            誰參與分攤
          </legend>
          <div className="flex flex-wrap gap-4">
            {members.map((member) => (
              <label key={member.id} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={participants.includes(member.id)}
                  onChange={(e) =>
                    setParticipants((prev) =>
                      e.target.checked
                        ? [...prev, member.id]
                        : prev.filter((id) => id !== member.id),
                    )
                  }
                />
                {member.name}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex gap-3">
          <Button type="submit" disabled={createExpense.isPending || participants.length === 0}>
            {createExpense.isPending ? '記錄中…' : '記一筆'}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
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
  )
}
