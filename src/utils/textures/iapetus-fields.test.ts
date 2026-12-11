import { afterEach, describe, expect, it } from 'vitest'

import { clearIapetusFieldCache, getIapetusFields } from './iapetus-fields'

describe('iapetus-fields', () => {
  afterEach(() => {
    clearIapetusFieldCache()
  })

  it('synthesizes Iapetus crater topography and Cassini Regio equatorial ridge with deterministic caching', () => {
    const w = 64
    const h = 32
    const first = getIapetusFields(w, h)

    expect(first.bumpField.length).toBe(w * h)
    expect(first.craterFloorMask.length).toBe(w * h)
    expect(first.ridgeMask.length).toBe(w * h)
    expect(first.fineNoise.length).toBe(w * h)
    expect(first.baseNoise.length).toBe(w * h)

    // Equatorial ridge is present on leading hemisphere (u = 0.5 -> px = +1) and absent at poles
    const yEq = Math.floor(h / 2)
    const xLeading = Math.floor(w * 0.5)
    expect(first.ridgeMask[yEq * w + xLeading]).toBeGreaterThan(0)
    expect(first.ridgeMask[xLeading]).toBe(0)

    // Cache hit returns identical reference; clear forces deterministic recomputation
    expect(getIapetusFields(w, h)).toBe(first)
    clearIapetusFieldCache()
    const recomputed = getIapetusFields(w, h)
    expect(recomputed).not.toBe(first)
    expect(Array.from(recomputed.bumpField)).toEqual(Array.from(first.bumpField))

    // Dimension change replaces cache
    const smaller = getIapetusFields(32, 16)
    expect(smaller.bumpField.length).toBe(32 * 16)
  })
})
