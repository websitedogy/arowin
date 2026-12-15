import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import Icon from '../dashboard/components/Icon'
import TelecallerPptTracker from './TelecallerPptTracker'

const MAX_PPT_BYTES = 26_214_400
const ALLOWED_EXTENSIONS = ['pdf', 'ppt', 'pptx']

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatUploadedAt(value) {
  if (!value) return 'Recently uploaded'
  return formatDateTime(value, 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }, { fallback: value, assumedOffset: '+05:30' })
}

function getFileExtension(name = '') {
  const parts = String(name).toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

export default function PptPage({ user }) {
  const isSubEditor = user?.role === 'sub_editor'
  const isTelecaller = user?.role === 'telecaller'
  const [ppt, setPpt] = useState(null)
  const [history, setHistory] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [showCompanySlides, setShowCompanySlides] = useState(false)
  const fileInputRef = useRef(null)
  const stageRef = useRef(null)
  const previewRequestId = useRef(0)

  useEffect(() => {
    if (!previewUrl) return undefined
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const loadPreview = useCallback(async (currentPpt) => {
    const requestId = previewRequestId.current + 1
    previewRequestId.current = requestId
    setPreviewError('')
    setPreviewUrl('')

    if (!currentPpt?.canPreviewInline) {
      setIsLoadingPreview(false)
      return
    }

    setIsLoadingPreview(true)
    try {
      const blob = await apiRequest('/ppt/file', { responseType: 'blob' })
      if (requestId === previewRequestId.current) {
        setPreviewUrl(URL.createObjectURL(blob))
      }
    } catch (requestError) {
      if (requestId === previewRequestId.current) {
        setPreviewError(requestError.message)
      }
    } finally {
      if (requestId === previewRequestId.current) {
        setIsLoadingPreview(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    apiRequest('/ppt')
      .then((result) => {
        if (!active) return
        setPpt(result.ppt || null)
        setHistory(Array.isArray(result.history) ? result.history : [])
        if (result.ppt?.canPreviewInline) {
          loadPreview(result.ppt)
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [loadPreview])

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null
    setError('')
    setMessage('')
    if (!file) {
      setSelectedFile(null)
      return
    }

    const extension = getFileExtension(file.name)
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setError('Choose a PDF, PPT, or PPTX presentation file.')
      setSelectedFile(null)
      event.target.value = ''
      return
    }
    if (file.size < 1 || file.size > MAX_PPT_BYTES) {
      setError('Presentation file must be smaller than 25 MB.')
      setSelectedFile(null)
      event.target.value = ''
      return
    }

    setSelectedFile(file)
  }

  const handleUpload = async (event) => {
    event.preventDefault()
    if (!selectedFile) {
      setError('Choose a PDF, PPT, or PPTX presentation file to upload.')
      return
    }

    setError('')
    setMessage('')
    setIsUploading(true)
    const body = new FormData()
    body.append('ppt_file', selectedFile)

    try {
      const result = await apiRequest('/ppt', { method: 'POST', body })
      setPpt(result.ppt || null)
      setHistory(Array.isArray(result.history) ? result.history : [])
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setMessage(result.message || 'Presentation uploaded successfully.')
      loadPreview(result.ppt || null)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsUploading(false)
    }
  }

  const handleDownload = async () => {
    if (!ppt) return
    setError('')
    setIsDownloading(true)
    try {
      const blob = await apiRequest('/ppt/file?download=1', { responseType: 'blob' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = ppt.originalName || 'presentation.pdf'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsDownloading(false)
    }
  }

  const handleFullscreen = () => {
    if (!stageRef.current) return
    if (document.fullscreenElement) {
      document.exitFullscreen?.()
    } else {
      stageRef.current.requestFullscreen?.()
    }
  }

  const workspaceLabel = user?.role === 'sub_editor'
    ? 'Sub Editor Workspace'
    : user?.role === 'team_leader'
      ? 'Team Leader Workspace'
      : 'Telecaller Workspace'

  if (isTelecaller) {
    return (
      <section className="ppt-workspace-page telecaller-ppt-page">
        <TelecallerPptTracker
          key={user?.id || 'guest'}
          user={user}
          companyPpt={ppt}
          showSlides={showCompanySlides}
          onToggleSlides={() => setShowCompanySlides((value) => !value)}
        />
        {showCompanySlides && ppt && (
          <article className="dashboard-panel ppt-viewer-panel">
            <div className="ppt-file-meta">
              <div className="ppt-file-title">
                <span className="ppt-file-badge">{(ppt.extension || 'pdf').toUpperCase()}</span>
                <div>
                  <strong>{ppt.originalName}</strong>
                  <small>
                    {formatFileSize(ppt.size)} · Updated {formatUploadedAt(ppt.uploadedAt)}
                  </small>
                </div>
              </div>
              <div className="ppt-workspace-actions">
                <button
                  type="button"
                  className="budget-primary-button"
                  onClick={handleDownload}
                  disabled={isDownloading}
                >
                  {isDownloading ? 'Preparing…' : 'Download PPT'}
                </button>
              </div>
            </div>

            {ppt.canPreviewInline && previewUrl ? (
              <div className="ppt-preview-stage" ref={stageRef}>
                <iframe
                  className="ppt-preview-frame"
                  src={`${previewUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                  title={ppt.originalName || 'Presentation preview'}
                />
              </div>
            ) : null}
          </article>
        )}
      </section>
    )
  }

  return (
    <section className="ppt-workspace-page">
      <header className="ppt-workspace-header">
        <div>
          <span className="mini-label">{workspaceLabel}</span>
          <h1>Presentation (PPT)</h1>
          <p>View or download the latest company presentation slides.</p>
        </div>
        {ppt && (
          <div className="ppt-workspace-actions">
            {ppt.canPreviewInline && previewUrl && (
              <button type="button" className="budget-secondary-button" onClick={handleFullscreen}>
                Fullscreen
              </button>
            )}
            <button
              type="button"
              className="budget-primary-button"
              onClick={handleDownload}
              disabled={isDownloading}
            >
              {isDownloading ? 'Preparing…' : 'Download PPT'}
            </button>
          </div>
        )}
      </header>

      {error && <p className="dashboard-data-error" role="alert">{error}</p>}
      {message && <p className="joining-letter-message" role="status">{message}</p>}

      {isSubEditor && (
        <article className="dashboard-panel ppt-upload-card">
          <div className="ppt-upload-copy">
            <span className="ppt-upload-icon"><Icon name="presentation" size={22} /></span>
            <div>
              <h2>{ppt ? 'Update Presentation' : 'Upload Presentation'}</h2>
              <p>Upload a PDF (recommended for instant in-app preview) or PPT / PPTX file up to 25 MB.</p>
            </div>
          </div>
          <form className="ppt-upload-form" onSubmit={handleUpload}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              aria-label="Choose presentation file"
              onChange={handleFileChange}
              required
            />
            <button type="submit" className="budget-primary-button" disabled={isUploading || !selectedFile}>
              {isUploading ? 'Uploading…' : ppt ? 'Replace PPT' : 'Upload PPT'}
            </button>
          </form>
        </article>
      )}

      <article className="dashboard-panel ppt-viewer-panel">
        {isLoading ? (
          <p className="ppt-status-message" role="status">Loading presentation…</p>
        ) : !ppt ? (
          <div className="ppt-empty-state">
            <span className="ppt-empty-icon"><Icon name="presentation" size={28} /></span>
            <strong>No presentation uploaded yet</strong>
            <p>
              {isSubEditor
                ? 'Upload a PDF or PowerPoint file above so Team Leaders and Telecallers can view it.'
                : 'Once a Sub Editor or Admin uploads the presentation, it will appear here.'}
            </p>
          </div>
        ) : (
          <>
            <div className="ppt-file-meta">
              <div className="ppt-file-title">
                <span className="ppt-file-badge">{(ppt.extension || 'pdf').toUpperCase()}</span>
                <div>
                  <strong>{ppt.originalName}</strong>
                  <small>
                    {formatFileSize(ppt.size)} · Updated {formatUploadedAt(ppt.uploadedAt)}
                    {ppt.uploadedBy ? ` · by ${ppt.uploadedBy}` : ''}
                  </small>
                </div>
              </div>
            </div>

            {ppt.canPreviewInline ? (
              <div className="ppt-preview-stage" ref={stageRef}>
                {isLoadingPreview ? (
                  <p className="ppt-status-message" role="status">Opening presentation preview…</p>
                ) : previewError ? (
                  <p className="dashboard-data-error" role="alert">{previewError}</p>
                ) : previewUrl ? (
                  <iframe
                    className="ppt-preview-frame"
                    src={`${previewUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                    title={ppt.originalName || 'Presentation preview'}
                  />
                ) : null}
              </div>
            ) : (
              <div className="ppt-empty-state">
                <span className="ppt-empty-icon"><Icon name="presentation" size={28} /></span>
                <strong>Ready to download ({(ppt.extension || 'ppt').toUpperCase()})</strong>
                <p>PowerPoint files open externally on your device. Click Download PPT above to view the slides.</p>
              </div>
            )}
          </>
        )}
      </article>

      {isSubEditor && history.length > 0 && (
        <article className="dashboard-panel ppt-history-panel">
          <h2>Recent Presentation History</h2>
          <ul className="ppt-history-list">
            {history.slice(0, 6).map((item, index) => (
              <li key={item.id || `${item.uploadedAt}-${index}`}>
                <div>
                  <strong>{item.originalName}</strong>
                  <small>
                    {item.action === 'replaced' ? 'Replaced' : 'Uploaded'} by {item.uploadedBy || 'Admin'} · {formatUploadedAt(item.uploadedAt)}
                  </small>
                </div>
                <span>{formatFileSize(item.size)}</span>
              </li>
            ))}
          </ul>
        </article>
      )}
    </section>
  )
}
