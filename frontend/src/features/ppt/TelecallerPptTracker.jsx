import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../dashboard/components/Icon'

const MAX_IMAGES = 5
const DEFAULT_DAY_COUNT = 4

function getStorageKey(userId) {
  return `arowin_telecaller_ppt_tracker_v1_${userId || 'guest'}`
}

function getTodayIsoDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}`
}

function addDaysIso(isoDate, offsetDays) {
  const [year, month, day] = String(isoDate).split('-').map(Number)
  const utc = Date.UTC(year, (month || 1) - 1, (day || 1) + offsetDays)
  return new Date(utc).toISOString().slice(0, 10)
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return '—'
  const parsed = new Date(`${isoDate}T00:00:00+05:30`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(parsed)
}

function createDefaultEntries() {
  const today = getTodayIsoDate()
  return Array.from({ length: DEFAULT_DAY_COUNT }, (_, index) => ({
    id: `ppt-default-${index + 1}`,
    date: addDaysIso(today, index),
    submission: null,
  }))
}

function loadSavedEntries(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return createDefaultEntries()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDefaultEntries()
    }
    return parsed
  } catch {
    return createDefaultEntries()
  }
}

function saveEntries(storageKey, entries) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(entries))
    return true
  } catch {
    // Strip heavy image previews if localStorage quota is tight so submission metadata still persists
    try {
      const compact = entries.map((entry) => (
        entry.submission
          ? {
              ...entry,
              submission: {
                ...entry.submission,
                images: (entry.submission.images || []).map((img) => ({
                  id: img.id,
                  name: img.name,
                  dataUrl: '',
                })),
              },
            }
          : entry
      ))
      window.localStorage.setItem(storageKey, JSON.stringify(compact))
      return true
    } catch {
      return false
    }
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read image file.'))
    reader.readAsDataURL(file)
  })
}

async function compressImagePreview(file) {
  const rawUrl = await readFileAsDataUrl(file)
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return rawUrl
  }

  const probeCanvas = document.createElement('canvas')
  if (!probeCanvas.getContext?.('2d')) {
    return rawUrl
  }

  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(rawUrl), 1500)
    const img = new Image()
    img.onload = () => {
      window.clearTimeout(timer)
      try {
        const maxSide = 640
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext?.('2d')
        if (!ctx) {
          finish(rawUrl)
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const compressed = canvas.toDataURL('image/jpeg', 0.72)
        finish(compressed && compressed.startsWith('data:') ? compressed : rawUrl)
      } catch {
        finish(rawUrl)
      }
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      finish(rawUrl)
    }
    img.src = rawUrl
  })
}

export default function TelecallerPptTracker({ user, companyPpt = null, onToggleSlides = null, showSlides = false }) {
  const storageKey = useMemo(() => getStorageKey(user?.id), [user?.id])
  const [entries, setEntries] = useState(() => loadSavedEntries(storageKey))
  const [activeEntryId, setActiveEntryId] = useState(null)
  const [formName, setFormName] = useState('')
  const [formMobile, setFormMobile] = useState('')
  const [formLocation, setFormLocation] = useState('')
  const [formImages, setFormImages] = useState([])
  const [formError, setFormError] = useState('')
  const [isLocating, setIsLocating] = useState(false)
  const [locationHint, setLocationHint] = useState('')
  const [isAddingRow, setIsAddingRow] = useState(false)
  const [newRowDate, setNewRowDate] = useState('')
  const imageInputRef = useRef(null)

  const activeEntry = useMemo(
    () => entries.find((entry) => entry.id === activeEntryId) || null,
    [activeEntryId, entries],
  )

  const submittedCount = entries.filter((entry) => Boolean(entry.submission)).length
  const dueCount = entries.length - submittedCount

  const fetchCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationHint('GPS is unavailable. Enter your current location manually.')
      return
    }

    setIsLocating(true)
    setLocationHint('Fetching current GPS location…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`
        setFormLocation(coords)
        setLocationHint('Current GPS location captured.')
        setIsLocating(false)
      },
      () => {
        setLocationHint('Could not auto-detect GPS. Allow location or enter manually.')
        setIsLocating(false)
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
    )
  }

  const openUnlockModal = (entry) => {
    setActiveEntryId(entry.id)
    setFormName(entry.submission?.name || '')
    setFormMobile(entry.submission?.mobileNumber || '')
    setFormLocation(entry.submission?.location || '')
    setFormImages(entry.submission?.images || [])
    setFormError('')
    setLocationHint('')
    if (!entry.submission?.location) {
      fetchCurrentLocation()
    }
  }

  const closeUnlockModal = () => {
    setActiveEntryId(null)
    setFormError('')
    setLocationHint('')
    setIsLocating(false)
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  useEffect(() => {
    if (!activeEntry) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onEscape = (event) => {
      if (event.key === 'Escape') closeUnlockModal()
    }
    window.addEventListener('keydown', onEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onEscape)
    }
  }, [activeEntry])

  const handleImageSelect = async (event) => {
    const files = Array.from(event.target.files || [])
    setFormError('')
    if (!files.length) return

    const remainingSlots = MAX_IMAGES - formImages.length
    if (remainingSlots <= 0) {
      setFormError(`You can upload up to ${MAX_IMAGES} images maximum.`)
      event.target.value = ''
      return
    }

    const acceptedFiles = files.slice(0, remainingSlots)
    if (files.length > remainingSlots) {
      setFormError(`Only up to ${MAX_IMAGES} images can be attached. Extra files were skipped.`)
    }

    const loaded = []
    for (let index = 0; index < acceptedFiles.length; index += 1) {
      const file = acceptedFiles[index]
      if (!file.type?.startsWith('image/') && !/\.(png|jpe?g|webp|gif|heic)$/i.test(file.name || '')) {
        continue
      }
      const dataUrl = await compressImagePreview(file)
      loaded.push({
        id: `img-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || `image-${index + 1}.jpg`,
        dataUrl,
      })
    }

    if (loaded.length > 0) {
      setFormImages((prev) => [...prev, ...loaded].slice(0, MAX_IMAGES))
    }
    event.target.value = ''
  }

  const handleRemoveImage = (imageId) => {
    setFormImages((prev) => prev.filter((item) => item.id !== imageId))
  }

  const handleSubmitUnlock = (event) => {
    event.preventDefault()
    const trimmedName = formName.trim()
    const trimmedMobile = formMobile.trim()
    const trimmedLocation = formLocation.trim()

    if (!trimmedName) {
      setFormError('Enter name.')
      return
    }
    const digitCount = trimmedMobile.replace(/\D/g, '').length
    if (digitCount < 10) {
      setFormError('Enter a valid mobile number (at least 10 digits).')
      return
    }
    if (!trimmedLocation) {
      setFormError('Capture or enter current location.')
      return
    }

    const nextEntries = entries.map((entry) => (
      entry.id === activeEntry.id
        ? {
            ...entry,
            submission: {
              name: trimmedName,
              mobileNumber: trimmedMobile,
              location: trimmedLocation,
              images: formImages.slice(0, MAX_IMAGES),
              submittedAt: new Date().toISOString(),
            },
          }
        : entry
    ))

    setEntries(nextEntries)
    saveEntries(storageKey, nextEntries)
    closeUnlockModal()
  }

  const handleOpenAddRow = () => {
    const lastDate = entries[entries.length - 1]?.date || getTodayIsoDate()
    setNewRowDate(addDaysIso(lastDate, 1))
    setIsAddingRow(true)
  }

  const handleConfirmAddRow = (event) => {
    event.preventDefault()
    const chosenDate = newRowDate || getTodayIsoDate()
    const nextEntry = {
      id: `ppt-${chosenDate}-${Date.now()}`,
      date: chosenDate,
      submission: null,
    }
    const nextEntries = [...entries, nextEntry]
    setEntries(nextEntries)
    saveEntries(storageKey, nextEntries)
    setIsAddingRow(false)
  }

  return (
    <div className="telecaller-ppt-tracker">
      <div className="telecaller-ppt-header-row">
        <div>
          <span className="mini-label">Telecaller Workspace</span>
          <h1>PPT Schedule</h1>
        </div>
        {companyPpt && onToggleSlides && (
          <button
            type="button"
            className="telecaller-ppt-slides-btn"
            onClick={onToggleSlides}
          >
            {showSlides ? 'Hide Slides' : 'Company PPT'}
          </button>
        )}
      </div>

      <div className="telecaller-ppt-summary-row" role="region" aria-label="PPT summary">
        <div className="telecaller-ppt-stat-tab tone-total">
          <span className="telecaller-ppt-stat-label">Total PPTs</span>
          <strong className="telecaller-ppt-stat-value">{submittedCount}</strong>
          <small className="telecaller-ppt-stat-meta">{entries.length} days scheduled</small>
        </div>
        <div className="telecaller-ppt-stat-tab tone-dues">
          <span className="telecaller-ppt-stat-label">Dues</span>
          <strong className="telecaller-ppt-stat-value">{dueCount}</strong>
          <small className="telecaller-ppt-stat-meta">{dueCount === 0 ? 'All unlocked' : 'Pending unlock'}</small>
        </div>
      </div>

      <table className="telecaller-ppt-table" aria-label="PPT unlock schedule">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Unlock</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const isUnlocked = Boolean(entry.submission)
            return (
              <tr key={entry.id}>
                <td>
                  <div className="telecaller-ppt-date-cell">
                    <strong>{formatDisplayDate(entry.date)}</strong>
                    {isUnlocked && (
                      <small className="telecaller-ppt-submitted-meta">
                        {entry.submission.name} · {entry.submission.mobileNumber}
                        {entry.submission.images?.length ? ` · ${entry.submission.images.length} img` : ''}
                      </small>
                    )}
                  </div>
                </td>
                <td>
                  <button
                    type="button"
                    className={`telecaller-ppt-unlock-btn${isUnlocked ? ' is-unlocked' : ''}`}
                    onClick={() => openUnlockModal(entry)}
                  >
                    {isUnlocked ? 'Unlocked' : 'Unlock'}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="telecaller-ppt-table-footer">
        {isAddingRow ? (
          <form className="telecaller-ppt-add-row-form" onSubmit={handleConfirmAddRow}>
            <input
              type="date"
              value={newRowDate}
              onChange={(event) => setNewRowDate(event.target.value)}
              aria-label="New PPT date"
              required
            />
            <button type="submit" className="telecaller-ppt-add-confirm-btn">Add</button>
            <button
              type="button"
              className="telecaller-ppt-add-cancel-btn"
              onClick={() => setIsAddingRow(false)}
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="telecaller-ppt-add-btn"
            onClick={handleOpenAddRow}
            aria-label="Add date and unlock row"
            title="Add Date & Unlock"
          >
            <Icon name="plus" size={20} />
          </button>
        )}
      </div>

      {activeEntry && createPortal(
        <div
          className="telecaller-ppt-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeUnlockModal()
          }}
        >
          <section
            className="telecaller-ppt-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="telecaller-ppt-modal-title"
          >
            <header className="telecaller-ppt-modal-header">
              <div>
                <span>PPT Unlock</span>
                <h2 id="telecaller-ppt-modal-title">{formatDisplayDate(activeEntry.date)}</h2>
              </div>
              <button
                type="button"
                className="telecaller-ppt-modal-close"
                onClick={closeUnlockModal}
                aria-label="Close PPT unlock modal"
              >
                <Icon name="close" size={17} />
              </button>
            </header>

            {formError && <p className="telecaller-ppt-modal-error" role="alert">{formError}</p>}

            <form className="telecaller-ppt-modal-form" onSubmit={handleSubmitUnlock}>
              <label>
                <span>Name</span>
                <input
                  type="text"
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  placeholder="Enter full name"
                  required
                />
              </label>

              <label>
                <span>Mobile Number</span>
                <input
                  type="tel"
                  value={formMobile}
                  onChange={(event) => setFormMobile(event.target.value)}
                  placeholder="Enter mobile number"
                  required
                />
              </label>

              <label>
                <span>Current Location</span>
                <div className="telecaller-ppt-location-row">
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(event) => setFormLocation(event.target.value)}
                    placeholder="Latitude, Longitude or address"
                    required
                  />
                  <button
                    type="button"
                    className="telecaller-ppt-gps-btn"
                    onClick={fetchCurrentLocation}
                    disabled={isLocating}
                  >
                    <Icon name="mapPin" size={14} />
                    <span>{isLocating ? 'Locating…' : 'GPS'}</span>
                  </button>
                </div>
                {locationHint && <small className="telecaller-ppt-location-hint">{locationHint}</small>}
              </label>

              <div className="telecaller-ppt-images-field">
                <div className="telecaller-ppt-images-head">
                  <span>Upload Images (up to {MAX_IMAGES})</span>
                  <small>{formImages.length} / {MAX_IMAGES}</small>
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  aria-label="Upload up to 5 images"
                  onChange={handleImageSelect}
                  disabled={formImages.length >= MAX_IMAGES}
                />
                {formImages.length > 0 && (
                  <div className="telecaller-ppt-image-previews">
                    {formImages.map((img) => (
                      <div key={img.id} className="telecaller-ppt-image-thumb">
                        {img.dataUrl ? (
                          <img src={img.dataUrl} alt={img.name} />
                        ) : (
                          <span>{img.name}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(img.id)}
                          aria-label={`Remove ${img.name}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="telecaller-ppt-modal-actions">
                <button
                  type="button"
                  className="telecaller-ppt-cancel-btn"
                  onClick={closeUnlockModal}
                >
                  Cancel
                </button>
                <button type="submit" className="telecaller-ppt-submit-btn">
                  Submit
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </div>
  )
}
