const EARTH_RADIUS_METERS = 6371000
const TILE_SIZE = 256
const MAX_MERCATOR_LAT = 85.05112878
const MAX_ACCEPTED_ACCURACY_METERS = 120
const MIN_MOVEMENT_METERS = 4

function toRadians(degrees) {
  return (degrees * Math.PI) / 180
}

function toDegrees(radians) {
  return (radians * 180) / Math.PI
}

/**
 * Calculate great-circle distance in meters between two WGS84 points.
 */
export function haversineMeters(from, to) {
  if (!from || !to) return 0
  const lat1 = Number(from.latitude)
  const lon1 = Number(from.longitude)
  const lat2 = Number(to.latitude)
  const lon2 = Number(to.longitude)
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return 0

  const dLat = toRadians(lat2 - lat1)
  const dLon = toRadians(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * Calculate forward azimuth bearing (0..360 degrees, 0 = North, 90 = East).
 */
export function calculateBearingDegrees(from, to) {
  if (!from || !to) return 0
  const lat1 = toRadians(Number(from.latitude))
  const lat2 = toRadians(Number(to.latitude))
  const dLon = toRadians(Number(to.longitude) - Number(from.longitude))

  const y = Math.sin(dLon) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)
  const raw = toDegrees(Math.atan2(y, x))
  return (raw + 360) % 360
}

const COMPASS_SECTORS = [
  { code: 'N', label: 'North' },
  { code: 'NE', label: 'North-East' },
  { code: 'E', label: 'East' },
  { code: 'SE', label: 'South-East' },
  { code: 'S', label: 'South' },
  { code: 'SW', label: 'South-West' },
  { code: 'W', label: 'West' },
  { code: 'NW', label: 'North-West' },
]

/**
 * Map a 0..360 degree bearing into an 8-wind compass direction.
 */
export function compassDirection(bearing) {
  if (!Number.isFinite(Number(bearing))) {
    return { code: '—', label: 'Waiting for movement' }
  }
  const normalized = ((Number(bearing) % 360) + 360) % 360
  const index = Math.round(normalized / 45) % 8
  return COMPASS_SECTORS[index]
}

/**
 * Format meters as kilometers with two decimal places.
 */
export function formatDistanceKm(totalMeters) {
  const safeMeters = Number.isFinite(Number(totalMeters)) ? Math.max(0, Number(totalMeters)) : 0
  return `${(safeMeters / 1000).toFixed(2)} km`
}

/**
 * Decide whether a new GPS fix represents real movement and compute step distance/bearing.
 */
export function evaluateTrackStep(lastPoint, nextPoint) {
  const lat = Number(nextPoint?.latitude)
  const lng = Number(nextPoint?.longitude)
  const accuracy = nextPoint?.accuracy === null || nextPoint?.accuracy === undefined
    ? null
    : Number(nextPoint.accuracy)

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { accepted: false, stepMeters: 0, bearing: null }
  }

  if (!lastPoint) {
    const initialHeading = Number.isFinite(Number(nextPoint?.heading)) && Number(nextPoint.heading) >= 0
      ? ((Number(nextPoint.heading) % 360) + 360) % 360
      : null
    return { accepted: true, stepMeters: 0, bearing: initialHeading }
  }

  if (accuracy !== null && Number.isFinite(accuracy) && accuracy > MAX_ACCEPTED_ACCURACY_METERS) {
    return { accepted: false, stepMeters: 0, bearing: null }
  }

  const stepMeters = haversineMeters(lastPoint, { latitude: lat, longitude: lng })
  if (stepMeters < MIN_MOVEMENT_METERS) {
    return { accepted: false, stepMeters: 0, bearing: null }
  }

  const sensorHeading = Number(nextPoint?.heading)
  const bearing = Number.isFinite(sensorHeading) && sensorHeading >= 0 && sensorHeading <= 360
    ? sensorHeading % 360
    : calculateBearingDegrees(lastPoint, { latitude: lat, longitude: lng })

  return { accepted: true, stepMeters, bearing }
}

/**
 * Project a WGS84 latitude/longitude into Web Mercator world pixel coordinates.
 */
export function latLngToWorldPixel(latitude, longitude, zoom) {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, Number(latitude)))
  const scale = TILE_SIZE * (2 ** zoom)
  const x = ((Number(longitude) + 180) / 360) * scale
  const sinLat = Math.sin(toRadians(clampedLat))
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

/**
 * Build OpenStreetMap tile descriptors and a viewport projection helper for a map stage.
 */
export function buildOsmTileViewport(centerLat, centerLng, zoom, width, height) {
  const centerPixel = latLngToWorldPixel(centerLat, centerLng, zoom)
  const originX = centerPixel.x - width / 2
  const originY = centerPixel.y - height / 2
  const tileCount = 2 ** zoom

  const startTileX = Math.floor(originX / TILE_SIZE)
  const endTileX = Math.floor((originX + width) / TILE_SIZE)
  const startTileY = Math.max(0, Math.floor(originY / TILE_SIZE))
  const endTileY = Math.min(tileCount - 1, Math.floor((originY + height) / TILE_SIZE))

  const tiles = []
  for (let ty = startTileY; ty <= endTileY; ty += 1) {
    for (let tx = startTileX; tx <= endTileX; tx += 1) {
      const wrappedX = ((tx % tileCount) + tileCount) % tileCount
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
        left: tx * TILE_SIZE - originX,
        top: ty * TILE_SIZE - originY,
      })
    }
  }

  const projectPoint = (lat, lng) => {
    const world = latLngToWorldPixel(lat, lng, zoom)
    return {
      x: world.x - originX,
      y: world.y - originY,
    }
  }

  return { tiles, projectPoint }
}
