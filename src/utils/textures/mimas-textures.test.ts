import { afterEach, describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { clearMimasFieldCache, getMimasFields } from './mimas-fields'
import { drawMimas, drawMimasBump } from './mimas-textures'

describe('mimas-textures', () => {
  afterEach(() => {
    clearMimasFieldCache()
  })

  it('draws silvery-grey Mimas albedo and bump maps across Uint32, byte-fallback, and null guards', () => {
    const w = 32
    const h = 16

    const fastAlbedo = createPixelCanvasContext(w, h)
    drawMimas(fastAlbedo.ctx, w, h)
    expect(fastAlbedo.spies.putImageData).toHaveBeenCalledTimes(1)
    // Cool silvery water-ice bounds: [108..246] with B >= G >= R and alpha 255
    for (let i = 0; i < w * h; i++) {
      const p = i * 4
      expect(fastAlbedo.pixels[p]).toBeGreaterThanOrEqual(108)
      expect(fastAlbedo.pixels[p + 2]).toBeLessThanOrEqual(246)
      expect(fastAlbedo.pixels[p + 2]).toBeGreaterThanOrEqual(fastAlbedo.pixels[p])
      expect(fastAlbedo.pixels[p + 3]).toBe(255)
    }

    const cachedBeforeBump = getMimasFields(w, h)
    const fastBump = createPixelCanvasContext(w, h)
    drawMimasBump(fastBump.ctx, w, h)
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
    // drawMimasBump releases the cached intermediate heightfield
    expect(getMimasFields(w, h)).not.toBe(cachedBeforeBump)

    // Byte-fallback pixel paths
    const fbAlbedo = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawMimas(fbAlbedo.ctx, 16, 8)
    expect(fbAlbedo.pixels[3]).toBe(255)

    const fbBump = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawMimasBump(fbBump.ctx, 16, 8)
    expect(fbBump.pixels[3]).toBe(255)

    // Null ImageData guards
    for (const drawFn of [drawMimas, drawMimasBump]) {
      const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
      drawFn(nullMock.ctx, 16, 8)
      expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
    }
  })
})
