import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './components/Icon'
import {
  buildOsmTileViewport,
  compassDirection,
  evaluateTrackStep,
  formatDistanceKm,
} from './liveLocationMath'

const MAX_STORED_POINTS = 500
const DEFAULT_CENTER = { latitude: 17.385044, longitude: 78.486671 }

function getTodayKey(userId) {
  const today = new Date().toISOString().slice(0, 10)
  return `arowin_telecaller_live_trip_${userId || 'guest'}_${today}`
}

function loadSavedTrip(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.points)) return null
    return {
      totalMeters: Number(parsed.totalMeters) || 0,
      points: parsed.points,
      heading: Number.isFinite(Number(parsed.heading)) ? Number(parsed.heading) : null,
      lastFix: parsed.lastFix || null,
    }
  } catch {
    return null
  }
}

function saveTrip(storageKey, trip) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify({
      totalMeters: trip.totalMeters,
      points: trip.points.slice(-MAX_STORED_POINTS),
      heading: trip.heading,
      lastFix: trip.lastFix,
    }))
  } catch {
    // Ignore storage quota errors
  }
}

export default function TelecallerLiveMapPanel({ userId }) {
  const storageKey = useMemo(() => getTodayKey(userId), [userId])
  const [trip, setTrip] = useState(() => loadSavedTrip(storageKey) || {
    totalMeters: 0,
    points: [],
    heading: null,
    lastFix: null,
  })
  const [isTracking, setIsTracking] = useState(true)
  const [trackingSession, setTrackingSession] = useState(0)
  const [gpsError, setGpsError] = useState(() => (
    typeof navigator !== 'undefined' && navigator.geolocation
      ? ''
      : 'Live GPS tracking is not supported in this browser.'
  ))
  const [zoom, setZoom] = useState(16)
  const [copiedCoords, setCopiedCoords] = useState(false)
  const [viewportSize, setViewportSize] = useState({ width: 720, height: 340 })
  const stageRef = useRef(null)
  const copyTimerRef = useRef(null)

  useEffect(() => {
    const node = stageRef.current
    if (!node) return undefined

    const updateSize = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
      }
    }

    updateSize()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize)
      observer.observe(node)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [])

  useEffect(() => {
    if (!isTracking || typeof navigator === 'undefined' || !navigator.geolocation) {
      return undefined
    }

    let active = true
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!active) return
        setGpsError('')
        const nextFix = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          heading: Number.isFinite(position.coords.heading) ? position.coords.heading : null,
          speedKmh: Number.isFinite(position.coords.speed) && position.coords.speed >= 0
            ? position.coords.speed * 3.6
            : null,
          timestamp: position.timestamp || Date.now(),
        }

        setTrip((previous) => {
          const lastPoint = previous.points[previous.points.length - 1] || null
          const step = evaluateTrackStep(lastPoint, nextFix)

          let nextPoints = previous.points
          let nextTotalMeters = previous.totalMeters
          let nextHeading = previous.heading

          if (step.accepted) {
            nextPoints = [...previous.points, {
              latitude: nextFix.latitude,
              longitude: nextFix.longitude,
              timestamp: nextFix.timestamp,
            }].slice(-MAX_STORED_POINTS)
            nextTotalMeters = previous.totalMeters + step.stepMeters
            if (step.bearing !== null) nextHeading = step.bearing
          } else if (nextFix.heading !== null && nextFix.heading >= 0 && nextFix.heading <= 360) {
            nextHeading = nextFix.heading
          }

          const updated = {
            totalMeters: nextTotalMeters,
            points: nextPoints,
            heading: nextHeading,
            lastFix: nextFix,
          }
          saveTrip(storageKey, updated)
          return updated
        })
      },
      (error) => {
        if (!active) return
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError('Allow location access in your browser to show live tracking and kilometer counting.')
        } else {
          setGpsError('Waiting for a stable GPS signal. Ensure device location is turned on.')
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    )

    return () => {
      active = false
      navigator.geolocation.clearWatch(watchId)
    }
  }, [isTracking, storageKey, trackingSession])

  const currentPosition = trip.lastFix
    || trip.points[trip.points.length - 1]
    || null
  const effectiveCenter = currentPosition || DEFAULT_CENTER
  const hasLiveFix = Boolean(currentPosition)
  const headingDegrees = trip.heading
  const direction = compassDirection(headingDegrees)
  const speedKmh = trip.lastFix?.speedKmh
  const isMoving = speedKmh !== null && speedKmh !== undefined ? speedKmh >= 1.2 : false

  const { tiles, projectPoint } = useMemo(
    () => buildOsmTileViewport(
      effectiveCenter.latitude,
      effectiveCenter.longitude,
      zoom,
      viewportSize.width,
      viewportSize.height,
    ),
    [effectiveCenter.latitude, effectiveCenter.longitude, viewportSize.height, viewportSize.width, zoom],
  )

  const routeSvgPoints = useMemo(
    () => trip.points
      .map((point) => {
        const projected = projectPoint(point.latitude, point.longitude)
        return `${projected.x.toFixed(1)},${projected.y.toFixed(1)}`
      })
      .join(' '),
    [projectPoint, trip.points],
  )

  const startMarker = trip.points.length > 0
    ? projectPoint(trip.points[0].latitude, trip.points[0].longitude)
    : null
  const currentMarker = currentPosition
    ? projectPoint(currentPosition.latitude, currentPosition.longitude)
    : null

  const handleResetTrip = () => {
    setTrip((previous) => {
      const anchor = previous.lastFix
        ? [{
            latitude: previous.lastFix.latitude,
            longitude: previous.lastFix.longitude,
            timestamp: previous.lastFix.timestamp,
          }]
        : []
      const reset = {
        totalMeters: 0,
        points: anchor,
        heading: previous.heading,
        lastFix: previous.lastFix,
      }
      saveTrip(storageKey, reset)
      return reset
    })
  }

  const handleRetryLocation = () => {
    setGpsError('')
    setIsTracking(true)
    setTrackingSession((value) => value + 1)
  }

  const handleFocusMap = () => {
    setZoom(16)
    stageRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }

  const handleCopyCoords = () => {
    if (!currentPosition || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return
    }
    const text = `${Number(currentPosition.latitude).toFixed(5)}, ${Number(currentPosition.longitude).toFixed(5)}`
    navigator.clipboard.writeText(text).then(() => {
      setCopiedCoords(true)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedCoords(false), 1500)
    }).catch(() => {})
  }

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
  }, [])

  return (
    <article className="telecaller-live-map-panel" aria-label="Live location and distance tracker">
      <header className="live-map-header">
        <div className="live-map-title">
          <span className="live-map-title-icon">
            <Icon name="navigation" size={20} />
          </span>
          <div>
            <div className="live-map-title-row">
              <h2>Live Location &amp; Route Tracker</h2>
              <span className={`live-map-status-pill${isTracking && !gpsError ? ' is-live' : ''}`}>
                <span className="live-map-dot" />
                {isTracking ? (hasLiveFix ? 'Live Tracking' : 'Acquiring GPS') : 'Paused'}
              </span>
            </div>
          </div>
        </div>

        <div className="live-map-actions">
          <button
            type="button"
            className="live-map-btn"
            onClick={() => setIsTracking((value) => !value)}
          >
            {isTracking ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            className="live-map-btn"
            onClick={handleResetTrip}
          >
            Reset KM
          </button>
          {currentPosition && (
            <a
              className="live-map-btn is-primary"
              href={`https://www.google.com/maps?q=${currentPosition.latitude},${currentPosition.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Google Maps <Icon name="arrow" size={14} />
            </a>
          )}
        </div>
      </header>

      {gpsError && (
        <div className="live-map-alert" role="alert">
          <span>{gpsError}</span>
          <button type="button" onClick={handleRetryLocation}>Retry GPS</button>
        </div>
      )}

      <div className="live-map-telemetry-grid" role="group" aria-label="Live telemetry summary">
        <button
          type="button"
          className="live-telemetry-btn tone-distance"
          onClick={handleFocusMap}
          title={`${Math.round(trip.totalMeters)} m · ${trip.points.length} track points`}
        >
          <span className="live-telemetry-btn-top">
            <span className="live-telemetry-label">Distance</span>
            <small>{trip.points.length} pts</small>
          </span>
          <strong>{formatDistanceKm(trip.totalMeters)}</strong>
        </button>

        <button
          type="button"
          className="live-telemetry-btn tone-direction"
          onClick={handleFocusMap}
          title={`Moving direction: ${direction.label}`}
        >
          <span className="live-telemetry-btn-top">
            <span className="live-telemetry-label">Direction</span>
            <small>{direction.label}</small>
          </span>
          <strong className="live-direction-value">
            <span
              className="live-direction-compass-arrow"
              style={{ transform: `rotate(${headingDegrees ?? 0}deg)` }}
              aria-hidden="true"
            >
              ↑
            </span>
            <span>
              {headingDegrees !== null ? `${direction.code} · ${Math.round(headingDegrees)}°` : 'Waiting'}
            </span>
          </strong>
        </button>

        <button
          type="button"
          className="live-telemetry-btn tone-speed"
          onClick={handleFocusMap}
          title={isMoving ? 'Active movement detected' : hasLiveFix ? 'Stationary / slow walk' : 'Waiting for GPS fix'}
        >
          <span className="live-telemetry-btn-top">
            <span className="live-telemetry-label">Speed</span>
            <small>{isMoving ? 'Moving' : hasLiveFix ? 'Idle' : 'Waiting'}</small>
          </span>
          <strong>{speedKmh !== null && speedKmh !== undefined ? `${speedKmh.toFixed(1)} km/h` : isMoving ? 'Moving' : 'Ready'}</strong>
        </button>

        <button
          type="button"
          className="live-telemetry-btn tone-coords"
          onClick={handleCopyCoords}
          title={
            trip.lastFix?.accuracy !== null && trip.lastFix?.accuracy !== undefined
              ? `GPS accuracy ±${Math.round(trip.lastFix.accuracy)} m — tap to copy`
              : 'Enable precise GPS for best trail'
          }
        >
          <span className="live-telemetry-btn-top">
            <span className="live-telemetry-label">Coords</span>
            <small>
              {copiedCoords
                ? 'Copied'
                : trip.lastFix?.accuracy !== null && trip.lastFix?.accuracy !== undefined
                  ? `±${Math.round(trip.lastFix.accuracy)} m`
                  : 'GPS'}
            </small>
          </span>
          <strong className="live-coords-value">
            {currentPosition
              ? `${Number(currentPosition.latitude).toFixed(5)}, ${Number(currentPosition.longitude).toFixed(5)}`
              : 'Locating…'}
          </strong>
        </button>
      </div>

      <div className="live-map-stage" ref={stageRef}>
        <div className="live-map-tiles" aria-hidden="true">
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              width={256}
              height={256}
              loading="lazy"
              style={{ transform: `translate3d(${tile.left}px, ${tile.top}px, 0)` }}
            />
          ))}
        </div>

        <svg
          className="live-map-overlay"
          viewBox={`0 0 ${viewportSize.width} ${viewportSize.height}`}
          role="img"
          aria-label="Live telecaller movement map"
        >
          {trip.points.length > 1 && (
            <polyline
              points={routeSvgPoints}
              fill="none"
              stroke="#2563eb"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {startMarker && trip.points.length > 1 && (
            <g transform={`translate(${startMarker.x}, ${startMarker.y})`}>
              <circle r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2.5" />
            </g>
          )}

          {currentMarker && (
            <g transform={`translate(${currentMarker.x}, ${currentMarker.y})`}>
              <circle r="24" fill="rgba(37, 99, 235, 0.16)" className="live-map-pulse-ring" />
              <g transform={`rotate(${headingDegrees ?? 0})`}>
                <path
                  d="M 0 -30 L 13 -6 L -13 -6 Z"
                  fill="rgba(37, 99, 235, 0.34)"
                />
                <circle r="13" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
                <path
                  d="M 0 -8 L 5 5 L 0 2 L -5 5 Z"
                  fill="#ffffff"
                />
              </g>
            </g>
          )}
        </svg>

        <div className="live-map-compass-badge" aria-label="Live heading compass">
          <span className="live-map-compass-north">N</span>
          <span
            className="live-map-compass-needle"
            style={{ transform: `rotate(${headingDegrees ?? 0}deg)` }}
          >
            ▲
          </span>
          <small>{headingDegrees !== null ? `${direction.code}` : 'GPS'}</small>
        </div>

        <div className="live-map-controls">
          <button
            type="button"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            disabled={zoom >= 18}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(13, z - 1))}
            disabled={zoom <= 13}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Refresh live GPS location"
            onClick={handleRetryLocation}
            title="Refresh live GPS location"
          >
            <Icon name="target" size={15} />
          </button>
        </div>

        {!hasLiveFix && (
          <div className="live-map-waiting-banner">
            <Icon name="mapPin" size={16} />
            <span>
              {gpsError
                ? 'Location permission is required to show your live route and kilometers.'
                : 'Waiting for your live GPS location…'}
            </span>
          </div>
        )}

        <a
          className="live-map-attribution"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
    </article>
  )
}
