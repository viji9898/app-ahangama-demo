import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import './AdminPortal.css'

interface DetailResponse {
  application?: {
    id: string
    applicationNumber: string
    stream: 'A' | 'B'
    status: string
    submittedAt: string
    intake: { name: string; year: number }
  }
  child?: Record<string, string>
  guardian?: Record<string, string>
  siblings?: Array<{
    fullName: string
    school: string
    hasOtherNwefApplication: boolean
  }>
  streamDetails?: Record<string, string | boolean>
  documents?: Array<{
    type: string
    filename: string
    sizeBytes: number
    status: string
    scanStatus: string
  }>
  declaration?: {
    signerName: string
    version: string
    acceptedAt: string
  } | null
  downloadUrl?: string
  error?: { message?: string }
}

function label(value: string): string {
  return value
    .replace(/([A-Z])/g, ' $1')
    .replaceAll('_', ' ')
    .replace(/^\w/, (character) => character.toUpperCase())
}

function AdminDetailList({ values }: { values: Record<string, unknown> }) {
  return (
    <dl className="admin-detail-grid">
      {Object.entries(values).map(([key, value]) => (
        <div key={key}>
          <dt>{label(key)}</dt>
          <dd>
            {typeof value === 'boolean'
              ? value
                ? 'Yes'
                : 'No'
              : String(value || 'Not provided')}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function AdminApplicationPage() {
  const { applicationId } = useParams()
  const endpoint = `/api/admin/applications/${applicationId}`
  const [detail, setDetail] = useState<DetailResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [downloading, setDownloading] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Application Review | NWEF Admin'
    const controller = new AbortController()
    const loadApplication = async () => {
      try {
        const response = await fetch(endpoint, {
          credentials: 'include',
          signal: controller.signal,
        })
        const body = (await response.json()) as DetailResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application) {
          setError(body.error?.message || 'The application could not be loaded.')
          return
        }
        setDetail(body)
      } catch (requestError) {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === 'AbortError'
          )
        ) {
          setError('The application could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }
    void loadApplication()
    return () => controller.abort()
  }, [endpoint])

  const downloadDocument = async (documentType: string) => {
    setDownloading(documentType)
    setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-download',
          documentType,
        }),
      })
      const body = (await response.json()) as DetailResponse
      if (!response.ok || !body.downloadUrl) {
        setError(
          body.error?.message || 'The secure document link could not be created.',
        )
        return
      }
      window.location.assign(body.downloadUrl)
    } catch {
      setError('The secure document link could not be created.')
    } finally {
      setDownloading('')
    }
  }

  if (isLoading) {
    return (
      <main className="admin-loading">
        <span />
        <p>Loading submitted application…</p>
      </main>
    )
  }

  if (!detail?.application) {
    return (
      <main className="admin-state-page">
        <p className="eyebrow">Administrator portal</p>
        <h1>We could not open this application.</h1>
        <p>{error}</p>
        <Link to="/admin/applications">Return to applications</Link>
      </main>
    )
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="admin-brand" to="/admin/applications">
          <span className="brand-mark">NW</span>
          <div>
            <strong>NWEF Administration</strong>
            <small>Application management</small>
          </div>
        </Link>
        <Link className="admin-back-link" to="/admin/applications">
          ← Application queue
        </Link>
      </header>

      <section className="admin-application-heading">
        <div>
          <p className="eyebrow">Submitted application</p>
          <h1>{detail.application.applicationNumber}</h1>
          <p>
            {detail.application.intake.name} · Stream{' '}
            {detail.application.stream}
          </p>
        </div>
        <span className="admin-status">
          {label(detail.application.status)}
        </span>
      </section>

      <section className="admin-application-content">
        {error ? (
          <p className="admin-error" role="alert">
            {error}
          </p>
        ) : null}

        <article className="admin-detail-section">
          <h2>Child details</h2>
          <AdminDetailList values={detail.child || {}} />
        </article>
        <article className="admin-detail-section">
          <h2>Parent or guardian</h2>
          <AdminDetailList values={detail.guardian || {}} />
        </article>
        <article className="admin-detail-section">
          <h2>Stream {detail.application.stream} details</h2>
          <AdminDetailList values={detail.streamDetails || {}} />
        </article>
        <article className="admin-detail-section">
          <h2>Siblings</h2>
          {detail.siblings?.length ? (
            detail.siblings.map((sibling, index) => (
              <AdminDetailList
                key={`${sibling.fullName}-${index}`}
                values={sibling}
              />
            ))
          ) : (
            <p>No sibling information was provided.</p>
          )}
        </article>
        <article className="admin-detail-section">
          <h2>Supporting documents</h2>
          <div className="admin-document-list">
            {detail.documents?.map((document) => (
              <div key={document.type}>
                <span>
                  <strong>{label(document.type)}</strong>
                  <small>
                    {document.filename} · {document.scanStatus}
                  </small>
                </span>
                <button
                  type="button"
                  disabled={
                    document.scanStatus !== 'clean' ||
                    downloading === document.type
                  }
                  onClick={() => downloadDocument(document.type)}
                >
                  {downloading === document.type
                    ? 'Preparing…'
                    : 'Secure download'}
                </button>
              </div>
            ))}
          </div>
        </article>
        <article className="admin-detail-section">
          <h2>Declaration</h2>
          {detail.declaration ? (
            <AdminDetailList values={detail.declaration} />
          ) : (
            <p>No declaration is recorded.</p>
          )}
        </article>
      </section>
    </main>
  )
}

export default AdminApplicationPage
