import { useMutation } from '@tanstack/react-query'
import { Link, Outlet } from 'react-router'
import { api, unwrap } from '../api/client'
import { useMe } from '../auth/useMe'
import { resetIdentity } from '../lib/queryClient'
import { Button } from './Button'
import { SaveErrorBanner } from './SaveErrorBanner'
import { SaveStatus } from './SaveStatus'

export function AppShell() {
  const { data: me } = useMe()

  const logout = useMutation({
    mutationFn: () => unwrap<void>(api.POST('/api/auth/logout')),
    // 用 onSettled 而非 onSuccess：就算登出請求失敗（例如 session 早就過期而回 401），
    // 本地也必須清乾淨，不能讓使用者停在一個看似登入的畫面。
    onSettled: () => resetIdentity(null),
  })

  return (
    <div className="mx-auto max-w-[44rem] px-6 py-10">
      <header className="mb-12 flex items-baseline justify-between border-b border-rule pb-4">
        <Link to="/trips" className="text-xs tracking-[0.18em] text-ink-faint uppercase">
          Travel Planner
        </Link>
        <div className="flex items-baseline gap-4">
          <SaveStatus />
          <span className="text-sm text-ink-soft">{me?.display_name}</span>
          <Button
            variant="ghost"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
            className="px-0 text-sm"
          >
            登出
          </Button>
        </div>
      </header>
      <SaveErrorBanner />
      <Outlet />
    </div>
  )
}
