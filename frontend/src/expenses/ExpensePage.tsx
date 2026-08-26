import { Link, useParams } from 'react-router'
import { EmptyState } from '../ui/EmptyState'
import { PageSpinner } from '../ui/Spinner'
import { ExpenseSection } from './ExpenseSection'
import { MemberSection } from './MemberSection'
import { SettlementSection } from './SettlementSection'
import { useMembers } from './useExpenses'

export function ExpensePage() {
  const { tripId: param } = useParams()
  const tripId = Number(param)
  const validId = Number.isInteger(tripId) && tripId > 0
  const { data: members, isPending } = useMembers(tripId)

  if (!validId) return <p className="text-ink-soft">找不到這個行程</p>
  if (isPending || !members) return <PageSpinner />

  return (
    <>
      <h1 className="mb-10 font-display text-4xl tracking-tight">記帳分帳</h1>
      <MemberSection tripId={tripId} />
      {members.length === 0 ? (
        <EmptyState title="還沒有同行成員" hint="先新增成員，才能開始記帳與分帳。" />
      ) : (
        <>
          <ExpenseSection tripId={tripId} members={members} />
          <SettlementSection tripId={tripId} members={members} />
        </>
      )}
      <p className="mt-14 border-t border-rule pt-6 text-sm">
        <Link to={`/trips/${tripId}`} className="text-ink-soft hover:text-ink">
          ← 回到行程
        </Link>
      </p>
    </>
  )
}
