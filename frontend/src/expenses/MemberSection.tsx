import { useState } from 'react'
import { ApiError } from '../api/client'
import { Button } from '../ui/Button'
import { useCreateMember, useDeleteMember, useMembers } from './useExpenses'

export function MemberSection({ tripId }: { tripId: number }) {
  const { data: members, isPending } = useMembers(tripId)
  const createMember = useCreateMember(tripId)
  const deleteMember = useDeleteMember(tripId)
  const [name, setName] = useState('')

  // 後端在成員有金錢記錄時回 409（資料庫層是 CASCADE，擋不住，見 models.py）
  const blocked = deleteMember.error instanceof ApiError && deleteMember.error.status === 409

  if (isPending || !members) return <p className="text-ink-soft">載入中…</p>

  return (
    <section className="mb-12">
      <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
        同行成員
      </h2>

      <ul className="mb-4">
        {members.map((member) => (
          <li key={member.id} className="flex items-center gap-3 border-b border-rule py-3">
            <span className="flex-1">{member.name}</span>
            <Button
              variant="ghost"
              className="px-0 text-sm"
              aria-label={`刪除 ${member.name}`}
              disabled={deleteMember.isPending}
              onClick={() => deleteMember.mutate(member.id)}
            >
              刪除
            </Button>
          </li>
        ))}
      </ul>

      {blocked && (
        <p role="alert" className="mb-4 text-sm text-accent">
          {(deleteMember.error as ApiError).message}
        </p>
      )}

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          createMember.mutate(name.trim(), { onSuccess: () => setName('') })
        }}
      >
        <input
          required
          maxLength={50}
          aria-label="新增成員名稱"
          placeholder="成員名稱"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-11 flex-1 border-b border-rule bg-transparent outline-none focus:border-accent"
        />
        <Button type="submit" variant="ghost" disabled={createMember.isPending}>
          ＋ 新增成員
        </Button>
      </form>
    </section>
  )
}
