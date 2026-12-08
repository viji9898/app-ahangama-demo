import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import './ApplicantPortal.css'

type Stream = 'A' | 'B'

interface CreateApplicationResponse {
  application?: {
    id: string
  }
  error?: {
    message?: string
  }
}

function NewApplicationPage() {
  const [params] = useSearchParams()
  const selected = params.get('stream')
  const [stream, setStream] = useState<Stream | null>(selected === 'A' || selected === 'B' ? selected : null)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const createApplication = async () => {
    if (!stream) {
      setError('Choose an award stream to continue.')
      return
    }

    setError('')
    setIsCreating(true)
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stream }),
      })
      const body = (await response.json()) as CreateApplicationResponse
      if (!response.ok || !body.application) {
        setError(
          body.error?.message ||
            'The application could not be created. Please try again.',
        )
        return
      }
      navigate(`/apply/application/${body.application.id}/child`)
    } catch {
      setError('The application service could not be reached. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <main className="new-application-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="New application navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <Link className="portal-exit-link" to="/apply/dashboard">
            Exit to dashboard
          </Link>
        </nav>
      </header>

      <section className="new-application-content">
        <div className="new-application-heading">
          <p className="eyebrow">New application</p>
          <h1>Choose the award stream.</h1>
          <p>
            Select the stream that best matches the reason for applying. The
            Trust will confirm eligibility during screening.
          </p>
        </div>

        <fieldset className="stream-choice">
          <legend className="visually-hidden">Award stream</legend>
          <label className={stream === 'A' ? 'selected' : ''}>
            <input
              type="radio"
              name="stream"
              value="A"
              checked={stream === 'A'}
              onChange={() => setStream('A')}
            />
            <span>Stream A</span>
            <h2>Fee Assistance for Children of Old Trinitians</h2>
            <p>
              For a child whose parent or guardian is an Old Trinitian.
            </p>
          </label>
          <label className={stream === 'B' ? 'selected' : ''}>
            <input
              type="radio"
              name="stream"
              value="B"
              checked={stream === 'B'}
              onChange={() => setStream('B')}
            />
            <span>Stream B</span>
            <h2>Sports Scholarship</h2>
            <p>
              For current students and new entrants with exceptional sporting ability.
            </p>
          </label>
        </fieldset>

        {error ? (
          <p className="portal-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="new-application-actions">
          <Link to="/apply/dashboard">Cancel</Link>
          <button
            type="button"
            disabled={!stream || isCreating}
            onClick={createApplication}
          >
            {isCreating ? 'Creating draft…' : 'Create draft application'}
            {!isCreating ? <span aria-hidden="true">→</span> : null}
          </button>
        </div>
      </section>
    </main>
  )
}

export default NewApplicationPage
