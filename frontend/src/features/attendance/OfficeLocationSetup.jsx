import { useEffect, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import Icon from '../dashboard/components/Icon'

const localToday = () => {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

const getBrowserCoordinates = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('Location access is not available in this browser.'))
    return
  }

  navigator.geolocation.getCurrentPosition(
    (position) => resolve({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
    }),
    (error) => reject(new Error(error.code === error.PERMISSION_DENIED
      ? 'Allow location access in your browser to capture current office coordinates.'
      : 'Could not read current GPS coordinates. Try again or enter coordinates manually.')),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
  )
})

function OfficeGeofenceSettings() {
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [radiusMeters, setRadiusMeters] = useState('200')
  const [savedLocation, setSavedLocation] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/attendance/office-location')
      .then((result) => {
        if (!active) return
        const location = result.officeLocation
        if (location) {
          setSavedLocation(location)
          setAddress(location.address ?? '')
          setLatitude(String(location.latitude ?? ''))
          setLongitude(String(location.longitude ?? ''))
          setRadiusMeters(String(location.radiusMeters ?? 200))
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
  }, [])

  const captureCurrentLocation = async () => {
    setError('')
    setNotice('')
    setIsLocating(true)
    try {
      const coords = await getBrowserCoordinates()
      setLatitude(coords.latitude.toFixed(7))
      setLongitude(coords.longitude.toFixed(7))
      setGpsAccuracy(Math.round(coords.accuracy))
      if (!address.trim()) {
        setAddress('Office Location')
      }
      setNotice('Current GPS coordinates captured. Review and save changes.')
    } catch (locationError) {
      setError(locationError.message)
    } finally {
      setIsLocating(false)
    }
  }

  const saveOfficeLocation = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')

    const parsedLatitude = Number(latitude)
    const parsedLongitude = Number(longitude)
    const parsedRadius = Number(radiusMeters)

    if (!address.trim()) {
      setError('Enter an office address or location label.')
      return
    }
    if (latitude.trim() === '' || !Number.isFinite(parsedLatitude) || parsedLatitude < -90 || parsedLatitude > 90) {
      setError('Enter a valid latitude between -90 and 90.')
      return
    }
    if (longitude.trim() === '' || !Number.isFinite(parsedLongitude) || parsedLongitude < -180 || parsedLongitude > 180) {
      setError('Enter a valid longitude between -180 and 180.')
      return
    }
    if (radiusMeters.trim() === '' || !Number.isFinite(parsedRadius) || parsedRadius < 10 || parsedRadius > 50000) {
      setError('Attendance radius must be between 10 and 50000 meters.')
      return
    }

    setIsSaving(true)
    try {
      const result = await apiRequest('/attendance/office-location', {
        method: 'POST',
        body: {
          address: address.trim(),
          latitude: parsedLatitude,
          longitude: parsedLongitude,
          radiusMeters: Math.round(parsedRadius),
        },
      })
      const updated = result.officeLocation
      setSavedLocation(updated)
      setAddress(updated.address ?? address.trim())
      setLatitude(String(updated.latitude ?? parsedLatitude))
      setLongitude(String(updated.longitude ?? parsedLongitude))
      setRadiusMeters(String(updated.radiusMeters ?? Math.round(parsedRadius)))
      setNotice(`Office location and ${updated.radiusMeters} m attendance radius saved.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  const hasValidPreviewCoords = latitude.trim() !== ''
    && longitude.trim() !== ''
    && Number.isFinite(Number(latitude))
    && Number.isFinite(Number(longitude))
    && Number(latitude) >= -90
    && Number(latitude) <= 90
    && Number(longitude) >= -180
    && Number(longitude) <= 180

  return (
    <article className="dashboard-panel attendance-holiday-manager">
      <div className="panel-title">
        <Icon name="mapPin" size={22} />
        <h2>Office Location &amp; Attendance Radius</h2>
      </div>

      {error && <p className="budget-error" role="alert">{error}</p>}
      {notice && <p className="office-location-success" role="status">{notice}</p>}

      {isLoading ? (
        <p className="attendance-loading" role="status">Loading office location settings…</p>
      ) : (
        <form className="office-location-form" onSubmit={saveOfficeLocation}>
          <label className="office-location-address-field">
            <span>Office address / location label</span>
            <input
              type="text"
              maxLength="255"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="e.g. Arowin Office, Khammam"
              required
              disabled={isSaving}
            />
          </label>

          <div className="office-location-grid">
            <label>
              <span>Office latitude</span>
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                placeholder="e.g. 17.2589440"
                required
                disabled={isSaving}
              />
            </label>
            <label>
              <span>Office longitude</span>
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                placeholder="e.g. 80.1392630"
                required
                disabled={isSaving}
              />
            </label>
            <label>
              <span>Allowed radius (meters)</span>
              <input
                type="number"
                step="1"
                min="10"
                max="50000"
                value={radiusMeters}
                onChange={(event) => setRadiusMeters(event.target.value)}
                placeholder="e.g. 200"
                required
                disabled={isSaving}
              />
            </label>
          </div>

          <div className="office-location-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={captureCurrentLocation}
              disabled={isLocating || isSaving}
            >
              {isLocating ? 'Capturing GPS…' : 'Use Current Location'}
            </button>
            {hasValidPreviewCoords && (
              <a
                className="office-location-map-link"
                href={`https://www.google.com/maps?q=${Number(latitude)},${Number(longitude)}`}
                target="_blank"
                rel="noreferrer"
              >
                Verify Pin on Google Maps
              </a>
            )}
            <button type="submit" className="primary-btn" disabled={isSaving || isLocating}>
              {isSaving ? 'Saving…' : 'Save Location & Radius'}
            </button>
          </div>

          {gpsAccuracy !== null && (
            <small className="office-location-accuracy">Captured device GPS accuracy: ±{gpsAccuracy} m</small>
          )}

          {savedLocation && (
            <div className="office-location-summary">
              <div>
                <span>Active Office Address</span>
                <strong>{savedLocation.address}</strong>
              </div>
              <div>
                <span>Exact Coordinates</span>
                <strong>{Number(savedLocation.latitude).toFixed(7)}, {Number(savedLocation.longitude).toFixed(7)}</strong>
              </div>
              <div>
                <span>Attendance Radius</span>
                <strong>{savedLocation.radiusMeters} meters</strong>
              </div>
              {savedLocation.updatedAt && (
                <div>
                  <span>Last Updated</span>
                  <strong>{formatDateTime(savedLocation.updatedAt, undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }, { assumedOffset: '+05:30' })}</strong>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </article>
  )
}

function PaidHolidaysSettings() {
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [holidays, setHolidays] = useState([])
  const [holidayDate, setHolidayDate] = useState(localToday)
  const [holidayName, setHolidayName] = useState('')
  const [holidayError, setHolidayError] = useState('')
  const [holidayNotice, setHolidayNotice] = useState('')
  const [isSavingHoliday, setIsSavingHoliday] = useState(false)

  useEffect(() => {
    let active = true
    apiRequest('/attendance/holidays')
      .then((result) => {
        if (!active) return
        setHolidays(result.holidays)
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError.message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const saveHoliday = async (event) => {
    event.preventDefault()
    setHolidayError('')
    setHolidayNotice('')
    setIsSavingHoliday(true)
    try {
      const result = await apiRequest('/attendance/holidays', {
        method: 'POST',
        body: { date: holidayDate, name: holidayName },
      })
      setHolidays((current) => [...current.filter((holiday) => holiday.date !== result.holiday.date), result.holiday]
        .sort((first, second) => first.date.localeCompare(second.date)))
      setHolidayName('')
      setHolidayNotice('Paid holiday saved.')
    } catch (requestError) {
      setHolidayError(requestError.message)
    } finally {
      setIsSavingHoliday(false)
    }
  }

  const removeHoliday = async (date) => {
    setHolidayError('')
    setHolidayNotice('')
    try {
      await apiRequest(`/attendance/holidays/${date}`, { method: 'DELETE' })
      setHolidays((current) => current.filter((holiday) => holiday.date !== date))
      setHolidayNotice('Holiday removed.')
    } catch (requestError) {
      setHolidayError(requestError.message)
    }
  }

  return (
    <article className="dashboard-panel attendance-holiday-manager">
      <div className="panel-title">
        <Icon name="calendar" size={22} />
        <h2>Paid festival holidays</h2>
      </div>
      {loadError && <p className="budget-error" role="alert">{loadError}</p>}
      {holidayError && <p className="budget-error" role="alert">{holidayError}</p>}
      {holidayNotice && <p className="office-location-success" role="status">{holidayNotice}</p>}
      <form className="attendance-holiday-form" onSubmit={saveHoliday}>
        <label>
          <span>Holiday date</span>
          <input type="date" value={holidayDate} onChange={(event) => setHolidayDate(event.target.value)} required />
        </label>
        <label>
          <span>Holiday name</span>
          <input
            type="text"
            maxLength="120"
            value={holidayName}
            onChange={(event) => setHolidayName(event.target.value)}
            placeholder="e.g. Diwali"
            required
          />
        </label>
        <button type="submit" className="primary-btn" disabled={isSavingHoliday}>
          {isSavingHoliday ? 'Saving…' : 'Save paid holiday'}
        </button>
      </form>
      <div className="attendance-holiday-list">
        {isLoading ? (
          <p className="attendance-loading" role="status">Loading paid holidays…</p>
        ) : loadError ? null : holidays.length ? holidays.map((holiday) => (
          <div className="attendance-holiday-row" key={holiday.date}>
            <span><strong>{holiday.name}</strong><small>{holiday.date}</small></span>
            <button type="button" className="secondary-btn" onClick={() => removeHoliday(holiday.date)}>Remove</button>
          </div>
        )) : <p className="attendance-loading">No festival holidays added yet.</p>}
      </div>
    </article>
  )
}

export default function OfficeLocationSetup({ section = 'holidays' }) {
  return (
    <section className="office-location-page">
      {section === 'location' ? <OfficeGeofenceSettings /> : <PaidHolidaysSettings />}
    </section>
  )
}
