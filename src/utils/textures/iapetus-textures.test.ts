import { afterEach, describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { clearIapetusFieldCache, getIapetusFields } from './iapetus-fields'
import { drawIapetus, drawIapetusBump } from './iapetus-textures'

describe('iapetus-textures', () => {
  afterEach(() => {
    clearIapetusFieldCache()
  })

  it('renders Cassini Regio dark/bright dichotomy, icy polar caps, and continuous bump relief', () => {
    const w = 64
    const h = 32
    const fastAlbedo = createPixelCanvasContext(w, h)
    drawIapetus(fastAlbedo.ctx, w, h)
    expect(fastAlbedo.spies.putImageData).toHaveBeenCalledTimes(1)

    const yEq = Math.floor(h / 2)
    const darkIdx = (yEq * w + Math.floor(w * 0.5)) * 4 // u = 0.5 -> leading Cassini Regio (px = +1)
    const brightIdx = (yEq * w + 0) * 4 // u = 0.0 -> trailing Roncevaux Terra (px = -1)
    const northPoleIdx = Math.floor(w * 0.5) * 4 // y = 0 -> pure bright polar ice

    // Dark leading hemisphere is warm sepia (R >= G >= B) and far darker than trailing ice & poles
    expect(fastAlbedo.pixels[darkIdx]).toBeLessThan(110)
    expect(fastAlbedo.pixels[darkIdx]).toBeGreaterThanOrEqual(fastAlbedo.pixels[darkIdx + 2])
    expect(fastAlbedo.pixels[brightIdx]).toBeGreaterThan(150)
    expect(fastAlbedo.pixels[northPoleIdx]).toBeGreaterThan(170)

    const cachedBeforeBump = getIapetusFields(w, h)
    const fastBump = createPixelCanvasContext(w, h)
    drawIapetusBump(fastBump.ctx, w, h)
    expect(fastBump.spies.putImageData).toHaveBeenCalledTimes(1)
    for (let i = 0; i < w * h; i++) {
      const p = i * 4
      const v = fastBump.pixels[p]
      expect(v).toBeGreaterThanOrEqual(8)
      expect(v).toBeLessThanOrEqual(250)
      expect(fastBump.pixels[p + 1]).toBe(v)
      expect(fastBump.pixels[p + 2]).toBe(v)
      expect(fastBump.pixels[p + 3]).toBe(255)
    }
    expect(getIapetusFields(w, h)).not.toBe(cachedBeforeBump)

    // Byte-fallback pixel paths
    const fbAlbedo = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawIapetus(fbAlbedo.ctx, 16, 8)
    expect(fbAlbedo.pixels[3]).toBe(255)

    const fbBump = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawIapetusBump(fbBump.ctx, 16, 8)
    expect(fbBump.pixels[3]).toBe(255)

    // Null ImageData guards
    for (const drawFn of [drawIapetus, drawIapetusBump]) {
      const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
      drawFn(nullMock.ctx, 16, 8)
      expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
    }
  })
})
