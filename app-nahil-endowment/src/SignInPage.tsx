import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import './SignInPage.css'

interface ApiError {
  error?: {
    message?: string
  }
}

type SignInStep = 'email' | 'code' | 'success'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function postJson(path: string, body: unknown): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function responseError(response: Response): Promise<string> {
  const fallback = 'Something went wrong. Please try again.'
  const body = (await response.json().catch(() => null)) as ApiError | null
  return body?.error?.message || fallback
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

function SignInPage() {
  const location = useLocation()
  const from = location.state?.from
  const destination = typeof from === 'string' && /^\/apply\/new\?stream=[AB]$/.test(from) ? from : '/apply/dashboard'
  const [step, setStep] = useState<SignInStep>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const codeInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Sign In | NWEF Applications'

    return () => {
      document.title = previousTitle
    }
  }, [])

  useEffect(() => {
    headingRef.current?.focus()
    if (step === 'code') {
      codeInputRef.current?.focus()
    }
  }, [step])

  const requestCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setNotice('')

    const normalizedEmail = email.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('Enter a valid email address.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await postJson('/api/auth/request-code', {
        email: normalizedEmail,
      })
      if (!response.ok) {
        setError(await responseError(response))
        return
      }
      setEmail(normalizedEmail)
      setStep('code')
    } catch {
      setError('The sign-in service could not be reached. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!/^\d{6}$/.test(code)) {
      setError('Enter the six-digit code from your email.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await postJson('/api/auth/verify-code', { email, code })
      if (!response.ok) {
        setError(await responseError(response))
        return
      }
      setStep('success')
    } catch {
      setError('The sign-in service could not be reached. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const requestAnotherCode = async () => {
    setCode('')
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      const response = await postJson('/api/auth/request-code', { email })
      if (!response.ok) {
        setError(await responseError(response))
        return
      }
      setNotice('A new six-digit code has been sent.')
    } catch {
      setError('A new code could not be requested. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="sign-in-page">
      <header className="sign-in-header">
        <nav className="sign-in-nav" aria-label="Sign-in navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <Link className="exit-check" to="/apply">
            Exit sign-in
          </Link>
        </nav>
      </header>

      <section className="sign-in-layout" aria-live="polite">
        <div className="sign-in-context">
          <p className="eyebrow">NWEF application portal</p>
          <h2>No password to remember.</h2>
          <p>
            We use a one-time email code to keep access simple and secure. Your
            code expires after 10 minutes and can only be used once. After
            signing in, this device stays signed in for up to 24 hours unless
            you sign out.
          </p>
          <div className="sign-in-assurance">
            <strong>Your privacy matters</strong>
            <span>
              Your email is used to secure your application and send important
              application updates.
            </span>
          </div>
        </div>

        <div className="sign-in-card">
          {step === 'email' ? (
            <>
              <p className="sign-in-step">Step 1 of 2</p>
              <h1 ref={headingRef} tabIndex={-1}>
                Sign in or create your account.
              </h1>
              <p className="sign-in-description">
                Enter the email address you want to use for your applications.
              </p>
              <form onSubmit={requestCode} noValidate>
                <label htmlFor="sign-in-email">Email address</label>
                <input
                  id="sign-in-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  aria-describedby={error ? 'sign-in-error' : undefined}
                  aria-invalid={Boolean(error)}
                />
                {error ? (
                  <p className="form-error" id="sign-in-error" role="alert">
                    {error}
                  </p>
                ) : null}
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Sending code…' : 'Email me a code'}
                  {!isSubmitting ? <ArrowIcon /> : null}
                </button>
              </form>
            </>
          ) : null}

          {step === 'code' ? (
            <>
              <p className="sign-in-step">Step 2 of 2</p>
              <h1 ref={headingRef} tabIndex={-1}>
                Check your email.
              </h1>
              <p className="sign-in-description">
                Enter the six-digit code sent to <strong>{email}</strong>.
              </p>
              <form onSubmit={verifyCode} noValidate>
                <label htmlFor="sign-in-code">Six-digit code</label>
                <input
                  className="code-input"
                  id="sign-in-code"
                  ref={codeInputRef}
                  type="text"
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  aria-describedby={error ? 'sign-in-error' : 'code-help'}
                  aria-invalid={Boolean(error)}
                />
                <p className="field-help" id="code-help">
                  The code expires 10 minutes after it is sent.
                </p>
                {notice ? (
                  <p className="form-notice" role="status">
                    {notice}
                  </p>
                ) : null}
                {error ? (
                  <p className="form-error" id="sign-in-error" role="alert">
                    {error}
                  </p>
                ) : null}
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Checking code…' : 'Continue securely'}
                  {!isSubmitting ? <ArrowIcon /> : null}
                </button>
              </form>
              <div className="code-actions">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={requestAnotherCode}
                >
                  Send another code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCode('')
                    setError('')
                    setNotice('')
                    setStep('email')
                  }}
                >
                  Use a different email
                </button>
              </div>
            </>
          ) : null}

          {step === 'success' ? (
            <div className="sign-in-success">
              <span aria-hidden="true">✓</span>
              <p className="sign-in-step">Signed in</p>
              <h1 ref={headingRef} tabIndex={-1}>
                You’re ready to continue.
              </h1>
              <p className="sign-in-description">
                Your account is secure. Continue to your applicant dashboard.
              </p>
              <Link to={destination}>
                Go to your dashboard
                <ArrowIcon />
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export default SignInPage
