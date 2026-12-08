import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApplicant } from './ApplicantContext'
import './ApplicantPortal.css'

interface ApplicationSummary {
  id: string
  stream: 'A' | 'B'
  status: 'draft' | 'submitted'
  currentStep: string
  completionPercentage: number
  applicationNumber: string | null
  childName: string | null
  intake: {
    name: string
    year: number
  }
  updatedAt: string
}

function formatUpdatedAt(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function ApplicantDashboardPage() {
  const { user } = useApplicant()
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    document.title = 'Your Applications | NWEF'
    const controller = new AbortController()

    const loadApplications = async () => {
      try {
        const response = await fetch('/api/applications', {
          credentials: 'include',
          signal: controller.signal,
        })
        if (!response.ok) {
          setError('Your applications could not be loaded. Please try again.')
          return
        }
        const body = (await response.json()) as {
          applications: ApplicationSummary[]
        }
        if (controller.signal.aborted) {
          return
        }
        setApplications(body.applications)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError('Your applications could not be loaded. Please try again.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadApplications()
    return () => controller.abort()
  }, [])

  const signOut = async () => {
    const response = await fetch('/api/auth/sign-out', {
      method: 'POST',
      credentials: 'include',
    })
    if (response.ok) {
      navigate('/apply/sign-in', { replace: true })
    } else {
      setError('You could not be signed out. Please try again.')
    }
  }

  return (
    <main className="portal-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Applicant navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <div>
            <span>{user.email}</span>
            <button type="button" onClick={signOut}>
              Sign out
            </button>
          </div>
        </nav>
      </header>

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Applicant portal</p>
          <h1>Your applications.</h1>
          <p>
            Start a new application, return to a draft, or review your progress.
          </p>
        </div>
        <Link className="portal-primary-link" to="/apply/new">
          Start an application
          <span aria-hidden="true">→</span>
        </Link>
      </section>

      <section className="applications-section" aria-labelledby="applications-heading">
        <div className="applications-heading">
          <h2 id="applications-heading">Current applications</h2>
          <span>{applications.length}</span>
        </div>

        {isLoading ? (
          <p className="dashboard-message">Loading your applications…</p>
        ) : null}

        {error ? (
          <p className="portal-error" role="alert">
            {error}
          </p>
        ) : null}

        {!isLoading && !error && applications.length === 0 ? (
          <div className="empty-applications">
            <span>01</span>
            <div>
              <h3>You have not started an application yet.</h3>
              <p>
                Choose an award stream to create a secure draft. You can save
                your work and return at any time.
              </p>
              <Link to="/apply/new">Choose an award stream →</Link>
            </div>
          </div>
        ) : null}

        {!isLoading && applications.length > 0 ? (
          <div className="application-list">
            {applications.map((application) => (
              <article className="application-summary" key={application.id}>
                <div className="application-stream">
                  <span>Stream {application.stream}</span>
                  <strong>
                    {application.stream === 'A'
                      ? 'Old Trinitian Children’s Support'
                      : 'Sports Scholarship'}
                  </strong>
                </div>
                <div className="application-child">
                  <h3>{application.childName || 'Child details not added'}</h3>
                  <p>
                    {application.intake.name} ·{' '}
                    {application.status === 'submitted'
                      ? 'Submitted'
                      : 'Draft'}{' '}
                    · {application.completionPercentage}% complete
                  </p>
                  <div
                    className="completion-bar"
                    aria-label={`${application.completionPercentage}% complete`}
                  >
                    <span
                      style={{ width: `${application.completionPercentage}%` }}
                    />
                  </div>
                  <small>Last saved {formatUpdatedAt(application.updatedAt)}</small>
                </div>
                <Link
                  to={`/apply/application/${application.id}/${application.currentStep}`}
                >
                  {application.status === 'submitted'
                    ? 'View submission'
                    : 'Continue'}
                  <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  )
}

export default ApplicantDashboardPage
