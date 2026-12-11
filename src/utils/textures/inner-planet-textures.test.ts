import { describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { drawMercury, drawVenus } from './inner-planet-textures'

describe('inner-planet-textures', () => {
  it('draws Mercury regolith and wrapped impact craters with central peaks', () => {
    const fast = createPixelCanvasContext(64, 32)
    drawMercury(fast.ctx, 64, 32)
    expect(fast.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(fast.spies.arc.mock.calls.length).toBeGreaterThanOrEqual(350)
    expect(fast.pixels[3]).toBe(255)

    const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
    drawMercury(nullMock.ctx, 16, 8)
    expect(nullMock.spies.arc).not.toHaveBeenCalled()
  })

  it('draws Venus sulfurous cloud bands on both pixel paths and handles null ImageData', () => {
    const fast = createPixelCanvasContext(32, 16)
    drawVenus(fast.ctx, 32, 16)
    expect(fast.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(fast.spies.createLinearGradient).toHaveBeenCalledTimes(1)
    expect(fast.spies.fillRect).toHaveBeenCalledTimes(1)
    expect(fast.pixels[0]).toBeGreaterThan(fast.pixels[2])

    const fallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawVenus(fallback.ctx, 16, 8)
    expect(fallback.pixels[3]).toBe(255)

    const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
    drawVenus(nullMock.ctx, 16, 8)
    expect(nullMock.spies.fillRect).not.toHaveBeenCalled()
  })
})
