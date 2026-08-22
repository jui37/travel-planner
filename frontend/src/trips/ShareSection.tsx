import { useState } from 'react'
import { Button } from '../ui/Button'
import type { TripDetail } from './useTrip'
import { useCreateShare, useRevokeShare } from './useTrip'

export function ShareSection({ trip }: { trip: TripDetail }) {
  const createShare = useCreateShare(trip.id)
  const revokeShare = useRevokeShare(trip.id)
  const [copied, setCopied] = useState(false)

  if (!trip.share_slug) {
    return (
      <div className="mt-6 border-t border-rule pt-4">
        <Button
          variant="ghost"
          className="border border-rule px-4"
          disabled={createShare.isPending}
          onClick={() => createShare.mutate()}
        >
          建立分享連結
        </Button>
        <p className="mt-2 text-xs text-ink-soft">
          任何拿到連結的人都能看到這份行程，不需要登入。
        </p>
      </div>
    )
  }

  const url = `${window.location.origin}/shared/${trip.share_slug}`

  return (
    <div className="mt-6 border-t border-rule pt-4">
      <p className="mb-2 text-xs tracking-[0.18em] text-ink-faint uppercase">分享連結</p>
      <p className="mb-3 font-mono text-sm break-all text-ink-soft">{url}</p>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="ghost"
          className="border border-rule px-4"
          onClick={() => {
            void navigator.clipboard.writeText(url)
            setCopied(true)
          }}
        >
          {copied ? '已複製' : '複製'}
        </Button>
        <Button
          variant="ghost"
          className="px-0 text-sm"
          disabled={revokeShare.isPending}
          onClick={() => {
            // 不可逆的操作配上輕描淡寫的文案，就是在設計陷阱
            if (
              confirm(
                '停止分享後，現有的連結會永久失效。\n之後再開啟分享會產生一個全新的連結，舊連結不會恢復。\n\n確定要停止分享嗎？',
              )
            ) {
              revokeShare.mutate()
              setCopied(false)
            }
          }}
        >
          停止分享
        </Button>
      </div>
    </div>
  )
}
