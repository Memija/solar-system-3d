import { describe, expect, it } from 'vitest'

import * as astronomyIndex from './index'
import * as mathUtils from './math-utils'

describe('math-utils & astronomy barrel exports', () => {
  it('re-exports the full public astronomy API identically from math-utils and index', () => {
    const expectedKeys = [
      'J2000_JD',
      'J2000_OBLIQUITY_DEG',
      'J2000_OBLIQUITY_RAD',
      'JULIAN_CENTURY_DAYS',
      'wrapSignedAngle',
      'computeGMSTRadians',
      'equatorialToEcliptic3D',
      'solveKepler',
      'getOrbitalBasis',
      'computeKeplerianOrbitPoint',
      'computeKeplerianState',
    ]

    for (const key of expectedKeys) {
      expect(mathUtils).toHaveProperty(key)
      expect(astronomyIndex).toHaveProperty(key)
      expect(mathUtils[key as keyof typeof mathUtils]).toBe(
        astronomyIndex[key as keyof typeof astronomyIndex],
      )
    }
  })
})
