import { describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import {
  drawJupiter,
  drawNeptune,
  drawRingTexture,
  drawSaturn,
  drawUranus,
} from './outer-planet-textures'

describe('outer-planet-textures', () => {
  it('draws Jupiter bands and Great Red Spot across both pixel paths and handles null ImageData', () => {
    const fast = createPixelCanvasContext(32, 16)
    drawJupiter(fast.ctx, 32, 16)
    expect(fast.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(fast.spies.createRadialGradient).toHaveBeenCalledTimes(1)
    expect(fast.spies.ellipse).toHaveBeenCalledTimes(2)
    // Warm russet/ochre/cream palette: R >= G >= B and opaque alpha
    expect(fast.pixels[0]).toBeGreaterThanOrEqual(fast.pixels[1])
    expect(fast.pixels[1]).toBeGreaterThanOrEqual(fast.pixels[2])
    expect(fast.pixels[3]).toBe(255)

    const fallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawJupiter(fallback.ctx, 16, 8)
    expect(fallback.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(fallback.pixels[3]).toBe(255)

    const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
    drawJupiter(nullMock.ctx, 16, 8)
    expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
  })

  it('draws Saturn, Uranus, and Neptune atmospheres with distinct spectral palettes', () => {
    const saturn = createPixelCanvasContext(16, 8)
    drawSaturn(saturn.ctx, 16, 8)
    expect(saturn.pixels[0]).toBeGreaterThan(saturn.pixels[2])
    expect(saturn.pixels[3]).toBe(255)

    const saturnFallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawSaturn(saturnFallback.ctx, 16, 8)
    expect(saturnFallback.pixels[3]).toBe(255)

    const uranus = createPixelCanvasContext(16, 8)
    drawUranus(uranus.ctx, 16, 8)
    expect(uranus.pixels[2]).toBeGreaterThan(uranus.pixels[0])
    expect(uranus.pixels[3]).toBe(255)

    const uranusFallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawUranus(uranusFallback.ctx, 16, 8)
    expect(uranusFallback.pixels[3]).toBe(255)

    const neptune = createPixelCanvasContext(16, 8)
    drawNeptune(neptune.ctx, 16, 8)
    expect(neptune.pixels[2]).toBeGreaterThan(neptune.pixels[1])
    expect(neptune.pixels[1]).toBeGreaterThan(neptune.pixels[0])
    expect(neptune.pixels[3]).toBe(255)

    const neptuneFallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawNeptune(neptuneFallback.ctx, 16, 8)
    expect(neptuneFallback.pixels[3]).toBe(255)

    for (const drawFn of [drawSaturn, drawUranus, drawNeptune]) {
      const nullMock = createPixelCanvasContext(8, 4, { nullImageData: true })
      drawFn(nullMock.ctx, 8, 4)
      expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
    }
  })

  it('draws Saturn ring divisions (C, B, Cassini, A, Encke, Keeler, F) and ice-giant ringlets', () => {
    const width = 1000
    const height = 2
    const saturnRing = createPixelCanvasContext(width, height)
    drawRingTexture(saturnRing.ctx, width, height, 'Saturn')
    expect(saturnRing.spies.putImageData).toHaveBeenCalledTimes(1)

    const alphaAt = (mock: ReturnType<typeof createPixelCanvasContext>, t: number): number =>
      mock.pixels[Math.floor(t * width) * 4 + 3]

    // Bright B-ring vs translucent Cassini Division, Encke Gap, and Keeler Gap
    expect(alphaAt(saturnRing, 0.45)).toBeGreaterThan(200)
    expect(alphaAt(saturnRing, 0.67)).toBe(12)
    expect(alphaAt(saturnRing, 0.905)).toBe(8)
    expect(alphaAt(saturnRing, 0.965)).toBe(14)
    expect(alphaAt(saturnRing, 0.99)).toBeLessThan(40)

    const uranusRing = createPixelCanvasContext(width, height)
    drawRingTexture(uranusRing.ctx, width, height, 'Uranus')
    expect(alphaAt(uranusRing, 0.1)).toBe(0)
    expect(alphaAt(uranusRing, 0.29)).toBe(120)
    expect(alphaAt(uranusRing, 0.5)).toBe(145)
    expect(alphaAt(uranusRing, 0.8)).toBe(185)

    const nullRing = createPixelCanvasContext(64, 2, { nullImageData: true })
    drawRingTexture(nullRing.ctx, 64, 2, 'Saturn')
    expect(nullRing.spies.putImageData).not.toHaveBeenCalled()
  })
})
