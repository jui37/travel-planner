import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, api, unwrap } from '../api/client'
import { queryClient } from '../lib/queryClient'
import { AuthLayout } from '../ui/AuthLayout'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import type { User } from './useMe'

export function RegisterPage() {
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const register = useMutation({
    mutationFn: async () => {
      await unwrap<User>(
        api.POST('/api/auth/register', {
          body: { email, password, display_name: displayName },
        }),
      )
      // 註冊端點不發 cookie，接著登入一次才有 session
      return unwrap<User>(api.POST('/api/auth/login', { body: { email, password } }))
    },
    onSuccess: (user) => {
      queryClient.setQueryData(['me'], user)
      void navigate('/trips', { replace: true })
    },
  })

  const emailTaken = register.error instanceof ApiError && register.error.status === 409

  return (
    <AuthLayout title="註冊">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          register.mutate()
        }}
      >
        <Field
          label="顯示名稱"
          required
          maxLength={50}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          error={emailTaken ? '這個 email 已經註冊過了' : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="密碼"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          hint="至少 8 個字元"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {register.error && !emailTaken && (
          <p role="alert" className="mb-4 text-sm text-accent">
            註冊失敗，請確認欄位後再試一次
          </p>
        )}
        <Button type="submit" disabled={register.isPending} className="w-full">
          {register.isPending ? '建立中…' : '建立帳號'}
        </Button>
      </form>
      <p className="mt-8 text-sm text-ink-soft">
        已經有帳號了？
        <Link to="/login" className="ml-1 text-accent underline underline-offset-4">
          登入
        </Link>
      </p>
    </AuthLayout>
  )
}
