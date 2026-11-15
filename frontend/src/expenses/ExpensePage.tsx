import { Link, useParams } from 'react-router'
import { SplitPanel } from './SplitPanel'

export function ExpensePage() {
  const { tripId: param } = useParams()
  const tripId = Number(param)
  const validId = Number.isInteger(tripId) && tripId > 0

  if (!validId) return <p className="text-ink-soft">找不到這個行程</p>

  return (
    <>
      <h1 className="mb-10 font-display text-4xl tracking-tight">記帳分帳</h1>
      <SplitPanel tripId={tripId} />
      <p className="mt-14 border-t border-rule pt-6 text-sm">
        <Link to={`/trips/${tripId}`} className="text-ink-soft hover:text-ink">
          ← 回到行程
        </Link>
      </p>
    </>
  )
}
