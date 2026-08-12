import { Navigate, Outlet } from 'react-router'
import { PageSpinner } from '../ui/Spinner'
import { useMe } from './useMe'

/** 全站唯一決定「要不要導去登入頁」的地方。 */
export function ProtectedRoute() {
  const { data: me, isPending } = useMe()
  if (isPending) return <PageSpinner />
  if (!me) return <Navigate to="/login" replace />
  return <Outlet />
}
