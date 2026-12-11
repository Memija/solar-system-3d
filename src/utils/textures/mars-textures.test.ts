import { describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { drawMars } from './mars-textures'

describe('mars-textures', () => {
  it('draws Martian iron-oxide surface, polar frost caps, Olympus Mons, and highland craters', () => {
    const mars = createPixelCanvasContext(32, 64)
    drawMars(mars.ctx, 32, 64)
    expect(mars.spies.putImageData).toHaveBeenCalledTimes(1)

    // Equator is warm iron-oxide (R > G > B)
    const eqOffset = 32 * 32 * 4
    expect(mars.pixels[eqOffset]).toBeGreaterThan(mars.pixels[eqOffset + 1])
    expect(mars.pixels[eqOffset + 1]).toBeGreaterThan(mars.pixels[eqOffset + 2])
    // North polar row is frost-brightened
    expect(mars.pixels[0]).toBeGreaterThan(190)
    // Olympus Mons (2 arcs) + 120 highland craters
    expect(mars.spies.arc.mock.calls.length).toBeGreaterThanOrEqual(122)

    const marsFallback = createPixelCanvasContext(16, 32, { byteFallback: true })
    drawMars(marsFallback.ctx, 16, 32)
    expect(marsFallback.pixels[3]).toBe(255)

    const nullMock = createPixelCanvasContext(8, 4, { nullImageData: true })
    drawMars(nullMock.ctx, 8, 4)
    expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
  })
})
