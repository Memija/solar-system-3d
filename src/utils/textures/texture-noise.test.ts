import { describe, expect, it } from 'vitest'

import {
  createLcgRandom,
  createNoise,
  createSphereLuts,
  fbm3D,
  hashSeed,
  noise3D,
  ridged3D,
  smoothstep,
} from './texture-noise'

describe('texture-noise', () => {
  it('hashes labels deterministically and generates repeatable LCG random streams', () => {
    const h1 = hashSeed('Europa')
    const h2 = hashSeed('Europa')
    const h3 = hashSeed('Titan')
    expect(h1).toBe(h2)
    expect(h1).not.toBe(h3)
    expect(h1).toBeGreaterThan(0)

    const rA = createLcgRandom(42)
    const rB = createLcgRandom(42)
    for (let i = 0; i < 5; i++) {
      const v = rA()
      expect(v).toBe(rB())
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('computes deterministic 2D/3D noise, smoothstep, and spherical trig LUTs safely', () => {
    expect(createNoise(0, 8).length).toBe(0)
    const n1 = createNoise(8, 4, 3, 0.5, 42)
    const n2 = createNoise(8, 4, 3, 0.5, 42)
    expect(Array.from(n1)).toEqual(Array.from(n2))
    for (const v of n1) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }

    const v3 = noise3D(1.25, -2.5, 0.75)
    expect(v3).toBeGreaterThanOrEqual(0)
    expect(v3).toBeLessThanOrEqual(1)

    expect(fbm3D(1, 2, 3, 0)).toBe(0)
    expect(ridged3D(1, 2, 3, 0)).toBe(0)
    expect(fbm3D(1.2, 2.3, 3.4, 3)).toBeGreaterThanOrEqual(0)
    expect(ridged3D(1.2, 2.3, 3.4, 3)).toBeGreaterThanOrEqual(0)

    expect(smoothstep(0, 1, -0.5)).toBe(0)
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 5)
    expect(smoothstep(0, 1, 1.5)).toBe(1)
    expect(smoothstep(0.5, 0.5, 0.4)).toBe(0)
    expect(smoothstep(0.5, 0.5, 0.5)).toBe(1)

    const luts = createSphereLuts(8, 4)
    expect(luts.cosLatLut.length).toBe(4)
    expect(luts.cosPhiLut.length).toBe(8)
    for (let y = 0; y < 4; y++) {
      expect(luts.cosLatLut[y] ** 2 + luts.sinLatLut[y] ** 2).toBeCloseTo(1, 5)
    }
  })
})
