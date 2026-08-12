import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, api, unwrap } from '../api/client'
import { resetIdentity } from '../lib/queryClient'
import { AuthLayout } from '../ui/AuthLayout'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import type { User } from './useMe'

export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: () => unwrap<User>(api.POST('/api/auth/login', { body: { email, password } })),
    onSuccess: (user) => {
      // 換人登入＝快取邊界，前一個帳號的資料必須清掉
      resetIdentity(user)
      void navigate('/trips', { replace: true })
    },
  })

  return (
    <AuthLayout title="登入">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          login.mutate()
        }}
      >
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="密碼"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {login.error && (
          <p role="alert" className="mb-4 text-sm text-accent">
            {loginMessage(login.error)}
          </p>
        )}
        <Button type="submit" disabled={login.isPending} className="w-full">
          {login.isPending ? '登入中…' : '登入'}
        </Button>
      </form>
      <p className="mt-8 text-sm text-ink-soft">
        還沒有帳號？
        <Link to="/register" className="ml-1 text-accent underline underline-offset-4">
          註冊
        </Link>
      </p>
    </AuthLayout>
  )
}

/** 後端刻意用模糊訊息避免帳號枚舉，前端照樣不區分帳號是否存在。 */
function loginMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return '帳號或密碼錯誤'
    if (error.status === 429) return '嘗試次數過多，請稍後再試'
  }
  return '登入失敗，請稍後再試'
}
