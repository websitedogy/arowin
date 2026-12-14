import { describe, expect, it } from 'vitest'
import {
  buildOsmTileViewport,
  calculateBearingDegrees,
  compassDirection,
  evaluateTrackStep,
  formatDistanceKm,
  haversineMeters,
} from './liveLocationMath.js'

describe('liveLocationMath', () => {
  it('calculates haversine distance in meters and formats kilometers', () => {
    const meters = haversineMeters(
      { latitude: 17.385, longitude: 78.4867 },
      { latitude: 17.395, longitude: 78.4867 },
    )
    expect(meters).toBeGreaterThan(1100)
    expect(meters).toBeLessThan(1125)
    expect(formatDistanceKm(meters)).toBe('1.11 km')
  })

  it('computes cardinal bearings and 8-wind compass directions', () => {
    const north = calculateBearingDegrees({ latitude: 17.0, longitude: 78.0 }, { latitude: 17.01, longitude: 78.0 })
    const east = calculateBearingDegrees({ latitude: 17.0, longitude: 78.0 }, { latitude: 17.0, longitude: 78.01 })
    const south = calculateBearingDegrees({ latitude: 17.0, longitude: 78.0 }, { latitude: 16.99, longitude: 78.0 })
    const west = calculateBearingDegrees({ latitude: 17.0, longitude: 78.0 }, { latitude: 17.0, longitude: 77.99 })

    expect(Math.round(north)).toBe(0)
    expect(Math.round(east)).toBe(90)
    expect(Math.round(south)).toBe(180)
    expect(Math.round(west)).toBe(270)

    expect(compassDirection(north).code).toBe('N')
    expect(compassDirection(45).code).toBe('NE')
    expect(compassDirection(east).code).toBe('E')
    expect(compassDirection(225).code).toBe('SW')
  })

  it('filters GPS jitter and poor accuracy while accepting real movement', () => {
    const start = { latitude: 17.385, longitude: 78.4867, accuracy: 12 }
    expect(evaluateTrackStep(null, start)).toEqual({ accepted: true, stepMeters: 0, bearing: null })

    const jitter = { latitude: 17.38501, longitude: 78.48671, accuracy: 12 }
    expect(evaluateTrackStep(start, jitter).accepted).toBe(false)

    const noisy = { latitude: 17.386, longitude: 78.4867, accuracy: 250 }
    expect(evaluateTrackStep(start, noisy).accepted).toBe(false)

    const movedNorthEast = { latitude: 17.3855, longitude: 78.4872, accuracy: 10 }
    const step = evaluateTrackStep(start, movedNorthEast)
    expect(step.accepted).toBe(true)
    expect(step.stepMeters).toBeGreaterThan(70)
    expect(compassDirection(step.bearing).code).toBe('NE')
  })

  it('projects viewport center to the middle of the OSM tile stage', () => {
    const { tiles, projectPoint } = buildOsmTileViewport(17.385, 78.4867, 16, 600, 320)
    expect(tiles.length).toBeGreaterThan(0)
    const center = projectPoint(17.385, 78.4867)
    expect(Math.round(center.x)).toBe(300)
    expect(Math.round(center.y)).toBe(160)
  })
})
