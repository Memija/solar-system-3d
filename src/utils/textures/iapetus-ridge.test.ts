import { describe, expect, it } from 'vitest'

import { applyIapetusEquatorialRidge } from './iapetus-ridge'
import { createSphereLuts } from './texture-noise'

describe('iapetus-ridge', () => {
  it('raises the equatorial ridge across Cassini Regio while keeping the trailing hemisphere and poles flat', () => {
    const w = 128
    const h = 64
    const luts = createSphereLuts(w, h)
    const bumpField = new Float32Array(w * h)
    const ridgeMask = new Float32Array(w * h)

    applyIapetusEquatorialRidge(w, h, luts, bumpField, ridgeMask)

    const yEq = Math.floor(h / 2)
    const xLeading = Math.floor(w * 0.5) // u = 0.5 -> px = +1 (Cassini Regio apex)
    const xTrailing = 0 // u = 0.0 -> px = -1 (Roncevaux Terra)

    // Strong craggy ridge elevation along the leading equator
    expect(bumpField[yEq * w + xLeading]).toBeGreaterThan(0.1)
    expect(ridgeMask[yEq * w + xLeading]).toBeGreaterThan(0.4)
    expect(ridgeMask[yEq * w + xLeading]).toBeLessThanOrEqual(1)

    // Trailing hemisphere and poles remain completely unaffected
    expect(bumpField[yEq * w + xTrailing]).toBe(0)
    expect(ridgeMask[yEq * w + xTrailing]).toBe(0)
    expect(bumpField[xLeading]).toBe(0)
    expect(ridgeMask[xLeading]).toBe(0)
  })
})
