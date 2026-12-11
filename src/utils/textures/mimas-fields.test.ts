import { afterEach, describe, expect, it } from 'vitest'

import { clearMimasFieldCache, getMimasFields } from './mimas-fields'

describe('mimas-fields', () => {
  afterEach(() => {
    clearMimasFieldCache()
  })

  it('synthesizes deterministic spherical height and albedo fields and manages cache lifecycle', () => {
    const w = 64
    const h = 32
    const first = getMimasFields(w, h)

    expect(first.bumpField.length).toBe(w * h)
    expect(first.albedoMod.length).toBe(w * h)
    expect(first.baseNoise.length).toBe(w * h)
    expect(first.fineNoise.length).toBe(w * h)

    // Same dimensions return cached object reference
    expect(getMimasFields(w, h)).toBe(first)

    // Clearing cache forces fresh recomputation with identical deterministic output
    clearMimasFieldCache()
    const recomputed = getMimasFields(w, h)
    expect(recomputed).not.toBe(first)
    expect(Array.from(recomputed.bumpField)).toEqual(Array.from(first.bumpField))

    // Different dimensions replace cached entry
    const resized = getMimasFields(32, 16)
    expect(resized.bumpField.length).toBe(32 * 16)
    expect(resized).not.toBe(recomputed)
  })
})
