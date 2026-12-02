import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './AdminPortal.css'

type Step = 'google' | 'enrollment' | 'totp' | 'recovery'

interface ApiResponse {
  googleClientId?: string
  authenticated?: boolean
  requiresTotpEnrollment?: boolean
  qrCodeDataUrl?: string
  manualKey?: string
  account?: string
  recoveryCodes?: string[]
  error?: {
    message?: string
  }
}

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function AdminSignInPage() {
  const navigate = useNavigate()
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<Step>('google')
  const [enrollment, setEnrollment] = useState<{
    qrCodeDataUrl: string
    manualKey: string
    account: string
  } | null>(null)
  const [code, setCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Administrator Sign In | NWEF'
    let cancelled = false

    const initializeGoogle = async () => {
      try {
        const configResponse = await fetch('/api/admin/auth/config')
        const config = (await configResponse.json()) as ApiResponse
        if (!configResponse.ok || !config.googleClientId) {
          throw new Error('Google Identity is not configured.')
        }

        if (!window.google) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>(
              'script[data-google-identity]',
            )
            if (existing) {
              existing.addEventListener('load', () => resolve(), {
                once: true,
              })
              existing.addEventListener('error', () => reject(), {
                once: true,
              })
              return
            }
            const script = document.createElement('script')
            script.src = 'https://accounts.google.com/gsi/client'
            script.async = true
            script.defer = true
            script.dataset.googleIdentity = 'true'
            script.onload = () => resolve()
            script.onerror = () => reject()
            document.head.append(script)
          })
        }
        if (cancelled || !window.google || !googleButtonRef.current) {
          return
        }

        window.google.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: async ({ credential }) => {
            setError('')
            setIsSubmitting(true)
            try {
              const response = await post('/api/admin/auth/google', {
                credential,
              })
              const body = (await response.json()) as ApiResponse
              if (!response.ok) {
                setError(
                  body.error?.message ||
                    'This Google account cannot access the administrator portal.',
                )
                return
              }
              if (body.authenticated) {
                navigate('/admin/applications', { replace: true })
                return
              }
              if (body.requiresTotpEnrollment) {
                const enrollmentResponse = await post('/api/admin/auth/totp', {
                  action: 'begin-enrollment',
                })
                const enrollmentBody =
                  (await enrollmentResponse.json()) as ApiResponse
                if (
                  !enrollmentResponse.ok ||
                  !enrollmentBody.qrCodeDataUrl ||
                  !enrollmentBody.manualKey ||
                  !enrollmentBody.account
                ) {
                  setError(
                    enrollmentBody.error?.message ||
                      'Authenticator setup could not be started.',
                  )
                  return
                }
                setEnrollment({
                  qrCodeDataUrl: enrollmentBody.qrCodeDataUrl,
                  manualKey: enrollmentBody.manualKey,
                  account: enrollmentBody.account,
                })
                setStep('enrollment')
              } else {
                setStep('totp')
              }
            } catch {
              setError(
                'Administrator sign-in could not be completed. Try again.',
              )
            } finally {
              setIsSubmitting(false)
            }
          },
        })
        googleButtonRef.current.replaceChildren()
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
          text: 'signin_with',
          shape: 'rectangular',
        })
      } catch {
        if (!cancelled) {
          setError(
            'Google Identity could not be loaded. Check your connection and try again.',
          )
        }
      }
    }

    void initializeGoogle()
    return () => {
      cancelled = true
    }
  }, [navigate])

  const verifyTotp = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const normalized = code.trim().toUpperCase()
    if (
      !/^\d{6}$/.test(normalized) &&
      !/^[A-F0-9]{5}-[A-F0-9]{5}$/.test(normalized)
    ) {
      setError('Enter a six-digit authenticator or recovery code.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await post('/api/admin/auth/totp', {
        action: 'verify',
        code: normalized,
      })
      const body = (await response.json()) as ApiResponse
      if (!response.ok) {
        setError(
          body.error?.message ||
            'The authenticator code could not be verified.',
        )
        return
      }
      if (body.recoveryCodes?.length) {
        setRecoveryCodes(body.recoveryCodes)
        setStep('recovery')
      } else {
        navigate('/admin/applications', { replace: true })
      }
    } catch {
      setError('The authenticator code could not be verified. Try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const copyRecoveryCodes = async () => {
    await navigator.clipboard.writeText(recoveryCodes.join('\n'))
  }

  return (
    <main className="admin-sign-in-page">
      <header className="admin-public-header">
        <Link className="brand" to="/" aria-label="Endowment Fund home">
          <span className="brand-mark">NW</span>
          <span>Endowment Fund</span>
        </Link>
        <span>Restricted access</span>
      </header>

      <section className="admin-sign-in-layout">
        <div className="admin-sign-in-context">
          <p className="eyebrow">NWEF administration</p>
          <h1>Secure access for Fund staff.</h1>
          <p>
            Administrator access requires an approved Google identity. Super
            Admin accounts also require a separately enrolled authenticator.
          </p>
          <ul>
            <li>15-minute inactivity timeout</li>
            <li>Role-enforced access</li>
            <li>Immutable access audit history</li>
          </ul>
        </div>

        <div className="admin-sign-in-card" aria-live="polite">
          {step === 'google' ? (
            <>
              <p className="admin-step">Identity verification</p>
              <h2>Verify your Google identity.</h2>
              <p>
                Use the Google account approved for your administrator role.
              </p>
              <div className="google-button" ref={googleButtonRef} />
              {isSubmitting ? <small>Verifying your identity…</small> : null}
            </>
          ) : null}

          {step === 'enrollment' && enrollment ? (
            <>
              <p className="admin-step">First sign-in setup</p>
              <h2>Connect your authenticator.</h2>
              <p>
                Scan this QR code with Google Authenticator, Microsoft
                Authenticator, Authy, or another compatible app.
              </p>
              <img
                className="totp-qr-code"
                src={enrollment.qrCodeDataUrl}
                alt="Authenticator enrollment QR code"
              />
              <details className="manual-totp-key">
                <summary>Enter the setup key manually</summary>
                <code>{enrollment.manualKey}</code>
                <small>Account: {enrollment.account}</small>
              </details>
              <form onSubmit={verifyTotp}>
                <label htmlFor="admin-enrollment-code">
                  Six-digit authenticator code
                </label>
                <input
                  id="admin-enrollment-code"
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  onChange={(event) =>
                    setCode(
                      event.target.value.replace(/\D/g, '').slice(0, 6),
                    )
                  }
                  placeholder="000000"
                />
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Verifying…'
                    : 'Verify and finish setup'}
                </button>
              </form>
            </>
          ) : null}

          {step === 'totp' ? (
            <>
              <p className="admin-step">Step 2 of 2</p>
              <h2>Enter your authenticator code.</h2>
              <p>
                You may also use one unused recovery code if your authenticator
                is unavailable.
              </p>
              <form onSubmit={verifyTotp}>
                <label htmlFor="admin-totp-code">
                  Authenticator or recovery code
                </label>
                <input
                  id="admin-totp-code"
                  value={code}
                  autoComplete="one-time-code"
                  maxLength={11}
                  onChange={(event) =>
                    setCode(event.target.value.toUpperCase().slice(0, 11))
                  }
                  placeholder="000000"
                />
                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Verifying…' : 'Open administrator portal'}
                </button>
              </form>
            </>
          ) : null}

          {step === 'recovery' ? (
            <>
              <p className="admin-step">Authenticator connected</p>
              <h2>Save your recovery codes.</h2>
              <p>
                Each code works once. Store them somewhere secure and separate
                from your authenticator.
              </p>
              <div className="recovery-code-grid">
                {recoveryCodes.map((recoveryCode) => (
                  <code key={recoveryCode}>{recoveryCode}</code>
                ))}
              </div>
              <button type="button" onClick={copyRecoveryCodes}>
                Copy recovery codes
              </button>
              <button
                className="secondary-admin-action"
                type="button"
                onClick={() =>
                  navigate('/admin/applications', { replace: true })
                }
              >
                I have saved these codes
              </button>
            </>
          ) : null}

          {error ? (
            <p className="admin-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export default AdminSignInPage
