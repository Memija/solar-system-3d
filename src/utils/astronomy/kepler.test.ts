import { describe, expect, it } from 'vitest'

import {
  computeKeplerianOrbitPoint,
  computeKeplerianState,
  getOrbitalBasis,
  solveKepler,
} from './kepler'

describe('kepler', () => {
  describe('solveKepler', () => {
    it('returns M directly for circular or negative-eccentricity inputs', () => {
      expect(solveKepler(Math.PI, 0)).toBeCloseTo(Math.PI, 12)
      expect(solveKepler(1.25, -0.2)).toBeCloseTo(1.25, 12)
    })

    it('solves elliptical orbits to high precision (0 < e < 1)', () => {
      const e = 0.5
      const M = Math.PI / 4
      const E = solveKepler(M, e)
      expect(E - e * Math.sin(E) - M).toBeCloseTo(0, 11)
    })

    it('converges accurately for high-eccentricity comets (Halley, Hale-Bopp, near-parabolic)', () => {
      const cases: Array<[number, number]> = [
        [0.96714, 0.01],
        [0.99485, 0.0073187],
        [0.99485, Math.PI * 2 - 0.001],
        [0.99, 0.1],
        [0.99, -0.1],
        [0.9999, 0.0005],
        [0.999999, -0.0001],
      ]
      for (const [e, M] of cases) {
        const E = solveKepler(M, e)
        expect(Number.isFinite(E)).toBe(true)
        expect(E - e * Math.sin(E) - M).toBeCloseTo(0, 10)
      }
    })

    it('preserves multi-revolution branch offset for large |M|', () => {
      const e = 0.99485
      const M = 10000.005
      const E = solveKepler(M, e)
      expect(Math.abs(E - M)).toBeLessThan(Math.PI)
      expect(E - e * Math.sin(E) - M).toBeCloseTo(0, 9)
    })

    it('clamps parabolic/hyperbolic eccentricities and guards non-finite inputs', () => {
      const E = solveKepler(0.2, 1.5)
      expect(Number.isFinite(E)).toBe(true)
      expect(solveKepler(Number.NaN, 0.5)).toBe(0)
      expect(solveKepler(1.0, Number.POSITIVE_INFINITY)).toBe(0)
    })
  })

  describe('getOrbitalBasis', () => {
    it('produces right-handed orthonormal P and Q vectors with prograde normal cos(i)', () => {
      const incDeg = 17.16 // Pluto inclination
      const basis = getOrbitalBasis(incDeg, 224.066, 110.299)
      const normP = Math.hypot(basis.px, basis.py, basis.pz)
      const normQ = Math.hypot(basis.qx, basis.qy, basis.qz)
      const dotPQ = basis.px * basis.qx + basis.py * basis.qy + basis.pz * basis.qz
      const crossY = basis.pz * basis.qx - basis.px * basis.qz

      expect(normP).toBeCloseTo(1, 12)
      expect(normQ).toBeCloseTo(1, 12)
      expect(dotPQ).toBeCloseTo(0, 12)
      expect(crossY).toBeCloseTo(Math.cos((incDeg * Math.PI) / 180), 12)
    })
  })

  describe('computeKeplerianOrbitPoint & computeKeplerianState', () => {
    it('produces counter-clockwise prograde motion and sits strictly on schematic orbit circle', () => {
      const st = computeKeplerianState({
        meanLongitudeRad: Math.PI / 2,
        semiMajorAxis: 130,
        trueEccentricity: 0.0934,
        useCircularRadius: true,
        inclinationDeg: 1.85,
        longitudeOfPerihelionDeg: 336.06,
        longitudeOfAscendingNodeDeg: 49.56,
        dir: 1,
      })
      expect(Math.hypot(st.x, st.y, st.z)).toBeCloseTo(130, 6)
      expect(Math.hypot(st.tx, st.ty, st.tz)).toBeCloseTo(1, 12)
      // Angular momentum (r x v).y = z * tx - x * tz > 0 (prograde counter-clockwise from +Y)
      expect(st.z * st.tx - st.x * st.tz).toBeGreaterThan(0)
    })

    it('reverses velocity tangent for retrograde orbits and handles circular e=0 orbits', () => {
      const st = computeKeplerianState({
        meanLongitudeRad: Math.PI * 1.75,
        semiMajorAxis: 50,
        trueEccentricity: 0,
        dir: -1,
      })
      expect(Math.hypot(st.x, st.y, st.z)).toBeCloseTo(50, 9)
      expect(Math.hypot(st.tx, st.ty, st.tz)).toBeCloseTo(1, 12)
      // Retrograde clockwise angular momentum (r x v).y < 0
      expect(st.z * st.tx - st.x * st.tz).toBeLessThan(0)
    })

    it('places perihelion and aphelion accurately and matches computeKeplerianOrbitPoint', () => {
      const varpiDeg = 102.937682
      const varpiRad = (varpiDeg * Math.PI) / 180
      const a = 1.0
      const e = 0.01671123
      const basis = getOrbitalBasis(0, varpiDeg, 0)
      const out = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 }

      const peri = computeKeplerianState({
        meanLongitudeRad: varpiRad,
        semiMajorAxis: a,
        trueEccentricity: e,
        useCircularRadius: false,
        longitudeOfPerihelionDeg: varpiDeg,
        out,
        precomputedBasis: basis,
      })
      expect(peri).toBe(out)
      expect(Math.hypot(peri.x, peri.y, peri.z)).toBeCloseTo(a * (1 - e), 9)
      expect(peri.x).toBeCloseTo(a * (1 - e) * Math.cos(varpiRad), 9)
      expect(peri.z).toBeCloseTo(-a * (1 - e) * Math.sin(varpiRad), 9)

      const ptScratch = { x: 0, y: 0, z: 0 }
      const orbitPt0 = computeKeplerianOrbitPoint(0, a, e, { longitudeOfPerihelionDeg: varpiDeg })
      expect(peri.x).toBeCloseTo(orbitPt0.x, 9)
      expect(peri.z).toBeCloseTo(orbitPt0.z, 9)

      const aph = computeKeplerianState({
        meanLongitudeRad: varpiRad + Math.PI,
        semiMajorAxis: a,
        trueEccentricity: e,
        longitudeOfPerihelionDeg: varpiDeg,
      })
      const orbitPtPi = computeKeplerianOrbitPoint(
        Math.PI,
        a,
        e,
        { precomputedBasis: basis },
        ptScratch,
      )
      expect(orbitPtPi).toBe(ptScratch)
      expect(Math.hypot(aph.x, aph.y, aph.z)).toBeCloseTo(a * (1 + e), 9)
      expect(aph.x).toBeCloseTo(orbitPtPi.x, 9)
      expect(aph.z).toBeCloseTo(orbitPtPi.z, 9)

      // Clamp negative/out-of-range eccentricity cleanly in computeKeplerianOrbitPoint
      const clampedPt = computeKeplerianOrbitPoint(0, 10, -0.5)
      expect(clampedPt.x).toBeCloseTo(10, 9)
      expect(clampedPt.y).toBeCloseTo(0, 9)
      expect(clampedPt.z).toBeCloseTo(0, 9)
    })
  })
})
