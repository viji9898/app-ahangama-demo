import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'
import {
  OTHER_OPTION,
  TRINITY_HOUSES,
  TRINITY_HOUSE_GROUPS,
} from './formOptions'

type CompetitionLevel =
  | ''
  | 'school'
  | 'district'
  | 'provincial'
  | 'national'
  | 'international'
type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
type ApplicationStep = 'guardian' | 'stream' | 'documents'

interface StreamDetailsForm {
  oldTrinitianName: string
  trinityJoinedYear: string
  trinityLeftYear: string
  oldTrinitianAdmissionNumber: string
  obaMembershipNumber: string
  trinityHouse: string
  supportTuition: boolean
  supportBoarding: boolean
  supportBooks: boolean
  supportUniform: boolean
  supportOther: boolean
  supportOtherDetails: string
  circumstances: string
  sports: string
  positionEvent: string
  competitionLevel: CompetitionLevel
  bestResults: string
  currentCoachName: string
  currentCoachContact: string
  profileLinks: string
  trinityRecruiterName: string
  firstRecruitmentContactDate: string
}

interface StreamDetailsResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft'
    completionPercentage: number
  }
  details?: StreamDetailsForm
  error?: {
    message?: string
  }
}

const EMPTY_FORM: StreamDetailsForm = {
  oldTrinitianName: '',
  trinityJoinedYear: '',
  trinityLeftYear: '',
  oldTrinitianAdmissionNumber: '',
  obaMembershipNumber: '',
  trinityHouse: '',
  supportTuition: false,
  supportBoarding: false,
  supportBooks: false,
  supportUniform: false,
  supportOther: false,
  supportOtherDetails: '',
  circumstances: '',
  sports: '',
  positionEvent: '',
  competitionLevel: '',
  bestResults: '',
  currentCoachName: '',
  currentCoachContact: '',
  profileLinks: '',
  trinityRecruiterName: '',
  firstRecruitmentContactDate: '',
}

function StreamDetailsPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState<StreamDetailsForm>(EMPTY_FORM)
  const [stream, setStream] = useState<'A' | 'B' | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [houseOther, setHouseOther] = useState(false)
  const houseSelectValue =
    houseOther || (form.trinityHouse && !TRINITY_HOUSES.includes(form.trinityHouse))
      ? OTHER_OPTION
      : form.trinityHouse
  const [isDirty, setIsDirty] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState('')
  const revisionRef = useRef(0)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [currentYear] = useState(() => new Date().getFullYear())

  useEffect(() => {
    document.title = 'Stream Details | NWEF Application'
    const controller = new AbortController()

    const loadDetails = async () => {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/stream`,
          {
            credentials: 'include',
            signal: controller.signal,
          },
        )
        const body = (await response.json()) as StreamDetailsResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application || !body.details) {
          setError(
            body.error?.message ||
              'The application could not be loaded. Please return to your dashboard.',
          )
          return
        }
        setForm(body.details)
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

    void loadDetails()
    return () => controller.abort()
  }, [applicationId])

  const saveForm = useCallback(
    async (
      formToSave: StreamDetailsForm,
      revision: number,
      currentStep: ApplicationStep = 'stream',
    ): Promise<boolean> => {
      setSaveStatus('saving')
      setError('')

      try {
        const response = await fetch(
          `/api/applications/${applicationId}/stream`,
          {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...formToSave, currentStep }),
          },
        )
        const body = (await response.json()) as StreamDetailsResponse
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

  const updateField = <Key extends keyof StreamDetailsForm>(
    field: Key,
    value: StreamDetailsForm[Key],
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
    if (isDirty || currentStep !== 'stream') {
      const saved = await saveForm(form, revisionRef.current, currentStep)
      if (!saved) {
        return
      }
    }
    navigate(destination)
  }

  const continueToDocuments = async () => {
    const streamAComplete = Boolean(
      form.oldTrinitianName.trim() &&
        form.trinityJoinedYear &&
        form.trinityLeftYear &&


        (form.supportTuition ||
          form.supportBoarding ||
          form.supportBooks ||
          form.supportUniform ||
          form.supportOther) &&
        (!form.supportOther || form.supportOtherDetails.trim()),
    )
    const streamBComplete = Boolean(
      form.sports.trim() &&
        form.positionEvent.trim() &&
        form.competitionLevel &&
        form.bestResults.trim() &&
        form.currentCoachName.trim() &&
        form.currentCoachContact.trim() &&


        form.firstRecruitmentContactDate,
    )

    if (stream === 'A' ? !streamAComplete : !streamBComplete) {
      setError('Complete all required stream details before continuing.')
      return
    }

    const saved = await saveForm(form, revisionRef.current, 'documents')
    if (saved) {
      navigate(`/apply/application/${applicationId}/documents`)
    }
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Loading stream details…</p>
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
            <li className="complete">
              <span>✓</span>
              <div>
                <strong>Parent or guardian</strong>
                <small>Completed</small>
              </div>
            </li>
            <li className="current">
              <span>3</span>
              <div>
                <strong>Stream details</strong>
                <small>Current section</small>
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

        <section className="child-form-section" aria-labelledby="stream-heading">
          <div className="mobile-form-progress">
            <span>Step 3 of 6</span>
            <strong>Stream {stream} details</strong>
          </div>
          <p className="eyebrow">Stream {stream} details</p>
          <h1 id="stream-heading">
            {stream === 'A'
              ? 'Tell us about the Trinity connection.'
              : 'Tell us about the sporting record.'}
          </h1>
          <p className="form-introduction">
            {stream === 'A'
              ? 'Provide the Old Trinitian connection and tell us which types of educational support are requested. We do not ask for salary or income evidence.'
              : 'Provide the child’s current sporting record and the Trinity contact involved in the recruitment.'}
          </p>

          <form onSubmit={(event) => event.preventDefault()}>
            {stream === 'A' ? (
              <>
                <div className="form-field full-width">
                  <label htmlFor="old-trinitian-name">
                    Old Trinitian parent or guardian <span>Required</span>
                  </label>
                  <input
                    id="old-trinitian-name"
                    type="text"
                    value={form.oldTrinitianName}
                    onChange={(event) =>
                      updateField('oldTrinitianName', event.target.value)
                    }
                    maxLength={200}
                    placeholder="Full name"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="trinity-joined-year">
                    Year joined Trinity <span>Required</span>
                  </label>
                  <input
                    id="trinity-joined-year"
                    type="number"
                    min={1900}
                    max={currentYear}
                    value={form.trinityJoinedYear}
                    onChange={(event) =>
                      updateField('trinityJoinedYear', event.target.value)
                    }
                    inputMode="numeric"
                    placeholder="YYYY"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="trinity-left-year">
                    Year left Trinity <span>Required</span>
                  </label>
                  <input
                    id="trinity-left-year"
                    type="number"
                    min={1900}
                    max={currentYear}
                    value={form.trinityLeftYear}
                    onChange={(event) =>
                      updateField('trinityLeftYear', event.target.value)
                    }
                    inputMode="numeric"
                    placeholder="YYYY"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="old-trinitian-admission-number">
                    Trinity admission number <small>Optional</small>
                  </label>
                  <input
                    id="old-trinitian-admission-number"
                    type="text"
                    value={form.oldTrinitianAdmissionNumber}
                    onChange={(event) =>
                      updateField(
                        'oldTrinitianAdmissionNumber',
                        event.target.value,
                      )
                    }
                    maxLength={100}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="oba-membership-number">
                    OBA membership number <small>Optional</small>
                  </label>
                  <input
                    id="oba-membership-number"
                    type="text"
                    value={form.obaMembershipNumber}
                    onChange={(event) =>
                      updateField('obaMembershipNumber', event.target.value)
                    }
                    maxLength={100}
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="trinity-house">
                    Trinity House <small>Optional</small>
                  </label>
                  <select
                    id="trinity-house"
                    value={houseSelectValue}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === OTHER_OPTION) {
                        setHouseOther(true)
                        updateField('trinityHouse', '')
                      } else {
                        setHouseOther(false)
                        updateField('trinityHouse', value)
                      }
                    }}
                  >
                    <option value="">Select your house</option>
                    {TRINITY_HOUSE_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((house) => (
                          <option key={house} value={house}>
                            {house}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value={OTHER_OPTION}>Other / earlier house</option>
                  </select>
                  {houseSelectValue === OTHER_OPTION && (
                    <input
                      type="text"
                      aria-label="Trinity house name"
                      placeholder="Enter the house name"
                      value={form.trinityHouse}
                      onChange={(event) =>
                        updateField('trinityHouse', event.target.value)
                      }
                      maxLength={100}
                      style={{ marginTop: '0.6rem' }}
                    />
                  )}
                </div>

                <fieldset className="support-request full-width">
                  <legend>
                    Support requested <span>Choose at least one</span>
                  </legend>
                  <div className="support-choice-grid">
                    {[
                      ['supportTuition', 'Tuition'],
                      ['supportBoarding', 'Boarding'],
                      ['supportBooks', 'Books'],
                      ['supportUniform', 'Uniform'],
                      ['supportOther', 'Other'],
                    ].map(([field, label]) => (
                      <label key={field}>
                        <input
                          type="checkbox"
                          checked={form[field as keyof StreamDetailsForm] as boolean}
                          onChange={(event) =>
                            updateField(
                              field as
                                | 'supportTuition'
                                | 'supportBoarding'
                                | 'supportBooks'
                                | 'supportUniform'
                                | 'supportOther',
                              event.target.checked,
                            )
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {form.supportOther ? (
                  <div className="form-field full-width">
                    <label htmlFor="support-other-details">
                      Other support requested <span>Required</span>
                    </label>
                    <input
                      id="support-other-details"
                      type="text"
                      value={form.supportOtherDetails}
                      onChange={(event) =>
                        updateField('supportOtherDetails', event.target.value)
                      }
                      maxLength={300}
                    />
                  </div>
                ) : null}

                <div className="form-field full-width">
                  <label htmlFor="circumstances">
                    Other educational information (do not include financial details){' '}
                    <small>Optional</small>
                  </label>
                  <textarea
                    id="circumstances"
                    value={form.circumstances}
                    onChange={(event) =>
                      updateField('circumstances', event.target.value)
                    }
                    maxLength={3000}
                    rows={6}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-field full-width">
                  <label htmlFor="sports">
                    Sport or sports <span>Required</span>
                  </label>
                  <input
                    id="sports"
                    type="text"
                    value={form.sports}
                    onChange={(event) =>
                      updateField('sports', event.target.value)
                    }
                    maxLength={500}
                    placeholder="For example, cricket and athletics"
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="position-event">
                    Position or event <span>Required</span>
                  </label>
                  <input
                    id="position-event"
                    type="text"
                    value={form.positionEvent}
                    onChange={(event) =>
                      updateField('positionEvent', event.target.value)
                    }
                    maxLength={500}
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="competition-level">
                    Current competition level <span>Required</span>
                  </label>
                  <select
                    id="competition-level"
                    value={form.competitionLevel}
                    onChange={(event) =>
                      updateField(
                        'competitionLevel',
                        event.target.value as CompetitionLevel,
                      )
                    }
                  >
                    <option value="">Select one</option>
                    <option value="school">School</option>
                    <option value="district">District</option>
                    <option value="provincial">Provincial</option>
                    <option value="national">National</option>
                    <option value="international">International</option>
                  </select>
                </div>

                <div className="form-field full-width">
                  <label htmlFor="best-results">
                    Best results or rankings <span>Required</span>
                  </label>
                  <textarea
                    id="best-results"
                    value={form.bestResults}
                    onChange={(event) =>
                      updateField('bestResults', event.target.value)
                    }
                    maxLength={3000}
                    rows={5}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="current-coach-name">
                    Current coach’s name <span>Required</span>
                  </label>
                  <input
                    id="current-coach-name"
                    type="text"
                    value={form.currentCoachName}
                    onChange={(event) =>
                      updateField('currentCoachName', event.target.value)
                    }
                    maxLength={200}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="current-coach-contact">
                    Coach’s contact details <span>Required</span>
                  </label>
                  <input
                    id="current-coach-contact"
                    type="text"
                    value={form.currentCoachContact}
                    onChange={(event) =>
                      updateField('currentCoachContact', event.target.value)
                    }
                    maxLength={300}
                    placeholder="Mobile number or email"
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="profile-links">
                    Sporting profile or video links <small>Optional</small>
                  </label>
                  <textarea
                    id="profile-links"
                    value={form.profileLinks}
                    onChange={(event) =>
                      updateField('profileLinks', event.target.value)
                    }
                    maxLength={2000}
                    rows={4}
                    placeholder="One complete link per line"
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="trinity-recruiter-name">
                    Trinity coach or master-in-charge{' '}
                    <small>Optional</small>
                  </label>
                  <input
                    id="trinity-recruiter-name"
                    type="text"
                    value={form.trinityRecruiterName}
                    onChange={(event) =>
                      updateField('trinityRecruiterName', event.target.value)
                    }
                    maxLength={200}
                    placeholder="Name of the person recruiting the child"
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="first-recruitment-contact-date">
                    Date of first recruitment contact <small>Optional</small>
                  </label>
                  <input
                    id="first-recruitment-contact-date"
                    type="date"
                    max={today}
                    value={form.firstRecruitmentContactDate}
                    onChange={(event) =>
                      updateField(
                        'firstRecruitmentContactDate',
                        event.target.value,
                      )
                    }
                  />
                </div>
              </>
            )}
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
                  `/apply/application/${applicationId}/guardian`,
                  'guardian',
                )
              }
            >
              ← Back to parent details
            </button>
            <button
              type="button"
              onClick={() =>
                navigateAfterSave('/apply/dashboard', 'stream')
              }
            >
              Save and return to dashboard
            </button>
            <button type="button" onClick={continueToDocuments}>
              Save and continue →
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

export default StreamDetailsPage
