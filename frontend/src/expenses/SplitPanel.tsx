import { EmptyState } from '../ui/EmptyState'
import { PageSpinner } from '../ui/Spinner'
import { ExpenseSection } from './ExpenseSection'
import { MemberSection } from './MemberSection'
import { SettlementSection } from './SettlementSection'
import { useMembers } from './useExpenses'

/**
 * 成員、所有花費、結算——原本是獨立的「記帳分帳」頁，現在是行程頁的一個頁籤。
 * 內容原樣搬過來，沒有重新設計。
 */
export function SplitPanel({ tripId }: { tripId: number }) {
  const { data: members, isPending } = useMembers(tripId)

  if (isPending || !members) return <PageSpinner />

  return (
    <>
      <MemberSection tripId={tripId} />
      {members.length === 0 ? (
        <EmptyState title="還沒有同行成員" hint="先新增成員，才能開始記帳與分帳。" />
      ) : (
        <>
          <ExpenseSection tripId={tripId} members={members} />
          <SettlementSection tripId={tripId} members={members} />
        </>
      )}
    </>
  )
}
