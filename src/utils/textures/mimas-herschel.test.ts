import { describe, expect, it } from 'vitest'

import { stampHerschelCrater } from './mimas-herschel'
import { createSphereLuts } from './texture-noise'

describe('mimas-herschel', () => {
  it('sculpts Herschel Crater floor depression, central peak massif, and raised rim while leaving the far side untouched', () => {
    const w = 128
    const h = 64
    const luts = createSphereLuts(w, h)
    const bumpField = new Float32Array(w * h)
    const albedoMod = new Float32Array(w * h)

    stampHerschelCrater(w, h, luts, bumpField, albedoMod)

    const yEq = Math.floor(h / 2)
    const xCenter = Math.round(0.42 * w)
    // Floor sample at ~0.55 * hRadius east of center (rNorm ~ 0.55)
    const xFloor = Math.round((0.42 + (0.345 * 0.55) / (Math.PI * 2)) * w)
    // Outer rim sample just outside rNorm = 1.0 (rNorm ~ 1.05)
    const xRim = Math.round((0.42 + (0.345 * 1.05) / (Math.PI * 2)) * w)
    // Antipodal point on the far side of Mimas
    const xFar = Math.round(0.92 * w)

    const centerH = bumpField[yEq * w + xCenter]
    const floorH = bumpField[yEq * w + xFloor]
    const rimH = bumpField[yEq * w + xRim]
    const farH = bumpField[yEq * w + xFar]

    // Floor is deeply excavated; central peak and outer rim rise well above the floor
    expect(floorH).toBeLessThan(-0.3)
    expect(centerH).toBeGreaterThan(floorH + 0.25)
    expect(rimH).toBeGreaterThan(0.1)

    // Ejecta apron brightens outer rim albedo while antipode stays untouched
    expect(albedoMod[yEq * w + xRim]).toBeGreaterThan(0)
    expect(farH).toBe(0)
    expect(albedoMod[yEq * w + xFar]).toBe(0)
  })
})
