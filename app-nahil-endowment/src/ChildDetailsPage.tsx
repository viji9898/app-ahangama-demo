import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'
import { GRADE_OPTIONS } from './formOptions'

function gradeChoices(current: string) {
  // Keep any previously saved free-text value selectable.
  return current && !GRADE_OPTIONS.includes(current)
    ? [...GRADE_OPTIONS, current]
    : GRADE_OPTIONS
}

type AttendanceType = '' | 'day' | 'boarder'
type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

interface ChildForm {
  fullName: string
  dateOfBirth: string
  currentSchool: string
  currentGrade: string
  trinityGrade: string
  trinityAdmissionNumber: string
  attendanceType: AttendanceType
}

interface ChildResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft'
    completionPercentage: number
  }
  child?: ChildForm
  error?: {
    message?: string
  }
}

const EMPTY_FORM: ChildForm = {
  fullName: '',
  dateOfBirth: '',
  currentSchool: '',
  currentGrade: '',
  trinityGrade: '',
  trinityAdmissionNumber: '',
  attendanceType: '',
}

function ChildDetailsPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState<ChildForm>(EMPTY_FORM)
  const [stream, setStream] = useState<'A' | 'B' | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isDirty, setIsDirty] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState('')
  const revisionRef = useRef(0)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  useEffect(() => {
    document.title = 'Child Details | NWEF Application'
    const controller = new AbortController()

    const loadChild = async () => {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/child`,
          {
            credentials: 'include',
            signal: controller.signal,
          },
        )
        const body = (await response.json()) as ChildResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application || !body.child) {
          setError(
            body.error?.message ||
              'The application could not be loaded. Please return to your dashboard.',
          )
          return
        }
        setForm(body.child)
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

    void loadChild()
    return () => controller.abort()
  }, [applicationId])

  const saveForm = useCallback(
    async (
      formToSave: ChildForm,
      revision: number,
      currentStep: 'child' | 'guardian' = 'child',
    ): Promise<boolean> => {
      setSaveStatus('saving')
      setError('')

      try {
        const response = await fetch(
          `/api/applications/${applicationId}/child`,
          {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...formToSave, currentStep }),
          },
        )
        const body = (await response.json()) as ChildResponse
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

  const updateField = <Key extends keyof ChildForm>(
    field: Key,
    value: ChildForm[Key],
  ) => {
    revisionRef.current += 1
    setForm((current) => ({ ...current, [field]: value }))
    setIsDirty(true)
    setSaveStatus('pending')
    setError('')
  }

  const returnToDashboard = async () => {
    if (isDirty) {
      const saved = await saveForm(form, revisionRef.current)
      if (!saved) {
        return
      }
    }
    navigate('/apply/dashboard')
  }

  const continueToGuardian = async () => {
    const sectionComplete = Boolean(
      form.fullName.trim() &&
        form.dateOfBirth &&
        form.currentSchool.trim() &&
        form.currentGrade.trim() &&
        form.trinityGrade.trim() &&
        form.attendanceType,
    )
    if (!sectionComplete) {
      setError('Complete all required child details before continuing.')
      return
    }

    const saved = await saveForm(form, revisionRef.current, 'guardian')
    if (saved) {
      navigate(`/apply/application/${applicationId}/guardian`)
    }
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Loading child details…</p>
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
            <li className="current">
              <span>1</span>
              <div>
                <strong>Child</strong>
                <small>Current section</small>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Parent or guardian</strong>
                <small>Not started</small>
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

        <section className="child-form-section" aria-labelledby="child-heading">
          <div className="mobile-form-progress">
            <span>Step 1 of 6</span>
            <strong>Applicant details</strong>
          </div>
          <h2 >Details Of The Applicant</h2>
          {/* <h2 id="child-heading">Tell us about the applicant.</h2> */}
          {/* <p className="form-introduction">
            Enter the details as they appear on official records. You can save
            an incomplete draft and return later.
          </p> */}

          <form onSubmit={(event) => event.preventDefault()}>
            <div className="form-field full-width">
              <label htmlFor="child-full-name">
                Full name <span>Required</span>
              </label>
              <input
                id="child-full-name"
                type="text"
                value={form.fullName}
                onChange={(event) => updateField('fullName', event.target.value)}
                autoComplete="name"
                maxLength={200}
                placeholder="As shown on the birth certificate"
              />
            </div>

            <div className="form-field">
              <label htmlFor="child-date-of-birth">
                Date of birth <span>Required</span>
              </label>
              <input
                id="child-date-of-birth"
                type="date"
                max={today}
                value={form.dateOfBirth}
                onChange={(event) =>
                  updateField('dateOfBirth', event.target.value)
                }
              />
            </div>

            <div className="form-field">
              <label htmlFor="attendance-type">
                Attendance type <span>Required</span>
              </label>
              <select
                id="attendance-type"
                value={form.attendanceType}
                onChange={(event) =>
                  updateField(
                    'attendanceType',
                    event.target.value as AttendanceType,
                  )
                }
              >
                <option value="">Select one</option>
                <option value="day">Day scholar</option>
                <option value="boarder">Boarder</option>
              </select>
            </div>

            <div className="form-field full-width">
              <label htmlFor="current-school">
                Current school <span>Required</span>
              </label>
              <input
                id="current-school"
                type="text"
                value={form.currentSchool}
                onChange={(event) =>
                  updateField('currentSchool', event.target.value)
                }
                maxLength={200}
              />
            </div>

            <div className="form-field">
              <label htmlFor="current-grade">
                Current grade <span>Required</span>
              </label>
              <select
                id="current-grade"
                value={form.currentGrade}
                onChange={(event) =>
                  updateField('currentGrade', event.target.value)
                }
              >
                <option value="">Select current grade</option>
                {gradeChoices(form.currentGrade).map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="trinity-grade">
                Grade at Trinity <span>Required</span>
              </label>
              <select
                id="trinity-grade"
                value={form.trinityGrade}
                onChange={(event) =>
                  updateField('trinityGrade', event.target.value)
                }
              >
                <option value="">Select grade at Trinity</option>
                {gradeChoices(form.trinityGrade).map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field full-width">
              <label htmlFor="trinity-admission-number">
                Trinity admission number <small>Optional</small>
              </label>
              <input
                id="trinity-admission-number"
                type="text"
                value={form.trinityAdmissionNumber}
                onChange={(event) =>
                  updateField('trinityAdmissionNumber', event.target.value)
                }
                maxLength={100}
                placeholder="Leave blank if the child is not enrolled"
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
              onClick={returnToDashboard}
            >
              Save and return to dashboard
            </button>
            <button type="button" onClick={continueToGuardian}>
              Save and continue →
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

export default ChildDetailsPage
