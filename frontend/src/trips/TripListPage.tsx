import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { useConfirm } from '../ui/useConfirm'
import { Field } from '../ui/Field'
import { TripListSkeleton } from '../ui/Skeleton'
import { useCreateTrip, useDeleteTrip, useTrips } from './useTrips'

export function TripListPage() {
  const { data: trips, isPending, isError } = useTrips()
  const createTrip = useCreateTrip()
  const deleteTrip = useDeleteTrip()
  const confirm = useConfirm()
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')

  if (isPending) return <TripListSkeleton />
  if (isError) return <p className="text-ink-soft">讀取失敗，請重新整理頁面</p>

  return (
    <>
      <h1 className="mb-10 font-display text-4xl tracking-tight">我的行程</h1>

      {trips.length === 0 ? (
        <EmptyState
          title="還沒有任何行程"
          hint="從下面的表單建立第一個。之後可以按天安排地點、拖拉排序、記帳分帳。"
        />
      ) : (
        <ul className="mb-16">
          {trips.map((trip) => (
            <li key={trip.id} className="flex items-baseline gap-4 border-b border-rule py-5">
              <Link to={`/trips/${trip.id}`} className="flex-1">
                <span className="font-display text-2xl tracking-tight">{trip.title}</span>
                <span className="mt-1 block text-sm text-ink-soft">
                  {trip.start_date ?? '未定日期'} · {trip.day_count} 天 · {trip.place_count} 個地點
                </span>
              </Link>
              <Button
                variant="danger"
                className="px-0 text-sm"
                disabled={deleteTrip.isPending}
                onClick={async () => {
                  const ok = await confirm({
                    title: `刪除「${trip.title}」？`,
                    body: '裡面的天與地點會一起刪除。',
                    confirmLabel: '確定刪除',
                  })
                  if (ok) deleteTrip.mutate(trip.id)
                }}
              >
                刪除
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="border-t border-rule pt-8"
        onSubmit={(e) => {
          e.preventDefault()
          createTrip.mutate(
            { title, start_date: startDate || null },
            {
              onSuccess: () => {
                setTitle('')
                setStartDate('')
              },
            },
          )
        }}
      >
        <p className="mb-5 text-xs tracking-[0.18em] text-ink-faint uppercase">新增行程</p>
        <Field
          label="標題"
          required
          maxLength={120}
          placeholder="京都四日"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Field
          label="起始日"
          type="date"
          hint="可留空。留空時每一天只顯示「Day N」"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        {createTrip.isError && (
          <p role="alert" className="mb-4 text-sm text-accent">
            建立失敗，請再試一次
          </p>
        )}
        <Button type="submit" disabled={createTrip.isPending}>
          {createTrip.isPending ? '建立中…' : '建立行程'}
        </Button>
      </form>
    </>
  )
}
