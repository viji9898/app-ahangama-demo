import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'

interface SubmissionResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft' | 'submitted'
    childName: string
    intake: {
      name: string
      year: number
    }
  }
  readiness?: {
    childComplete: boolean
    guardianComplete: boolean
    siblingsComplete: boolean
    streamComplete: boolean
    documentsUploaded: boolean
    documentsClean: boolean
    readyForDeclaration: boolean
  }
  error?: {
    message?: string
  }
}

function DeclarationPage() {
  const { applicationId } = useParams()
  const endpoint = `/api/applications/${applicationId}/submission`
  const navigate = useNavigate()
  const [application, setApplication] =
    useState<SubmissionResponse['application']>()
  const [readiness, setReadiness] =
    useState<SubmissionResponse['readiness']>()
  const [signerName, setSignerName] = useState('')
  const [informationAccurate, setInformationAccurate] = useState(false)
  const [documentsGenuine, setDocumentsGenuine] = useState(false)
  const [parentGuardianConfirmed, setParentGuardianConfirmed] = useState(false)
  const [dataProcessingConsent, setDataProcessingConsent] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Declaration | NWEF Applications'
    const controller = new AbortController()

    const loadDeclaration = async () => {
      try {
        const response = await fetch(endpoint, {
          credentials: 'include',
          signal: controller.signal,
        })
        const body = (await response.json()) as SubmissionResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application || !body.readiness) {
          setError(
            body.error?.message ||
              'The declaration could not be loaded. Return to your application review.',
          )
          return
        }
        if (body.application.status === 'submitted') {
          navigate(
            `/apply/application/${applicationId}/confirmation`,
            { replace: true },
          )
          return
        }
        setApplication(body.application)
        setReadiness(body.readiness)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError(
            'The declaration could not be loaded. Check your connection and try again.',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadDeclaration()
    return () => controller.abort()
  }, [applicationId, endpoint, navigate])

  const submitApplication = async (event: FormEvent) => {
    event.preventDefault()
    if (!readiness?.readyForDeclaration || isSubmitting) {
      return
    }

    setIsSubmitting(true)
    setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName,
          informationAccurate,
          documentsGenuine,
          dataProcessingConsent,
          parentGuardianConfirmed,
        }),
      })
      const body = (await response.json()) as SubmissionResponse
      if (!response.ok) {
        setReadiness(body.readiness || readiness)
        setError(
          body.error?.message ||
            'The application could not be submitted. Review it and try again.',
        )
        return
      }
      navigate(`/apply/application/${applicationId}/confirmation`, {
        replace: true,
      })
    } catch {
      setError(
        'The application could not be submitted. Check your connection and try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Preparing your declaration…</p>
      </main>
    )
  }

  if (!application || !readiness) {
    return (
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not open the declaration.</h1>
        <p>{error}</p>
        <Link to={`/apply/application/${applicationId}/review`}>
          Return to application review
        </Link>
      </main>
    )
  }

  const declarationComplete =
    informationAccurate &&
    documentsGenuine &&
    dataProcessingConsent &&
    parentGuardianConfirmed &&
    signerName.trim().length >= 2

  return (
    <main className="application-form-page declaration-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Declaration navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <div className="save-indicator idle">
            <span />
            Final declaration
          </div>
        </nav>
      </header>

      <div className="application-form-layout">
        <aside className="form-progress">
          <Link to="/apply/dashboard">← Exit to dashboard</Link>
          <p>Stream {application.stream}</p>
          <h2>
            {application.stream === 'A'
              ? 'Old Trinitian Children’s Support'
              : 'Sports Scholarship'}
          </h2>
          <ol>
            {[
              'Child',
              'Parent or guardian',
              'Stream details',
              'Documents',
              'Review',
            ].map((label) => (
              <li className="complete" key={label}>
                <span>✓</span>
                <div>
                  <strong>{label}</strong>
                  <small>Completed</small>
                </div>
              </li>
            ))}
            <li className="current">
              <span>6</span>
              <div>
                <strong>Declaration</strong>
                <small>Current section</small>
              </div>
            </li>
          </ol>
        </aside>

        <section className="child-form-section" aria-labelledby="declaration-heading">
          <div className="mobile-form-progress">
            <span>Step 6 of 6</span>
            <strong>Declaration and submission</strong>
          </div>
          <p className="eyebrow">Final declaration</p>
          <h1 id="declaration-heading">Confirm and submit.</h1>
          <p className="form-introduction">
            Read each statement carefully. Submission is final and locks this
            application against further changes.
          </p>

          <div className="declaration-summary">
            <span>Application for</span>
            <strong>{application.childName}</strong>
            <small>{application.intake.name}</small>
          </div>

          {!readiness.readyForDeclaration ? (
            <div className="review-readiness">
              <strong>The application is no longer ready</strong>
              <span>
                Return to Review and complete every required section and
                document security scan.
              </span>
            </div>
          ) : null}

          {error ? (
            <p className="portal-error" role="alert">
              {error}
            </p>
          ) : null}

          <form onSubmit={submitApplication}>
            <fieldset className="declaration-checklist">
              <legend>Your confirmations</legend>
              <label><input type="checkbox" required checked={parentGuardianConfirmed} onChange={e => setParentGuardianConfirmed(e.target.checked)} /><span>I confirm that I am the child's parent or legal guardian.</span></label>
              <label>
                <input
                  type="checkbox"
                  checked={informationAccurate}
                  onChange={(event) =>
                    setInformationAccurate(event.target.checked)
                  }
                />
                <span>
                  I declare that the information in this application is true,
                  complete, and accurate to the best of my knowledge.
                </span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={documentsGenuine}
                  onChange={(event) =>
                    setDocumentsGenuine(event.target.checked)
                  }
                />
                <span>
                  I confirm that every supporting document is genuine and
                  relates to this application.
                </span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dataProcessingConsent}
                  onChange={(event) =>
                    setDataProcessingConsent(event.target.checked)
                  }
                />
                <span>
                  I consent to the Fund processing the child’s and guardian’s
                  personal data as described in the <Link to="/privacy" target="_blank" rel="noopener noreferrer">Privacy Notice (opens in a new tab)</Link>.
                </span>
              </label>
            </fieldset>

            <div className="form-field full-width">
              <label htmlFor="signer-name">
                Type your full name <span>Electronic signature</span>
              </label>
              <input
                id="signer-name"
                type="text"
                autoComplete="name"
                maxLength={200}
                value={signerName}
                onChange={(event) => setSignerName(event.target.value)}
                placeholder="Your full legal name"
              />
              <small>
                Typing your name records your declaration, account identity,
                and acceptance time.
              </small>
            </div>

            <div className="submission-warning full-width">
              <strong>Before you submit</strong>
              <p>
                You will not be able to edit this application after
                submission. The Fund may contact you if clarification or
                additional information is required.
              </p>
            </div>

            <div className="form-actions full-width">
              <Link
                className="review-back-link"
                to={`/apply/application/${applicationId}/review`}
              >
                ← Back to review
              </Link>
              <button
                type="submit"
                disabled={
                  !readiness.readyForDeclaration ||
                  !declarationComplete ||
                  isSubmitting
                }
              >
                {isSubmitting ? 'Submitting…' : 'Submit application'}
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  )
}

export default DeclarationPage
