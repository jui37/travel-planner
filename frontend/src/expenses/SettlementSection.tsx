import { formatCents } from '../lib/money'
import { useSettlement, type Member } from './useExpenses'

export function SettlementSection({ tripId, members }: { tripId: number; members: Member[] }) {
  const { data: settlement, isPending } = useSettlement(tripId)
  const nameOf = (id: number) => members.find((m) => m.id === id)?.name ?? '（已刪除）'

  if (isPending || !settlement) return <p className="text-ink-soft">計算中…</p>

  return (
    <section className="mb-12">
      <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
        結算
      </h2>

      <ul className="mb-6">
        {settlement.balances.map((b) => (
          <li
            key={b.member_id}
            className="flex items-baseline justify-between border-b border-rule py-2"
          >
            <span>{b.name}</span>
            <span className={b.net_cents < 0 ? 'text-accent' : 'text-ink-soft'}>
              {b.net_cents === 0
                ? '已結清'
                : b.net_cents > 0
                  ? `應收 ${formatCents(b.net_cents)} 元`
                  : `應付 ${formatCents(-b.net_cents)} 元`}
            </span>
          </li>
        ))}
      </ul>

      {settlement.transfers.length > 0 && (
        <>
          <p className="mb-2 text-xs tracking-[0.18em] text-ink-faint uppercase">建議轉帳</p>
          <ul className="mb-3">
            {settlement.transfers.map((t, i) => (
              <li key={i} className="py-1 text-sm">
                {nameOf(t.from_member_id)} → {nameOf(t.to_member_id)}：
                {formatCents(t.amount_cents)} 元
              </li>
            ))}
          </ul>
          {/* 誠實命名：貪婪法不保證最少轉帳（spec §2）。
              宣稱最少卻不是，比演算法不夠好更嚴重。 */}
          <p className="text-xs text-ink-soft">
            這是一組可行的結算方式，不保證是轉帳次數最少的組合。
          </p>
        </>
      )}
    </section>
  )
}
