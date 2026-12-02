import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import './ApplicantPortal.css'

interface UploadedFile {
  filename: string
  contentType: string
  sizeBytes: number
  status: 'pending' | 'uploaded'
  scanStatus: 'pending' | 'clean' | 'infected' | 'error'
  scanResult: string | null
  scanCheckedAt: string | null
  uploadedAt: string | null
}

interface DocumentRequirement {
  type: string
  label: string
  guidance: string
  file: UploadedFile | null
}

interface DocumentsResponse {
  application?: {
    id: string
    stream: 'A' | 'B'
    status: 'draft'
    completionPercentage: number
  }
  requirements?: DocumentRequirement[]
  limits?: {
    maxFileSize: number
    contentTypes: string[]
  }
  error?: {
    message?: string
  }
}

interface UploadState {
  progress: number
  error: string
}

const DEFAULT_MAX_SIZE = 10 * 1024 * 1024
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function uploadFile(
  url: string,
  headers: Record<string, string>,
  file: File,
  onProgress: (progress: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', url)
    Object.entries(headers).forEach(([name, value]) => {
      request.setRequestHeader(name, value)
    })
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    })
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) {
        resolve()
      } else {
        reject(new Error(`Storage returned status ${request.status}.`))
      }
    })
    request.addEventListener('error', () => {
      reject(new Error('The file could not be sent to secure storage.'))
    })
    request.send(file)
  })
}

function DocumentUploadsPage() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [stream, setStream] = useState<'A' | 'B' | null>(null)
  const [requirements, setRequirements] = useState<DocumentRequirement[]>([])
  const [maxFileSize, setMaxFileSize] = useState(DEFAULT_MAX_SIZE)
  const [isLoading, setIsLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [uploads, setUploads] = useState<Record<string, UploadState>>({})

  const endpoint = `/api/applications/${applicationId}/documents`

  useEffect(() => {
    document.title = 'Supporting Documents | NWEF Application'
    const controller = new AbortController()

    const loadDocuments = async () => {
      try {
        const response = await fetch(endpoint, {
          credentials: 'include',
          signal: controller.signal,
        })
        const body = (await response.json()) as DocumentsResponse
        if (controller.signal.aborted) {
          return
        }
        if (!response.ok || !body.application || !body.requirements) {
          setPageError(
            body.error?.message ||
              'The application could not be loaded. Please return to your dashboard.',
          )
          return
        }
        setStream(body.application.stream)
        setRequirements(body.requirements)
        setMaxFileSize(body.limits?.maxFileSize || DEFAULT_MAX_SIZE)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setPageError(
            'The application could not be loaded. Please return to your dashboard.',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadDocuments()
    return () => controller.abort()
  }, [endpoint])

  useEffect(() => {
    const hasPendingScans = requirements.some(
      ({ file }) =>
        file?.status === 'uploaded' && file.scanStatus === 'pending',
    )
    if (!hasPendingScans) {
      return
    }

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'refresh-scans' }),
        })
        const body = (await response.json()) as DocumentsResponse
        if (!response.ok || !body.requirements) {
          setPageError(
            body.error?.message ||
              'Document security scan results could not be refreshed.',
          )
          return
        }
        setRequirements(body.requirements)
      } catch {
        setPageError(
          'Document security scan results could not be refreshed. Check your connection.',
        )
      }
    }, 10000)

    return () => window.clearTimeout(timer)
  }, [endpoint, requirements])

  const updateUpload = (type: string, state: Partial<UploadState>) => {
    setUploads((current) => ({
      ...current,
      [type]: {
        progress: current[type]?.progress || 0,
        error: current[type]?.error || '',
        ...state,
      },
    }))
  }

  const uploadDocument = async (type: string, file: File) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      updateUpload(type, {
        error: 'Choose a PDF, JPG, or PNG file.',
        progress: 0,
      })
      return
    }
    if (file.size === 0 || file.size > maxFileSize) {
      updateUpload(type, {
        error: 'Choose a file larger than 0 bytes and no more than 10 MB.',
        progress: 0,
      })
      return
    }

    updateUpload(type, { error: '', progress: 1 })

    try {
      const prepareResponse = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'prepare-upload',
          documentType: type,
          filename: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        }),
      })
      const prepareBody = (await prepareResponse.json()) as {
        uploadUrl?: string
        headers?: Record<string, string>
        error?: { message?: string }
      }
      if (!prepareResponse.ok || !prepareBody.uploadUrl) {
        throw new Error(
          prepareBody.error?.message || 'The upload could not be prepared.',
        )
      }

      await uploadFile(
        prepareBody.uploadUrl,
        prepareBody.headers || {},
        file,
        (progress) => updateUpload(type, { progress }),
      )

      const completeResponse = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete-upload',
          documentType: type,
        }),
      })
      const completeBody = (await completeResponse.json()) as {
        error?: { message?: string }
      }
      if (!completeResponse.ok) {
        throw new Error(
          completeBody.error?.message || 'The upload could not be verified.',
        )
      }

      setRequirements((current) =>
        current.map((requirement) =>
          requirement.type === type
            ? {
                ...requirement,
                file: {
                  filename: file.name,
                  contentType: file.type,
                  sizeBytes: file.size,
                  status: 'uploaded',
                  scanStatus: 'pending',
                  scanResult: null,
                  scanCheckedAt: null,
                  uploadedAt: new Date().toISOString(),
                },
              }
            : requirement,
        ),
      )
      updateUpload(type, { progress: 100, error: '' })
    } catch (error) {
      updateUpload(type, {
        error:
          error instanceof Error
            ? error.message
            : 'The file could not be uploaded.',
        progress: 0,
      })
    }
  }

  const downloadDocument = async (type: string) => {
    updateUpload(type, { error: '' })
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-download',
          documentType: type,
        }),
      })
      const body = (await response.json()) as {
        downloadUrl?: string
        error?: { message?: string }
      }
      if (!response.ok || !body.downloadUrl) {
        throw new Error(
          body.error?.message || 'A secure download could not be created.',
        )
      }
      window.location.assign(body.downloadUrl)
    } catch (error) {
      updateUpload(type, {
        error:
          error instanceof Error
            ? error.message
            : 'The document could not be downloaded.',
      })
    }
  }

  const returnToStream = async () => {
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set-current-step',
        currentStep: 'stream',
      }),
    })
    if (!response.ok) {
      const body = (await response.json()) as {
        error?: { message?: string }
      }
      setPageError(
        body.error?.message || 'Your application step could not be updated.',
      )
      return
    }
    navigate(`/apply/application/${applicationId}/stream`)
  }

  const continueToReview = async () => {
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set-current-step',
        currentStep: 'review',
      }),
    })
    if (!response.ok) {
      const body = (await response.json()) as {
        error?: { message?: string }
      }
      setPageError(
        body.error?.message || 'Your application step could not be updated.',
      )
      return
    }
    navigate(`/apply/application/${applicationId}/review`)
  }

  if (isLoading) {
    return (
      <main className="portal-loading" aria-live="polite">
        <span />
        <p>Loading supporting documents…</p>
      </main>
    )
  }

  if (pageError && !stream) {
    return (
      <main className="portal-state-page">
        <p className="eyebrow">Application portal</p>
        <h1>We could not open this application.</h1>
        <p>{pageError}</p>
        <Link to="/apply/dashboard">Return to dashboard</Link>
      </main>
    )
  }

  const completedCount = requirements.filter(
    ({ file }) => file?.status === 'uploaded',
  ).length

  return (
    <main className="application-form-page">
      <header className="portal-header">
        <nav className="portal-nav" aria-label="Application form navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <div className="document-count" aria-live="polite">
            {completedCount} of {requirements.length} uploaded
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
            {['Child', 'Parent or guardian', 'Stream details'].map(
              (label) => (
                <li className="complete" key={label}>
                  <span>✓</span>
                  <div>
                    <strong>{label}</strong>
                    <small>Completed</small>
                  </div>
                </li>
              ),
            )}
            <li className="current">
              <span>4</span>
              <div>
                <strong>Documents</strong>
                <small>Current section</small>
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

        <section className="child-form-section" aria-labelledby="documents-heading">
          <div className="mobile-form-progress">
            <span>Step 4 of 6</span>
            <strong>Supporting documents</strong>
          </div>
          <p className="eyebrow">Supporting documents</p>
          <h1 id="documents-heading">Upload clear copies.</h1>
          <p className="form-introduction">
            Upload PDF, JPG, or PNG files up to 10 MB each. Documents are sent
            directly to private, encrypted storage and are never given public
            URLs.
          </p>

          {pageError ? (
            <p className="portal-error" role="alert">
              {pageError}
            </p>
          ) : null}

          <div className="document-upload-list">
            {requirements.map((requirement, index) => {
              const upload = uploads[requirement.type]
              const isUploading =
                Boolean(upload?.progress) && upload.progress < 100
              const inputId = `document-${requirement.type}`

              return (
                <article className="document-upload-card" key={requirement.type}>
                  <div className="document-number">
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="document-upload-copy">
                    <h2>{requirement.label}</h2>
                    <p>{requirement.guidance}</p>
                    {requirement.file?.status === 'uploaded' ? (
                      <div className="uploaded-file">
                        <strong>{requirement.file.filename}</strong>
                        <span>
                          {formatFileSize(requirement.file.sizeBytes)} ·
                          Uploaded securely
                        </span>
                        <small>
                          {requirement.file.scanStatus === 'clean'
                            ? 'Security scan complete'
                            : requirement.file.scanStatus === 'infected'
                              ? 'Security threat found — replace this file'
                              : requirement.file.scanStatus === 'error'
                                ? 'Security scan could not complete — replace this file'
                                : 'Security scan pending before final submission'}
                        </small>
                      </div>
                    ) : null}
                    {isUploading ? (
                      <div
                        className="upload-progress"
                        aria-label={`${upload.progress}% uploaded`}
                      >
                        <span style={{ width: `${upload.progress}%` }} />
                      </div>
                    ) : null}
                    {upload?.error ? (
                      <p className="document-error" role="alert">
                        {upload.error}
                      </p>
                    ) : null}
                  </div>
                  <div className="document-upload-actions">
                    <input
                      id={inputId}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      disabled={isUploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) {
                          void uploadDocument(requirement.type, file)
                        }
                        event.target.value = ''
                      }}
                    />
                    <label htmlFor={inputId}>
                      {requirement.file ? 'Replace file' : 'Choose file'}
                    </label>
                    {requirement.file?.status === 'uploaded' &&
                    requirement.file.scanStatus === 'clean' ? (
                      <button
                        type="button"
                        onClick={() => downloadDocument(requirement.type)}
                      >
                        Download
                      </button>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </div>

          <div className="form-actions">
            <button
              className="secondary-action"
              type="button"
              onClick={returnToStream}
            >
              ← Back to stream details
            </button>
            <button
              type="button"
              onClick={() => navigate('/apply/dashboard')}
            >
              Save and return to dashboard
            </button>
            <button type="button" onClick={continueToReview}>
              Review application →
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

export default DocumentUploadsPage
