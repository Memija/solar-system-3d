import { describe, expect, it } from 'vitest'

import {
  computeGMSTRadians,
  equatorialToEcliptic3D,
  J2000_JD,
  J2000_OBLIQUITY_DEG,
  J2000_OBLIQUITY_RAD,
  JULIAN_CENTURY_DAYS,
  wrapSignedAngle,
} from './coordinates'

describe('coordinates', () => {
  describe('constants & wrapSignedAngle', () => {
    it('exports standard J2000 astronomical epoch constants', () => {
      expect(J2000_JD).toBe(2451545.0)
      expect(JULIAN_CENTURY_DAYS).toBe(36525)
      expect(J2000_OBLIQUITY_RAD).toBeCloseTo((J2000_OBLIQUITY_DEG * Math.PI) / 180, 12)
    })

    it('wraps arbitrary angles cleanly into [-PI, PI]', () => {
      expect(wrapSignedAngle(0)).toBeCloseTo(0, 12)
      expect(wrapSignedAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2, 12)
      expect(wrapSignedAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2, 12)
      expect(wrapSignedAngle(Math.PI * 5 + 0.25)).toBeCloseTo(-Math.PI + 0.25, 12)
    })
  })

  describe('computeGMSTRadians', () => {
    it('returns J2000.0 Greenwich Mean Sidereal Time (280.4606 deg) at daysSinceJ2000 = 0', () => {
      const gmst0 = computeGMSTRadians(0)
      expect(gmst0).toBeCloseTo((280.46061837 * Math.PI) / 180, 9)
    })

    it('advances by ~360.9856 deg per solar day (one extra sidereal rotation per year)', () => {
      const gmst0 = computeGMSTRadians(0)
      const gmst1Day = computeGMSTRadians(1)
      const expected1Day = (((280.46061837 + 360.98564736629) % 360) * Math.PI) / 180
      expect(gmst1Day).toBeCloseTo(expected1Day, 9)
      expect(gmst1Day).toBeGreaterThan(gmst0)
    })

    it('stays in [0, 2*PI) for distant past/future dates and guards non-finite inputs', () => {
      for (const days of [-36_525_000, -1000.37, 36_525_000]) {
        const gmst = computeGMSTRadians(days)
        expect(gmst).toBeGreaterThanOrEqual(0)
        expect(gmst).toBeLessThan(Math.PI * 2)
      }
      expect(computeGMSTRadians(Number.NaN)).toBe(0)
    })
  })

  describe('equatorialToEcliptic3D', () => {
    it('maps Vernal Equinox (RA = 0h, Dec = 0 deg) to (+R, 0, 0)', () => {
      const pt = equatorialToEcliptic3D(0, 0, 100)
      expect(pt.x).toBeCloseTo(100, 6)
      expect(pt.y).toBeCloseTo(0, 6)
      expect(pt.z).toBeCloseTo(0, 6)
    })

    it('maps June Solstice (RA = 6h, Dec = +obliquity) onto ecliptic (0, 0, -R)', () => {
      const scratch = { x: 0, y: 0, z: 0 }
      const pt = equatorialToEcliptic3D(6, J2000_OBLIQUITY_DEG, 100, scratch)
      expect(pt).toBe(scratch)
      expect(pt.x).toBeCloseTo(0, 6)
      expect(pt.y).toBeCloseTo(0, 6)
      expect(pt.z).toBeCloseTo(-100, 6)
    })

    it('maps North Celestial Pole (Dec = +90 deg) to Earth tilted North Pole (0, R cos eps, -R sin eps)', () => {
      const pt = equatorialToEcliptic3D(0, 90, 100)
      expect(pt.x).toBeCloseTo(0, 6)
      expect(pt.y).toBeCloseTo(100 * Math.cos(J2000_OBLIQUITY_RAD), 6)
      expect(pt.z).toBeCloseTo(-100 * Math.sin(J2000_OBLIQUITY_RAD), 6)
    })
  })
})
