import { useEffect, useState } from 'react'
import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom'
import type { ApplicantContext } from './ApplicantContext'
import './ApplicantPortal.css'

interface ApplicantUser {
  email: string
}

interface SessionResponse {
  authenticated: boolean
  user?: ApplicantUser
}

function ApplicantRoute() {
  const [session, setSession] = useState<SessionResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const controller = new AbortController()

    const loadSession = async () => {
      try {
        const response = await fetch('/api/auth/session', {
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
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not verify your session.</h1>
        <p>Check your connection and reload the page to try again.</p>
        <button type="button" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </main>
    )
  }

  if (!session) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Checking your secure session…</p>
      </main>
    )
  }

  if (!session.authenticated || !session.user) {
    return (
      <Navigate
        to="/apply/sign-in"
        replace
        state={{ from: location.pathname + location.search }}
      />
    )
  }

  return <Outlet context={{ user: session.user } satisfies ApplicantContext} />
}

export default ApplicantRoute
