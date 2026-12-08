import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { AdminContext, AdminUser } from './AdminContext'
import './AdminPortal.css'

interface SessionResponse {
  authenticated: boolean
  user?: AdminUser
}

function AdminRoute() {
  const [session, setSession] = useState<SessionResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const controller = new AbortController()
    const loadSession = async () => {
      try {
        const response = await fetch('/api/admin/auth/session', {
          credentials: 'include',
          signal: controller.signal,
        })
        if (!response.ok) {
          setFailed(true)
          return
        }
        setSession((await response.json()) as SessionResponse)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setFailed(true)
        }
      }
    }
    void loadSession()
    return () => controller.abort()
  }, [])

  if (failed) {
    return (
      <main className="admin-state-page">
        <p className="eyebrow">Administrator portal</p>
        <h1>We could not verify your session.</h1>
        <button type="button" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </main>
    )
  }

  if (!session) {
    return (
      <main className="admin-loading" aria-live="polite">
        <span />
        <p>Checking your administrator session…</p>
      </main>
    )
  }

  if (!session.authenticated || !session.user) {
    return (
      <Navigate
        to="/admin/sign-in"
        replace
        state={{ from: location.pathname }}
      />
    )
  }

  return <Outlet context={{ user: session.user } satisfies AdminContext} />
}

export default AdminRoute
