import { describe, expect, it } from 'vitest'

import { computeScallopedRadiusNorm, prepareSphericalCrater } from './spherical-crater'

describe('spherical-crater', () => {
  it('constructs an orthonormal local tangent basis across longitudes and latitudes', () => {
    const samples: ReadonlyArray<readonly [number, number]> = [
      [0.0, 0.0],
      [0.25, 0.5],
      [0.63, -0.78],
      [0.91, 1.1],
    ]

    for (const [centerU, centerLat] of samples) {
      const crater = prepareSphericalCrater({
        w: 1024,
        h: 512,
        centerU,
        centerLat,
        outerReach: 0.18,
        rand: () => 0.5,
      })

      const lenC = Math.hypot(crater.cx, crater.cy, crater.cz)
      const lenT = Math.hypot(crater.tx, 0, crater.tz)
      const lenB = Math.hypot(crater.bx, crater.by, crater.bz)
      expect(lenC).toBeCloseTo(1, 6)
      expect(lenT).toBeCloseTo(1, 6)
      expect(lenB).toBeCloseTo(1, 6)

      // Center, tangent, and bitangent vectors are mutually orthogonal
      expect(crater.cx * crater.tx + crater.cz * crater.tz).toBeCloseTo(0, 6)
      expect(crater.cx * crater.bx + crater.cy * crater.by + crater.cz * crater.bz).toBeCloseTo(
        0,
        6,
      )
      expect(crater.tx * crater.bx + crater.tz * crater.bz).toBeCloseTo(0, 6)
      expect(crater.cosOuter).toBeCloseTo(Math.cos(0.18), 6)
      expect(crater.centerPx).toBe(Math.round(centerU * 1024))
    }
  })

  it('clamps polar row bounds and expands longitude span to full width near the poles', () => {
    const northPole = prepareSphericalCrater({
      w: 1024,
      h: 512,
      centerU: 0.4,
      centerLat: 1.5, // cos(1.5) ~= 0.0707 <= 0.12 triggers full-longitude span
      outerReach: 0.2,
      rand: () => 0.25,
    })
    expect(northPole.minY).toBe(0)
    expect(northPole.maxY).toBeGreaterThan(0)
    expect(northPole.maxY).toBeLessThan(512)
    expect(northPole.spanX).toBe(512)

    const southPole = prepareSphericalCrater({
      w: 1024,
      h: 512,
      centerU: 0.7,
      centerLat: -1.5,
      outerReach: 0.2,
      rand: () => 0.75,
    })
    expect(southPole.maxY).toBe(511)
    expect(southPole.minY).toBeGreaterThan(0)
    expect(southPole.spanX).toBe(512)

    // Mid-latitude crater uses tighter bounded longitude span
    const equatorial = prepareSphericalCrater({
      w: 1024,
      h: 512,
      centerU: 0.5,
      centerLat: 0,
      outerReach: 0.1,
      rand: () => 0.5,
    })
    expect(equatorial.spanX).toBeLessThan(30)
    expect(equatorial.minY).toBeGreaterThan(200)
    expect(equatorial.maxY).toBeLessThan(312)
  })

  it('computes exact unperturbed and bounded scalloped radial distances around the crater rim', () => {
    // Neutral rand() = 0.5 sets harmonic amplitudes a2 = a3 = a5 = 0 -> scallop === 1.0
    const circular = prepareSphericalCrater({
      w: 1024,
      h: 512,
      centerU: 0.25,
      centerLat: 0.1,
      outerReach: 0.2,
      rand: () => 0.5,
    })
    expect(
      computeScallopedRadiusNorm(circular, circular.cx + 0.05, circular.cy, circular.cz, 0.12, 0.1),
    ).toBeCloseTo(1.2, 6)

    // Non-neutral random amplitudes stay within theoretical harmonic bounds (<= +-6.75%)
    const values = [0.1, 0.4, 0.8, 0.95, 0.05, 0.9]
    let i = 0
    const scalloped = prepareSphericalCrater({
      w: 1024,
      h: 512,
      centerU: 0.3,
      centerLat: -0.2,
      outerReach: 0.25,
      rand: () => values[i++ % values.length],
    })

    const rNorms: number[] = []
    for (let k = 0; k < 12; k++) {
      const theta = (k / 12) * Math.PI * 2
      const px =
        scalloped.cx + 0.1 * (Math.cos(theta) * scalloped.tx + Math.sin(theta) * scalloped.bx)
      const py = scalloped.cy + 0.1 * Math.sin(theta) * scalloped.by
      const pz =
        scalloped.cz + 0.1 * (Math.cos(theta) * scalloped.tz + Math.sin(theta) * scalloped.bz)
      const rNorm = computeScallopedRadiusNorm(scalloped, px, py, pz, 0.1, 0.1)
      expect(rNorm).toBeGreaterThan(1 / 1.068)
      expect(rNorm).toBeLessThan(1 / 0.932)
      rNorms.push(rNorm)
    }

    // Azimuthal scalloping actually varies around the rim
    expect(Math.max(...rNorms) - Math.min(...rNorms)).toBeGreaterThan(0.01)
  })
})
