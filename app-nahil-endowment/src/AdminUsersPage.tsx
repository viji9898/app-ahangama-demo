import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { type AdminRole, useAdmin } from './AdminContext'
import './AdminPortal.css'

type AdminStatus = 'active' | 'disabled'

interface ManagedAdmin {
  id: string
  email: string
  role: AdminRole
  status: AdminStatus
  isProtected: boolean
  googleLinked: boolean
  totpEnrolledAt: string | null
  lastSignedInAt: string | null
  createdAt: string
  updatedAt: string
  isCurrentUser: boolean
}

interface UsersResponse {
  users?: ManagedAdmin[]
  user?: ManagedAdmin
  error?: { message?: string }
}

const ROLE_LABELS: Record<AdminRole, string> = {
  admin_officer: 'Admin Officer',
  screening_reviewer: 'Screening Reviewer',
  super_admin: 'Super Admin',
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Never'
  }
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function AdminUsersPage() {
  const { user: currentUser } = useAdmin()
  const [users, setUsers] = useState<ManagedAdmin[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AdminRole>('screening_reviewer')
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [changingUserId, setChangingUserId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.title = 'Administrator Access | NWEF Admin'
    if (currentUser.role !== 'super_admin') {
      return
    }

    const controller = new AbortController()
    const loadUsers = async () => {
      try {
        const response = await fetch('/api/admin/users', {
          credentials: 'include',
          signal: controller.signal,
        })
        const body = (await response.json()) as UsersResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.users) {
          setError(
            body.error?.message || 'Administrator access could not be loaded.',
          )
          return
        }
        setUsers(body.users)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError('Administrator access could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }
    void loadUsers()
    return () => controller.abort()
  }, [currentUser.role])

  if (currentUser.role !== 'super_admin') {
    return <Navigate to="/admin/applications" replace />
  }

  const createUser = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsCreating(true)
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), role }),
      })
      const body = (await response.json()) as UsersResponse
      if (!response.ok || !body.user) {
        setError(body.error?.message || 'The administrator could not be added.')
        return
      }
      setUsers((current) => [...current, body.user!])
      setEmail('')
      setRole('screening_reviewer')
      setNotice(`${body.user.email} can now sign in with Google.`)
    } catch {
      setError('The administrator could not be added.')
    } finally {
      setIsCreating(false)
    }
  }

  const changeUser = async (
    managedUser: ManagedAdmin,
    change:
      | { action: 'set-role'; role: AdminRole }
      | { action: 'set-status'; status: AdminStatus },
  ) => {
    setError('')
    setNotice('')
    setChangingUserId(managedUser.id)
    try {
      const response = await fetch(`/api/admin/users/${managedUser.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(change),
      })
      const body = (await response.json()) as UsersResponse
      if (!response.ok || !body.user) {
        setError(
          body.error?.message || 'The administrator access could not be changed.',
        )
        return
      }
      setUsers((current) =>
        current.map((item) => (item.id === body.user!.id ? body.user! : item)),
      )
      setNotice(
        change.action === 'set-role'
          ? `${body.user.email} is now ${ROLE_LABELS[body.user.role]}. Their existing sessions were revoked.`
          : change.status === 'disabled'
            ? `${body.user.email} no longer has administrator access.`
            : `${body.user.email} can access the administrator portal again.`,
      )
    } catch {
      setError('The administrator access could not be changed.')
    } finally {
      setChangingUserId('')
    }
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="admin-brand" to="/admin/applications">
          <span className="brand-mark">NW</span>
          <div>
            <strong>NWEF Administration</strong>
            <small>Access management</small>
          </div>
        </Link>
        <Link className="admin-back-link" to="/admin/applications">
          ← Application queue
        </Link>
      </header>

      <section className="admin-queue-heading">
        <div>
          <p className="eyebrow">Super Admin</p>
          <h1>Administrator access.</h1>
          <p>Add administrators, assign one role, and remove access.</p>
        </div>
        <span className="admin-total">
          <strong>{users.filter((user) => user.status === 'active').length}</strong>
          <small>Active administrators</small>
        </span>
      </section>

      <section className="admin-user-management">
        <form className="admin-create-user" onSubmit={createUser}>
          <div>
            <p className="eyebrow">Add administrator</p>
            <h2>Approve a Google account.</h2>
            <p>
              The email must match the administrator’s verified Google account.
            </p>
          </div>
          <label>
            <span>Email address</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              required
            />
          </label>
          <label>
            <span>Role</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as AdminRole)}
            >
              <option value="screening_reviewer">Screening Reviewer</option>
              <option value="admin_officer">Admin Officer</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </label>
          <button type="submit" disabled={isCreating}>
            {isCreating ? 'Adding…' : 'Add administrator'}
          </button>
        </form>

        {error ? (
          <p className="admin-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="admin-notice" role="status">
            {notice}
          </p>
        ) : null}

        {isLoading ? (
          <p className="admin-message">Loading administrators…</p>
        ) : (
          <div className="admin-user-list">
            {users.map((managedUser) => {
              const isChanging = changingUserId === managedUser.id
              return (
                <article
                  key={managedUser.id}
                  className={
                    managedUser.status === 'disabled' ? 'is-disabled' : ''
                  }
                >
                  <div className="admin-user-summary">
                    <span>
                      <strong>{managedUser.email}</strong>
                      {managedUser.isCurrentUser ? <small>You</small> : null}
                    </span>
                    <span
                      className={`admin-access-status ${managedUser.status}`}
                    >
                      {managedUser.status}
                    </span>
                  </div>

                  <div className="admin-user-security">
                    <span>
                      <small>Google identity</small>
                      <strong>
                        {managedUser.googleLinked ? 'Linked' : 'Not linked yet'}
                      </strong>
                    </span>
                    <span>
                      <small>Login security</small>
                      <strong>
                        {managedUser.role === 'super_admin'
                          ? managedUser.totpEnrolledAt
                            ? 'Google + TOTP'
                            : 'TOTP setup required'
                          : 'Google only'}
                      </strong>
                    </span>
                    <span>
                      <small>Last sign-in</small>
                      <strong>{formatDate(managedUser.lastSignedInAt)}</strong>
                    </span>
                  </div>

                  <div className="admin-user-actions">
                    <label>
                      <span>Assigned role</span>
                      <select
                        value={managedUser.role}
                        disabled={
                          managedUser.isCurrentUser ||
                          managedUser.isProtected ||
                          isChanging
                        }
                        onChange={(event) => {
                          const nextRole = event.target.value as AdminRole
                          if (
                            window.confirm(
                              `Change ${managedUser.email} to ${ROLE_LABELS[nextRole]}? Their existing sessions will end.`,
                            )
                          ) {
                            void changeUser(managedUser, {
                              action: 'set-role',
                              role: nextRole,
                            })
                          }
                        }}
                      >
                        <option value="screening_reviewer">
                          Screening Reviewer
                        </option>
                        <option value="admin_officer">Admin Officer</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={
                        managedUser.isCurrentUser ||
                        managedUser.isProtected ||
                        isChanging
                      }
                      onClick={() => {
                        const removing = managedUser.status === 'active'
                        if (
                          !removing ||
                          window.confirm(
                            `Remove administrator access for ${managedUser.email}? Their existing sessions will end immediately.`,
                          )
                        ) {
                          void changeUser(managedUser, {
                            action: 'set-status',
                            status: removing ? 'disabled' : 'active',
                          })
                        }
                      }}
                    >
                      {isChanging
                        ? 'Updating…'
                        : managedUser.status === 'active'
                          ? 'Remove access'
                          : 'Restore access'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default AdminUsersPage
