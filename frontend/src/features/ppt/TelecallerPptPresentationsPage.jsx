import { useEffect, useState } from 'react'
import Icon from '../dashboard/components/Icon'
import formatDateTime from '../../utils/formatDateTime'
import { loadSubmittedPptEntries, PPT_UPDATED_EVENT } from './pptStorage'

function formatSubmittedTimestamp(value, fallbackDate) {
  const target = value || fallbackDate
  if (!target) return '—'
  if (value) {
    return formatDateTime(value, 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }, { fallback: target, assumedOffset: '+05:30' })
  }
  return formatDateTime(fallbackDate, undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }, { fallback: fallbackDate, assumedOffset: '+05:30' })
}

function getMapsUrl(locationText) {
  const match = String(locationText || '').trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (!match) return ''
  return `https://www.google.com/maps?q=${encodeURIComponent(`${match[1]},${match[2]}`)}`
}

export default function TelecallerPptPresentationsPage({ user }) {
  const [entries, setEntries] = useState(() => loadSubmittedPptEntries(user?.id))
  const [selectedEntryId, setSelectedEntryId] = useState(null)

  useEffect(() => {
    const syncEntries = () => {
      setEntries(loadSubmittedPptEntries(user?.id))
    }
    window.addEventListener(PPT_UPDATED_EVENT, syncEntries)
    window.addEventListener('storage', syncEntries)
    return () => {
      window.removeEventListener(PPT_UPDATED_EVENT, syncEntries)
      window.removeEventListener('storage', syncEntries)
    }
  }, [user?.id])

  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId) || null

  if (selectedEntry?.submission) {
    const sub = selectedEntry.submission
    const images = Array.isArray(sub.images) ? sub.images : []
    const mapsUrl = getMapsUrl(sub.location)

    return (
      <section className="telecaller-ppt-presentations-page" aria-label="PPT Presentation Details">
        <div className="telecaller-ppt-presentations-top">
          <button
            type="button"
            className="ppt-presentation-back-btn"
            onClick={() => setSelectedEntryId(null)}
          >
            <Icon name="left" size={15} />
            <span>Back</span>
          </button>
          <div>
            <span className="mini-label">Telecaller Workspace</span>
            <h1>{sub.name || 'PPT Details'}</h1>
          </div>
        </div>

        <div className="ppt-presentation-detail-wrap">
          <table className="ppt-presentation-detail-table" aria-label="Uploaded PPT submission details">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Uploaded Details</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Name</th>
                <td><strong>{sub.name || '—'}</strong></td>
              </tr>
              <tr>
                <th scope="row">Mobile Number</th>
                <td>
                  {sub.mobileNumber ? (
                    <a className="ppt-detail-link" href={`tel:${sub.mobileNumber}`}>
                      {sub.mobileNumber}
                    </a>
                  ) : '—'}
                </td>
              </tr>
              <tr>
                <th scope="row">Location</th>
                <td>
                  <div className="ppt-detail-location-cell">
                    <span>{sub.location || '—'}</span>
                    {mapsUrl && (
                      <a
                        className="ppt-detail-map-link"
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Map
                      </a>
                    )}
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">Submitted</th>
                <td>{formatSubmittedTimestamp(sub.submittedAt, selectedEntry.date)}</td>
              </tr>
              <tr>
                <th scope="row">Images ({images.length})</th>
                <td>
                  {images.length === 0 ? (
                    <span className="ppt-detail-muted">No images uploaded</span>
                  ) : (
                    <div className="ppt-detail-images-grid">
                      {images.map((img, idx) => (
                        <figure key={img.id || `${img.name}-${idx}`} className="ppt-detail-image-card">
                          {img.dataUrl ? (
                            <img src={img.dataUrl} alt={img.name || `PPT photo ${idx + 1}`} />
                          ) : (
                            <div className="ppt-detail-image-fallback">
                              <Icon name="file" size={18} />
                            </div>
                          )}
                          <figcaption>{img.name || `Image ${idx + 1}`}</figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  return (
    <section className="telecaller-ppt-presentations-page" aria-label="PPT Presentations">
      <header className="telecaller-ppt-presentations-header">
        <div>
          <span className="mini-label">Telecaller Workspace</span>
          <h1>PPT Presentations</h1>
        </div>
        <span className="ppt-presentations-count">
          {entries.length} {entries.length === 1 ? 'record' : 'records'}
        </span>
      </header>

      {entries.length === 0 ? (
        <div className="ppt-presentations-empty" role="status">
          No PPT presentations submitted yet. Use the <strong>+ PPT</strong> icon at the bottom to upload details.
        </div>
      ) : (
        <div className="ppt-presentations-table-wrap">
          <table className="ppt-presentations-list-table" aria-label="Submitted PPT presentations">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <div className="ppt-presentation-name-cell">
                      <strong>{entry.submission?.name || 'Customer'}</strong>
                      <small>{formatSubmittedTimestamp(entry.submission?.submittedAt, entry.date)}</small>
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ppt-presentation-view-btn"
                      onClick={() => setSelectedEntryId(entry.id)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
