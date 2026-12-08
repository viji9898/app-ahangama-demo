import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'

type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
type SiblingApplicationAnswer = '' | 'yes' | 'no'

interface Sibling {
  id?: string
  key: string
  fullName: string
  school: string
  hasOtherNwefApplication: SiblingApplicationAnswer
}

interface ReviewResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft' | 'submitted'
    completionPercentage: number
    applicationNumber: string | null
    siblingsRevision: number
    intake: {
      name: string
      year: number
    }
  }
  child?: Record<string, string>
  guardian?: Record<string, string>
  siblings?: Array<Omit<Sibling, 'key'>>
  streamDetails?: Record<string, string | string[]>
  documents?: Array<{
    type: string
    label: string
    filename: string | null
    sizeBytes: number | null
    status: 'missing' | 'pending' | 'uploaded'
    scanStatus: 'pending' | 'clean' | 'infected' | 'error' | null
  }>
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

interface ReadinessIssue {
  title: string
  detail: string
  href: string
  action: string
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  father: 'Father',
  legal_guardian: 'Legal guardian',
  mother: 'Mother',
}

const COMPETITION_LABELS: Record<string, string> = {
  district: 'District',
  international: 'International',
  national: 'National',
  provincial: 'Provincial',
  school: 'School',
}

function formatLabel(value: string): string {
  if (!value) {
    return 'Not provided'
  }
  return value.replaceAll('_', ' ').replace(/^\w/, (letter) =>
    letter.toUpperCase(),
  )
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) {
    return ''
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function Detail({
  label,
  value,
}: {
  label: string
  value: string | string[] | undefined
}) {
  const displayValue = Array.isArray(value)
    ? value.length > 0
      ? value.join(', ')
      : 'Not provided'
    : value || 'Not provided'

  return (
    <div className="review-detail">
      <dt>{label}</dt>
      <dd>{displayValue}</dd>
    </div>
  )
}

function ApplicationReviewPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const endpoint = `/api/applications/${applicationId}/review`
  const [application, setApplication] =
    useState<NonNullable<ReviewResponse['application']> | null>(null)
  const [child, setChild] = useState<Record<string, string>>({})
  const [guardian, setGuardian] = useState<Record<string, string>>({})
  const [siblings, setSiblings] = useState<Sibling[]>([])
  const [streamDetails, setStreamDetails] = useState<
    Record<string, string | string[]>
  >({})
  const [documents, setDocuments] = useState<
    NonNullable<ReviewResponse['documents']>
  >([])
  const [readiness, setReadiness] =
    useState<NonNullable<ReviewResponse['readiness']> | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isDirty, setIsDirty] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState('')
  const revisionRef = useRef(0)
  const siblingKeyRef = useRef(0)

  useEffect(() => {
    document.title = 'Review Application | NWEF'
    const controller = new AbortController()

    const loadReview = async () => {
      try {
        const response = await fetch(endpoint, {
          credentials: 'include',
          signal: controller.signal,
        })
        const body = (await response.json()) as ReviewResponse
        if (controller.signal.aborted) {
          return
        }
        if (
          !response.ok ||
          !body.application ||
          !body.child ||
          !body.guardian ||
          !body.siblings ||
          !body.streamDetails ||
          !body.documents ||
          !body.readiness
        ) {
          setError(
            body.error?.message ||
              'The application could not be loaded. Please return to your dashboard.',
          )
          return
        }
        setApplication(body.application)
        revisionRef.current = body.application.siblingsRevision
        setChild(body.child)
        setGuardian(body.guardian)
        setSiblings(
          body.siblings.map((sibling) => ({
            ...sibling,
            key: sibling.id || `saved-${siblingKeyRef.current++}`,
          })),
        )
        setStreamDetails(body.streamDetails)
        setDocuments(body.documents)
        setReadiness(body.readiness)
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

    void loadReview()
    return () => controller.abort()
  }, [endpoint])

  useEffect(() => {
    const hasPendingScans = documents.some(
      (document) =>
        document.status === 'uploaded' &&
        document.scanStatus === 'pending',
    )
    if (!hasPendingScans) {
      return
    }

    const timer = window.setTimeout(async () => {
      try {
        const documentResponse = await fetch(
          `/api/applications/${applicationId}/documents`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'refresh-scans' }),
          },
        )
        const documentBody = (await documentResponse.json()) as ReviewResponse
        if (!documentResponse.ok) {
          setError(
            documentBody.error?.message ||
              'Document security scan results could not be refreshed.',
          )
          return
        }

        const reviewResponse = await fetch(endpoint, {
          credentials: 'include',
        })
        const reviewBody = (await reviewResponse.json()) as ReviewResponse
        if (
          !reviewResponse.ok ||
          !reviewBody.documents ||
          !reviewBody.readiness
        ) {
          setError(
            reviewBody.error?.message ||
              'Application readiness could not be refreshed.',
          )
          return
        }
        setDocuments(reviewBody.documents)
        setReadiness(reviewBody.readiness)
      } catch {
        setError(
          'Document security scan results could not be refreshed. Check your connection.',
        )
      }
    }, 10000)

    return () => window.clearTimeout(timer)
  }, [applicationId, documents, endpoint])

  const saveSiblings = useCallback(
    async (siblingsToSave: Sibling[], revision: number) => {
      setSaveStatus('saving')
      setError('')
      try {
        const response = await fetch(endpoint, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            revision,
            siblings: siblingsToSave.map(
              ({ fullName, school, hasOtherNwefApplication }) => ({
                fullName,
                school,
                hasOtherNwefApplication,
              }),
            ),
          }),
        })
        const body = (await response.json()) as ReviewResponse
        if (!response.ok) {
          setSaveStatus('error')
          setError(
            body.error?.message || 'Sibling details could not be saved.',
          )
          return
        }
        if (revisionRef.current === revision) {
          const siblingsComplete = siblingsToSave.every(
            (sibling) =>
              sibling.fullName.trim() &&
              sibling.school.trim() &&
              sibling.hasOtherNwefApplication,
          )
          setIsDirty(false)
          setSaveStatus('saved')
          setReadiness((current) =>
            current
              ? {
                  ...current,
                  siblingsComplete,
                  readyForDeclaration:
                    siblingsComplete &&
                    current.childComplete &&
                    current.guardianComplete &&
                    current.streamComplete &&
                    current.documentsUploaded &&
                    current.documentsClean,
                }
              : current,
          )
        }
      } catch {
        setSaveStatus('error')
        setError(
          'Sibling details could not be saved. Check your connection.',
        )
      }
    },
    [endpoint],
  )

  useEffect(() => {
    if (!isDirty || isLoading) {
      return
    }
    const revision = revisionRef.current
    const timer = window.setTimeout(() => {
      void saveSiblings(siblings, revision)
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [isDirty, isLoading, saveSiblings, siblings])

  const markSiblingsDirty = () => {
    revisionRef.current += 1
    setIsDirty(true)
    setSaveStatus('pending')
    setError('')
  }

  const addSibling = () => {
    if (application?.status === 'submitted') {
      return
    }
    if (siblings.length >= 10) {
      setError('You can add up to 10 siblings.')
      return
    }
    siblingKeyRef.current += 1
    setSiblings((current) => [
      ...current,
      {
        key: `new-${siblingKeyRef.current}`,
        fullName: '',
        school: '',
        hasOtherNwefApplication: '',
      },
    ])
    markSiblingsDirty()
  }

  const updateSibling = (
    key: string,
    field: 'fullName' | 'school' | 'hasOtherNwefApplication',
    value: string,
  ) => {
    setSiblings((current) =>
      current.map((sibling) =>
        sibling.key === key ? { ...sibling, [field]: value } : sibling,
      ),
    )
    markSiblingsDirty()
  }

  const removeSibling = (key: string) => {
    setSiblings((current) =>
      current.filter((sibling) => sibling.key !== key),
    )
    markSiblingsDirty()
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Preparing your application review…</p>
      </main>
    )
  }

  if (!application || !readiness) {
    return (
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not open this application.</h1>
        <p>{error}</p>
        <Link to="/apply/dashboard">Return to dashboard</Link>
      </main>
    )
  }

  const readinessIssues: ReadinessIssue[] = []
  if (!readiness.childComplete) {
    const missing = [
      !child.fullName && 'full name',
      !child.dateOfBirth && 'date of birth',
      !child.currentSchool && 'current school',
      !child.currentGrade && 'current grade',
      !child.trinityGrade && 'Trinity grade',
      !child.attendanceType && 'attendance type',
    ].filter(Boolean)
    readinessIssues.push({
      title: 'Complete the child details',
      detail: `Missing: ${missing.join(', ')}.`,
      href: `/apply/application/${applicationId}/child`,
      action: 'Edit child details',
    })
  }

  if (!readiness.guardianComplete) {
    const missing = [
      !guardian.fullName && 'full name',
      !guardian.relationship && 'relationship',
      !guardian.identityDocumentType && 'identity document type',
      !guardian.identityDocumentNumber && 'identity document number',
      !guardian.address && 'address',
      !guardian.mobileNumber && 'mobile number',
      !guardian.email && 'email address',
    ].filter(Boolean)
    readinessIssues.push({
      title: 'Complete the parent or guardian details',
      detail: `Missing: ${missing.join(', ')}.`,
      href: `/apply/application/${applicationId}/guardian`,
      action: 'Edit guardian details',
    })
  }

  if (!readiness.siblingsComplete) {
    const incompleteSiblings = siblings
      .map((sibling, index) =>
        !sibling.fullName ||
        !sibling.school ||
        !sibling.hasOtherNwefApplication
          ? `Sibling ${index + 1}`
          : null,
      )
      .filter(Boolean)
    readinessIssues.push({
      title: 'Complete or remove partial sibling records',
      detail: `${incompleteSiblings.join(', ')} ${
        incompleteSiblings.length === 1 ? 'is' : 'are'
      } incomplete.`,
      href: `#siblings`,
      action: 'Review siblings',
    })
  }

  if (!readiness.streamComplete) {
    const missing =
      application.stream === 'A'
        ? [
            !streamDetails.oldTrinitianName && 'Old Trinitian name',
            !streamDetails.trinityJoinedYear && 'Trinity joining year',
            !streamDetails.trinityLeftYear && 'Trinity leaving year',
            !streamDetails.admissionNumber && 'admission number',
            !streamDetails.house && 'Trinity house',
            (!Array.isArray(streamDetails.supportRequested) ||
              streamDetails.supportRequested.length === 0) &&
              'support requested',
          ].filter(Boolean)
        : [
            !streamDetails.sports && 'sport',
            !streamDetails.positionEvent && 'position or event',
            !streamDetails.competitionLevel && 'competition level',
            !streamDetails.bestResults && 'best results',
            !streamDetails.currentCoachName && 'coach name',
            !streamDetails.currentCoachContact && 'coach contact',
            !streamDetails.profileLinks && 'profile links',
            !streamDetails.trinityRecruiterName && 'Trinity recruiter',
            !streamDetails.firstRecruitmentContactDate &&
              'first recruitment contact date',
          ].filter(Boolean)
    readinessIssues.push({
      title: `Complete the Stream ${application.stream} details`,
      detail: `Missing: ${missing.join(', ')}.`,
      href: `/apply/application/${applicationId}/stream`,
      action: 'Edit stream details',
    })
  }

  const missingDocuments = documents.filter(
    (document) => document.status !== 'uploaded',
  )
  if (missingDocuments.length > 0) {
    readinessIssues.push({
      title: 'Upload every required document',
      detail: `Missing: ${missingDocuments
        .map((document) => document.label)
        .join(', ')}.`,
      href: `/apply/application/${applicationId}/documents`,
      action: 'Upload documents',
    })
  }

  const pendingScans = documents.filter(
    (document) =>
      document.status === 'uploaded' && document.scanStatus === 'pending',
  )
  if (pendingScans.length > 0) {
    readinessIssues.push({
      title: 'Wait for document security scans',
      detail: `Still scanning: ${pendingScans
        .map((document) => document.label)
        .join(', ')}. This normally completes automatically.`,
      href: `/apply/application/${applicationId}/documents`,
      action: 'View scan status',
    })
  }

  const failedScans = documents.filter(
    (document) =>
      document.status === 'uploaded' &&
      (document.scanStatus === 'infected' ||
        document.scanStatus === 'error'),
  )
  if (failedScans.length > 0) {
    readinessIssues.push({
      title: 'Replace documents that did not pass scanning',
      detail: `Replacement required: ${failedScans
        .map((document) => document.label)
        .join(', ')}.`,
      href: `/apply/application/${applicationId}/documents`,
      action: 'Replace documents',
    })
  }

  return (
    <main className="application-form-page review-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Application review navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <div className={`save-indicator ${saveStatus}`} aria-live="polite">
            <span />
            {saveStatus === 'pending' ? 'Sibling changes waiting to save' : null}
            {saveStatus === 'saving' ? 'Saving sibling details…' : null}
            {saveStatus === 'saved' ? 'Sibling details saved' : null}
            {saveStatus === 'error' ? 'Unable to save sibling details' : null}
            {saveStatus === 'idle'
              ? application?.status === 'submitted'
                ? 'Submitted application'
                : 'Review your application'
              : null}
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
              ['Child', readiness.childComplete],
              ['Parent or guardian', readiness.guardianComplete],
              ['Stream details', readiness.streamComplete],
              ['Documents', readiness.documentsUploaded],
            ].map(([label, complete], index) => (
              <li className={complete ? 'complete' : ''} key={String(label)}>
                <span>{complete ? '✓' : index + 1}</span>
                <div>
                  <strong>{label}</strong>
                  <small>{complete ? 'Completed' : 'Needs attention'}</small>
                </div>
              </li>
            ))}
            <li className="current">
              <span>5</span>
              <div>
                <strong>Review</strong>
                <small>Current section</small>
              </div>
            </li>
            <li>
              <span>6</span>
              <div>
                <strong>Declaration</strong>
                  <small>
                    {application.status === 'submitted'
                      ? 'Completed'
                      : 'Not started'}
                  </small>
              </div>
            </li>
          </ol>
        </aside>

        <section className="child-form-section" aria-labelledby="review-heading">
          <div className="mobile-form-progress">
            <span>Step 5 of 6</span>
            <strong>Review application</strong>
          </div>
          <p className="eyebrow">Application review</p>
          <h1 id="review-heading">Check every detail.</h1>
          <p className="form-introduction">
            {application.status === 'submitted'
              ? 'This is the read-only record of the application that was submitted to the Fund.'
              : 'Review the information below and use the edit links to correct anything before declaration and submission.'}
          </p>

          <div
            className={`review-readiness ${
              readiness.readyForDeclaration ? 'ready' : ''
            }`}
          >
            <strong>
              {readiness.readyForDeclaration
                ? application.status === 'submitted'
                  ? 'Application submitted'
                  : 'Ready for declaration'
                : 'A final check is still in progress'}
            </strong>
            <span>
              {application.status === 'submitted'
                ? 'This application is locked and can no longer be changed.'
                : !readiness.documentsUploaded
                ? 'Upload every required document before continuing.'
                : !readiness.documentsClean
                  ? 'Your uploads are complete. Security scans must finish before submission.'
                  : !readiness.siblingsComplete
                    ? 'Complete or remove any partially entered sibling details.'
                    : 'Review sections marked as needing attention.'}
            </span>
            {application.status === 'draft' &&
            readinessIssues.length > 0 ? (
              <ul className="readiness-issue-list">
                {readinessIssues.map((issue) => (
                  <li key={issue.title}>
                    <div>
                      <strong>{issue.title}</strong>
                      <small>{issue.detail}</small>
                    </div>
                    <Link to={issue.href}>{issue.action}</Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {error ? (
            <p className="portal-error" role="alert">
              {error}
            </p>
          ) : null}

          <article className="review-section">
            <header>
              <div>
                <span>01</span>
                <h2>Child details</h2>
              </div>
              {application.status === 'draft' ? (
                <Link to={`/apply/application/${applicationId}/child`}>
                  Edit
                </Link>
              ) : null}
            </header>
            <dl className="review-detail-grid">
              <Detail label="Full name" value={child.fullName} />
              <Detail label="Date of birth" value={child.dateOfBirth} />
              <Detail label="Current school" value={child.currentSchool} />
              <Detail label="Current grade" value={child.currentGrade} />
              <Detail label="Grade at Trinity" value={child.trinityGrade} />
              <Detail
                label="Trinity admission number"
                value={child.trinityAdmissionNumber}
              />
              <Detail
                label="Attendance"
                value={formatLabel(child.attendanceType)}
              />
            </dl>
          </article>

          <article className="review-section">
            <header>
              <div>
                <span>02</span>
                <h2>Parent or guardian</h2>
              </div>
              {application.status === 'draft' ? (
                <Link to={`/apply/application/${applicationId}/guardian`}>
                  Edit
                </Link>
              ) : null}
            </header>
            <dl className="review-detail-grid">
              <Detail label="Full name" value={guardian.fullName} />
              <Detail
                label="Relationship"
                value={
                  RELATIONSHIP_LABELS[guardian.relationship] ||
                  formatLabel(guardian.relationship)
                }
              />
              <Detail
                label="Identity document"
                value={`${formatLabel(
                  guardian.identityDocumentType,
                )} ${guardian.identityDocumentNumber || ''}`.trim()}
              />
              <Detail label="Address" value={guardian.address} />
              <Detail label="Mobile" value={guardian.mobileNumber} />
              <Detail label="Email" value={guardian.email} />
              <Detail label="Occupation" value={guardian.occupation} />
            </dl>
          </article>

          <article
            className="review-section sibling-review-section"
            id="siblings"
          >
            <header>
              <div>
                <span>03</span>
                <h2>Siblings</h2>
              </div>
              {application.status === 'draft' ? (
                <button type="button" onClick={addSibling}>
                  Add sibling
                </button>
              ) : null}
            </header>
            <p className="review-section-introduction">
              Optional. Include siblings and their schools, especially if they
              have another NWEF application.
            </p>
            {siblings.length === 0 ? (
              <p className="empty-sibling-message">
                No sibling details have been added.
              </p>
            ) : (
              <div className="sibling-list">
                {siblings.map((sibling, index) => (
                  <fieldset className="sibling-card" key={sibling.key}>
                    <legend>Sibling {index + 1}</legend>
                    <div className="form-field">
                      <label htmlFor={`sibling-name-${sibling.key}`}>
                        Full name <span>Required if added</span>
                      </label>
                      <input
                        id={`sibling-name-${sibling.key}`}
                        type="text"
                        value={sibling.fullName}
                        maxLength={200}
                        readOnly={application.status === 'submitted'}
                        onChange={(event) =>
                          updateSibling(
                            sibling.key,
                            'fullName',
                            event.target.value,
                          )
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`sibling-school-${sibling.key}`}>
                        School <span>Required if added</span>
                      </label>
                      <input
                        id={`sibling-school-${sibling.key}`}
                        type="text"
                        value={sibling.school}
                        maxLength={200}
                        readOnly={application.status === 'submitted'}
                        onChange={(event) =>
                          updateSibling(
                            sibling.key,
                            'school',
                            event.target.value,
                          )
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`sibling-application-${sibling.key}`}>
                        Another NWEF application?{' '}
                        <span>Required if added</span>
                      </label>
                      <select
                        id={`sibling-application-${sibling.key}`}
                        value={sibling.hasOtherNwefApplication}
                        disabled={application.status === 'submitted'}
                        onChange={(event) =>
                          updateSibling(
                            sibling.key,
                            'hasOtherNwefApplication',
                            event.target.value,
                          )
                        }
                      >
                        <option value="">Select one</option>
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </div>
                    {application.status === 'draft' ? (
                      <button
                        className="remove-sibling"
                        type="button"
                        onClick={() => removeSibling(sibling.key)}
                      >
                        Remove
                      </button>
                    ) : null}
                  </fieldset>
                ))}
              </div>
            )}
          </article>

          <article className="review-section">
            <header>
              <div>
                <span>04</span>
                <h2>Stream {application.stream} details</h2>
              </div>
              {application.status === 'draft' ? (
                <Link to={`/apply/application/${applicationId}/stream`}>
                  Edit
                </Link>
              ) : null}
            </header>
            <dl className="review-detail-grid">
              {application.stream === 'A' ? (
                <>
                  <Detail
                    label="Old Trinitian"
                    value={streamDetails.oldTrinitianName}
                  />
                  <Detail
                    label="Years at Trinity"
                    value={`${streamDetails.trinityJoinedYear || '—'}–${
                      streamDetails.trinityLeftYear || '—'
                    }`}
                  />
                  <Detail
                    label="Admission number"
                    value={streamDetails.admissionNumber}
                  />
                  <Detail
                    label="OBA membership"
                    value={streamDetails.obaMembershipNumber}
                  />
                  <Detail label="House" value={streamDetails.house} />
                  <Detail
                    label="Support requested"
                    value={streamDetails.supportRequested}
                  />
                  <Detail
                    label="Additional information"
                    value={streamDetails.circumstances}
                  />
                </>
              ) : (
                <>
                  <Detail label="Sport" value={streamDetails.sports} />
                  <Detail
                    label="Position or event"
                    value={streamDetails.positionEvent}
                  />
                  <Detail
                    label="Competition level"
                    value={
                      COMPETITION_LABELS[
                        String(streamDetails.competitionLevel)
                      ] || String(streamDetails.competitionLevel || '')
                    }
                  />
                  <Detail
                    label="Best results"
                    value={streamDetails.bestResults}
                  />
                  <Detail
                    label="Current coach"
                    value={streamDetails.currentCoachName}
                  />
                  <Detail
                    label="Coach contact"
                    value={streamDetails.currentCoachContact}
                  />
                  <Detail
                    label="Profile links"
                    value={streamDetails.profileLinks}
                  />
                  <Detail
                    label="Trinity recruiter"
                    value={streamDetails.trinityRecruiterName}
                  />
                  <Detail
                    label="First contact"
                    value={streamDetails.firstRecruitmentContactDate}
                  />
                </>
              )}
            </dl>
          </article>

          <article className="review-section">
            <header>
              <div>
                <span>05</span>
                <h2>Supporting documents</h2>
              </div>
              {application.status === 'draft' ? (
                <Link to={`/apply/application/${applicationId}/documents`}>
                  Edit
                </Link>
              ) : null}
            </header>
            <div className="review-document-list">
              {documents.map((document) => (
                <div key={document.type}>
                  <div>
                    <strong>{document.label}</strong>
                    <span>
                      {document.filename
                        ? `${document.filename} · ${formatFileSize(
                            document.sizeBytes,
                          )}`
                        : 'Not uploaded'}
                    </span>
                  </div>
                  <small
                    className={
                      document.status === 'uploaded' ? 'uploaded' : ''
                    }
                  >
                    {document.status !== 'uploaded'
                      ? 'Missing'
                      : document.scanStatus === 'clean'
                        ? 'Security scan complete'
                        : document.scanStatus === 'infected'
                          ? 'Replacement required'
                          : document.scanStatus === 'error'
                            ? 'Scan failed — replacement required'
                          : 'Security scan pending'}
                  </small>
                </div>
              ))}
            </div>
          </article>

          <div className="form-actions">
            {application.status === 'draft' ? (
              <>
                <Link
                  className="review-back-link"
                  to={`/apply/application/${applicationId}/documents`}
                >
                  ← Back to documents
                </Link>
                <button
                  type="button"
                  disabled={
                    !readiness.readyForDeclaration ||
                    isDirty ||
                    saveStatus === 'pending' ||
                    saveStatus === 'saving'
                  }
                  onClick={() => {
                    navigate(
                      `/apply/application/${applicationId}/declaration`,
                    )
                  }}
                >
                  Continue to declaration
                  <span aria-hidden="true">→</span>
                </button>
              </>
            ) : (
              <>
                <Link className="review-back-link" to="/apply/dashboard">
                  ← Return to dashboard
                </Link>
                <Link
                  className="portal-primary-link"
                  to={`/apply/application/${applicationId}/confirmation`}
                >
                  View submission confirmation
                </Link>
              </>
            )}
          </div>
          {application.status === 'draft' ? (
            <p className="review-next-note">
              {readiness.readyForDeclaration
                ? 'Your application is ready for final declaration.'
                : `${readinessIssues.length} ${
                    readinessIssues.length === 1 ? 'item needs' : 'items need'
                  } attention before declaration becomes available.`}
            </p>
          ) : null}
        </section>
      </div>
    </main>
  )
}

export default ApplicationReviewPage
