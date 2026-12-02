import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'

type Relationship = '' | 'mother' | 'father' | 'legal_guardian'
type IdentityDocumentType = '' | 'nic' | 'passport'
type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
type ApplicationStep = 'child' | 'guardian' | 'stream'

interface GuardianForm {
  fullName: string
  relationship: Relationship
  identityDocumentType: IdentityDocumentType
  identityDocumentNumber: string
  address: string
  mobileNumber: string
  email: string
  occupation: string
}

interface GuardianResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft'
    completionPercentage: number
  }
  guardian?: GuardianForm
  error?: {
    message?: string
  }
}

const EMPTY_FORM: GuardianForm = {
  fullName: '',
  relationship: '',
  identityDocumentType: '',
  identityDocumentNumber: '',
  address: '',
  mobileNumber: '',
  email: '',
  occupation: '',
}

function GuardianDetailsPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState<GuardianForm>(EMPTY_FORM)
  const [stream, setStream] = useState<'A' | 'B' | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isDirty, setIsDirty] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState('')
  const revisionRef = useRef(0)

  useEffect(() => {
    document.title = 'Parent or Guardian Details | NWEF Application'
    const controller = new AbortController()

    const loadGuardian = async () => {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/guardian`,
          {
            credentials: 'include',
            signal: controller.signal,
          },
        )
        const body = (await response.json()) as GuardianResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application || !body.guardian) {
          setError(
            body.error?.message ||
              'The application could not be loaded. Please return to your dashboard.',
          )
          return
        }
        setForm(body.guardian)
        setStream(body.application.stream)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError(
            'The application could not be loaded. Please return to your dashboard.',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadGuardian()
    return () => controller.abort()
  }, [applicationId])

  const saveForm = useCallback(
    async (
      formToSave: GuardianForm,
      revision: number,
      currentStep: ApplicationStep = 'guardian',
    ): Promise<boolean> => {
      setSaveStatus('saving')
      setError('')

      try {
        const response = await fetch(
          `/api/applications/${applicationId}/guardian`,
          {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...formToSave, currentStep }),
          },
        )
        const body = (await response.json()) as GuardianResponse
        if (!response.ok) {
          setSaveStatus('error')
          setError(body.error?.message || 'Your changes could not be saved.')
          return false
        }
        if (revisionRef.current === revision) {
          setIsDirty(false)
          setSaveStatus('saved')
        }
        return true
      } catch {
        setSaveStatus('error')
        setError('Your changes could not be saved. Check your connection.')
        return false
      }
    },
    [applicationId],
  )

  useEffect(() => {
    if (!isDirty || isLoading) {
      return
    }

    const revision = revisionRef.current
    const timer = window.setTimeout(() => {
      void saveForm(form, revision)
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [form, isDirty, isLoading, saveForm])

  const updateField = <Key extends keyof GuardianForm>(
    field: Key,
    value: GuardianForm[Key],
  ) => {
    revisionRef.current += 1
    setForm((current) => ({ ...current, [field]: value }))
    setIsDirty(true)
    setSaveStatus('pending')
    setError('')
  }

  const navigateAfterSave = async (
    destination: string,
    currentStep: ApplicationStep,
  ) => {
    if (isDirty || currentStep !== 'guardian') {
      const saved = await saveForm(form, revisionRef.current, currentStep)
      if (!saved) {
        return
      }
    }
    navigate(destination)
  }

  const continueToStream = async () => {
    const sectionComplete = Boolean(
      form.fullName.trim() &&
        form.relationship &&
        form.identityDocumentType &&
        form.identityDocumentNumber.trim() &&
        form.address.trim() &&
        form.mobileNumber.trim() &&
        form.email.trim(),
    )
    if (!sectionComplete) {
      setError(
        'Complete all required parent or guardian details before continuing.',
      )
      return
    }

    const saved = await saveForm(form, revisionRef.current, 'stream')
    if (saved) {
      navigate(`/apply/application/${applicationId}/stream`)
    }
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Loading parent or guardian details…</p>
      </main>
    )
  }

  if (error && !stream) {
    return (
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not open this application.</h1>
        <p>{error}</p>
        <Link to="/apply/dashboard">Return to dashboard</Link>
      </main>
    )
  }

  return (
    <main className="application-form-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Application form navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <div className={`save-indicator ${saveStatus}`} aria-live="polite">
            <span />
            {saveStatus === 'pending' ? 'Changes waiting to save' : null}
            {saveStatus === 'saving' ? 'Saving…' : null}
            {saveStatus === 'saved' ? 'Saved' : null}
            {saveStatus === 'error' ? 'Unable to save' : null}
            {saveStatus === 'idle' ? 'No unsaved changes' : null}
          </div>
        </nav>
      </header>

      <div className="application-form-layout">
        <aside className="form-progress">
          <Link to="/apply/dashboard">← Exit to dashboard</Link>
          <p>Stream {stream}</p>
          <h2>
            {stream === 'A'
              ? 'Old Trinitian Children’s Support'
              : 'Sports Scholarship'}
          </h2>
          <ol>
            <li className="complete">
              <span>✓</span>
              <div>
                <strong>Child</strong>
                <small>Completed</small>
              </div>
            </li>
            <li className="current">
              <span>2</span>
              <div>
                <strong>Parent or guardian</strong>
                <small>Current section</small>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Stream details</strong>
                <small>Not started</small>
              </div>
            </li>
            <li>
              <span>4</span>
              <div>
                <strong>Documents</strong>
                <small>Not started</small>
              </div>
            </li>
            <li>
              <span>5</span>
              <div>
                <strong>Review</strong>
                <small>Not started</small>
              </div>
            </li>
            <li>
              <span>6</span>
              <div>
                <strong>Declaration</strong>
                <small>Not started</small>
              </div>
            </li>
          </ol>
        </aside>

        <section className="child-form-section" aria-labelledby="guardian-heading">
          <div className="mobile-form-progress">
            <span>Step 2 of 6</span>
            <strong>Parent or guardian</strong>
          </div>
          <p className="eyebrow">Parent or guardian details</p>
          <h1 id="guardian-heading">Tell us about yourself.</h1>
          <p className="form-introduction">
            Provide the details of the parent or legal guardian responsible for
            this application. Your sign-in email has been added for you.
          </p>

          <form onSubmit={(event) => event.preventDefault()}>
            <div className="form-field full-width">
              <label htmlFor="guardian-full-name">
                Full name <span>Required</span>
              </label>
              <input
                id="guardian-full-name"
                type="text"
                value={form.fullName}
                onChange={(event) => updateField('fullName', event.target.value)}
                autoComplete="name"
                maxLength={200}
              />
            </div>

            <div className="form-field">
              <label htmlFor="guardian-relationship">
                Relationship to child <span>Required</span>
              </label>
              <select
                id="guardian-relationship"
                value={form.relationship}
                onChange={(event) =>
                  updateField(
                    'relationship',
                    event.target.value as Relationship,
                  )
                }
              >
                <option value="">Select one</option>
                <option value="mother">Mother</option>
                <option value="father">Father</option>
                <option value="legal_guardian">Legal guardian</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="guardian-document-type">
                Identity document <span>Required</span>
              </label>
              <select
                id="guardian-document-type"
                value={form.identityDocumentType}
                onChange={(event) =>
                  updateField(
                    'identityDocumentType',
                    event.target.value as IdentityDocumentType,
                  )
                }
              >
                <option value="">Select one</option>
                <option value="nic">National Identity Card</option>
                <option value="passport">Passport</option>
              </select>
            </div>

            <div className="form-field full-width">
              <label htmlFor="guardian-document-number">
                NIC or passport number <span>Required</span>
              </label>
              <input
                id="guardian-document-number"
                type="text"
                value={form.identityDocumentNumber}
                onChange={(event) =>
                  updateField('identityDocumentNumber', event.target.value)
                }
                maxLength={100}
                autoComplete="off"
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="guardian-address">
                Address <span>Required</span>
              </label>
              <textarea
                id="guardian-address"
                value={form.address}
                onChange={(event) => updateField('address', event.target.value)}
                maxLength={1000}
                autoComplete="street-address"
                rows={4}
              />
            </div>

            <div className="form-field">
              <label htmlFor="guardian-mobile">
                Mobile number <span>Required</span>
              </label>
              <input
                id="guardian-mobile"
                type="tel"
                value={form.mobileNumber}
                onChange={(event) =>
                  updateField('mobileNumber', event.target.value)
                }
                maxLength={30}
                autoComplete="tel"
                placeholder="+94"
              />
            </div>

            <div className="form-field">
              <label htmlFor="guardian-email">
                Email address <span>Required</span>
              </label>
              <input
                id="guardian-email"
                type="email"
                value={form.email}
                onChange={(event) => updateField('email', event.target.value)}
                maxLength={254}
                autoComplete="email"
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="guardian-occupation">
                Occupation <small>Optional</small>
              </label>
              <input
                id="guardian-occupation"
                type="text"
                value={form.occupation}
                onChange={(event) =>
                  updateField('occupation', event.target.value)
                }
                maxLength={200}
                autoComplete="organization-title"
              />
            </div>
          </form>

          {error ? (
            <p className="portal-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="form-actions">
            <button
              className="secondary-action"
              type="button"
              onClick={() =>
                navigateAfterSave(
                  `/apply/application/${applicationId}/child`,
                  'child',
                )
              }
            >
              ← Back to child details
            </button>
            <button
              type="button"
              onClick={() =>
                navigateAfterSave('/apply/dashboard', 'guardian')
              }
            >
              Save and return to dashboard
            </button>
            <button type="button" onClick={continueToStream}>
              Save and continue →
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

export default GuardianDetailsPage
