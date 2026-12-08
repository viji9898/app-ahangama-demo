import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'

interface ConfirmationResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft' | 'submitted'
    completionPercentage: number
    applicationNumber: string | null
    submittedAt: string | null
    childName: string
    intake: {
      name: string
      year: number
    }
  }
  declaration?: {
    signerName: string
    version: string
    acceptedAt: string
  } | null
  emailStatus?: 'pending' | 'sent' | 'failed' | null
  error?: {
    message?: string
  }
}

function formatTimestamp(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date(value))
}

function ApplicationConfirmationPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [confirmation, setConfirmation] =
    useState<ConfirmationResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Application Submitted | NWEF'
    const controller = new AbortController()

    const loadConfirmation = async () => {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/submission`,
          {
            credentials: 'include',
            signal: controller.signal,
          },
        )
        const body = (await response.json()) as ConfirmationResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application) {
          setError(
            body.error?.message ||
              'The submission confirmation could not be loaded.',
          )
          return
        }
        if (body.application.status !== 'submitted') {
          navigate(`/apply/application/${applicationId}/declaration`, {
            replace: true,
          })
          return
        }
        setConfirmation(body)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError(
            'The submission confirmation could not be loaded. Check your connection.',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadConfirmation()
    return () => controller.abort()
  }, [applicationId, navigate])

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Loading your submission confirmation…</p>
      </main>
    )
  }

  const application = confirmation?.application
  if (!application?.applicationNumber || !application.submittedAt) {
    return (
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not load this confirmation.</h1>
        <p>{error}</p>
        <Link to="/apply/dashboard">Return to dashboard</Link>
      </main>
    )
  }

  return (
    <main className="confirmation-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Confirmation navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <Link to="/apply/dashboard">Your applications</Link>
        </nav>
      </header>

      <section className="confirmation-content">
        <div className="confirmation-mark" aria-hidden="true">
          ✓
        </div>
        <p className="eyebrow">Submission complete</p>
        <h1>Your application has been received.</h1>
        <p className="confirmation-introduction">
          The application is now locked. Keep the reference number below for
          all future correspondence with the Fund.
        </p>

        <div className="application-number-card">
          <span>Application number</span>
          <strong>{application.applicationNumber}</strong>
        </div>

        <dl className="confirmation-details">
          <div>
            <dt>Applicant</dt>
            <dd>{application.childName}</dd>
          </div>
          <div>
            <dt>Stream</dt>
            <dd>Stream {application.stream}</dd>
          </div>
          <div>
            <dt>Intake</dt>
            <dd>{application.intake.name}</dd>
          </div>
          <div>
            <dt>Submitted</dt>
            <dd>{formatTimestamp(application.submittedAt)}</dd>
          </div>
          <div>
            <dt>Signed by</dt>
            <dd>{confirmation?.declaration?.signerName}</dd>
          </div>
          <div>
            <dt>Confirmation email</dt>
            <dd>
              {confirmation?.emailStatus === 'sent'
                ? 'Sent'
                : confirmation?.emailStatus === 'failed'
                  ? 'Queued for another delivery attempt'
                  : 'Delivery pending'}
            </dd>
          </div>
        </dl>

        {confirmation?.emailStatus === 'failed' ? (
          <p className="confirmation-email-note">
            Your application was submitted successfully. The confirmation
            email could not be delivered immediately, but this does not affect
            your submission.
          </p>
        ) : null}

        <div className="confirmation-actions">
          <Link
            className="portal-primary-link"
            to={`/apply/application/${applicationId}/review`}
          >
            View submitted application
            <span aria-hidden="true">→</span>
          </Link>
          <Link to="/apply/dashboard">Return to dashboard</Link>
        </div>
      </section>
    </main>
  )
}

export default ApplicationConfirmationPage
