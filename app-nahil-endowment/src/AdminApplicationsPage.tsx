import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAdmin } from './AdminContext'
import './AdminPortal.css'

interface ApplicationSummary {
  id: string
  applicationNumber: string
  stream: 'A' | 'B'
  status: string
  submittedAt: string
  childName: string
  guardianName: string
  intake: {
    name: string
    year: number
  }
}

interface QueueResponse {
  applications?: ApplicationSummary[]
  pagination?: {
    page: number
    pageSize: number
    total: number
  }
  error?: {
    message?: string
  }
}

const ROLE_LABELS = {
  admin_officer: 'Admin Officer',
  screening_reviewer: 'Screening Reviewer',
  super_admin: 'Super Admin',
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function AdminApplicationsPage() {
  const { user } = useAdmin()
  const navigate = useNavigate()
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [total, setTotal] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [stream, setStream] = useState('')
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Submitted Applications | NWEF Admin'
    const controller = new AbortController()
    const loadApplications = async () => {
      setIsLoading(true)
      setError('')
      const parameters = new URLSearchParams({ page: String(page) })
      if (search) {
        parameters.set('search', search)
      }
      if (stream) {
        parameters.set('stream', stream)
      }
      try {
        const response = await fetch(
          `/api/admin/applications?${parameters.toString()}`,
          {
            credentials: 'include',
            signal: controller.signal,
          },
        )
        const body = (await response.json()) as QueueResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.applications || !body.pagination) {
          setError(
            body.error?.message ||
              'Submitted applications could not be loaded.',
          )
          return
        }
        setApplications(body.applications)
        setTotal(body.pagination.total)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError('Submitted applications could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }
    void loadApplications()
    return () => controller.abort()
  }, [page, search, stream])

  const applySearch = (event: FormEvent) => {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  const signOut = async () => {
    const response = await fetch('/api/admin/auth/sign-out', {
      method: 'POST',
      credentials: 'include',
    })
    if (response.ok) {
      navigate('/admin/sign-in', { replace: true })
    } else {
      setError('You could not be signed out. Try again.')
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20))

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="admin-brand" to="/admin/applications">
          <span className="brand-mark">NW</span>
          <div>
            <strong>NWEF Administration</strong>
            <small>Application management</small>
          </div>
        </Link>
        <div className="admin-identity">
          {user.role === 'super_admin' ? (
            <Link className="admin-manage-link" to="/admin/users">
              Manage users
            </Link>
          ) : null}
          <span>
            <strong>{user.email}</strong>
            <small>{ROLE_LABELS[user.role]}</small>
          </span>
          <button type="button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <section className="admin-queue-heading">
        <div>
          <p className="eyebrow">Application intake</p>
          <h1>Submitted applications.</h1>
          <p>Securely review applications received by the Fund.</p>
        </div>
        <span className="admin-total">
          <strong>{total}</strong>
          <small>Total submitted</small>
        </span>
      </section>

      <section className="admin-queue">
        <form className="admin-filters" onSubmit={applySearch}>
          <label>
            <span>Search</span>
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Application number or name"
            />
          </label>
          <label>
            <span>Stream</span>
            <select
              value={stream}
              onChange={(event) => {
                setPage(1)
                setStream(event.target.value)
              }}
            >
              <option value="">All streams</option>
              <option value="A">Stream A</option>
              <option value="B">Stream B</option>
            </select>
          </label>
          <button type="submit">Apply filters</button>
        </form>

        {error ? (
          <p className="admin-error" role="alert">
            {error}
          </p>
        ) : null}
        {isLoading ? <p className="admin-message">Loading applications…</p> : null}
        {!isLoading && !error && applications.length === 0 ? (
          <div className="admin-empty-state">
            <span>00</span>
            <h2>No submitted applications match these filters.</h2>
          </div>
        ) : null}

        {applications.length > 0 ? (
          <div className="admin-application-table">
            <div className="admin-table-header" aria-hidden="true">
              <span>Application</span>
              <span>Applicant</span>
              <span>Stream</span>
              <span>Submitted</span>
              <span />
            </div>
            {applications.map((application) => (
              <article key={application.id}>
                <div>
                  <strong>{application.applicationNumber}</strong>
                  <small>{application.intake.name}</small>
                </div>
                <div>
                  <strong>{application.childName}</strong>
                  <small>{application.guardianName}</small>
                </div>
                <span>Stream {application.stream}</span>
                <time dateTime={application.submittedAt}>
                  {formatDate(application.submittedAt)}
                </time>
                <Link to={`/admin/applications/${application.id}`}>
                  Review <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        ) : null}

        {totalPages > 1 ? (
          <nav className="admin-pagination" aria-label="Application pages">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </nav>
        ) : null}
      </section>
    </main>
  )
}

export default AdminApplicationsPage
