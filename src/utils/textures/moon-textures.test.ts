import { describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import {
  drawCallisto,
  drawEnceladus,
  drawEuropa,
  drawGanymede,
  drawIo,
  drawMoon,
  drawTitan,
  drawTriton,
} from './moon-textures'

describe('moon-textures', () => {
  it('draws Io, Europa, and Enceladus with surface overlays and respects null ImageData guards', () => {
    const io = createPixelCanvasContext(32, 16)
    drawIo(io.ctx, 32, 16)
    expect(io.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(io.spies.arc).toHaveBeenCalledTimes(40)
    // Sulfur yellow-orange: R > G > B
    expect(io.pixels[0]).toBeGreaterThan(io.pixels[1])
    expect(io.pixels[1]).toBeGreaterThan(io.pixels[2])

    const europa = createPixelCanvasContext(32, 16)
    drawEuropa(europa.ctx, 32, 16)
    expect(europa.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(europa.spies.bezierCurveTo).toHaveBeenCalledTimes(30)
    expect(europa.pixels[2]).toBeGreaterThanOrEqual(europa.pixels[0])

    const enceladus = createPixelCanvasContext(32, 16)
    drawEnceladus(enceladus.ctx, 32, 16)
    expect(enceladus.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(enceladus.spies.lineTo).toHaveBeenCalledTimes(4)
    expect(enceladus.pixels[0]).toBeGreaterThanOrEqual(240)

    for (const drawFn of [drawIo, drawEuropa, drawEnceladus]) {
      const nullMock = createPixelCanvasContext(16, 8, { nullImageData: true })
      drawFn(nullMock.ctx, 16, 8)
      expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
      expect(nullMock.spies.arc).not.toHaveBeenCalled()
      expect(nullMock.spies.stroke).not.toHaveBeenCalled()
    }
  })

  it('draws Ganymede, Callisto, Titan, and Triton with authentic spectral ranges', () => {
    const ganymede = createPixelCanvasContext(16, 8)
    drawGanymede(ganymede.ctx, 16, 8)
    expect(ganymede.pixels[0]).toBeGreaterThan(ganymede.pixels[2])
    expect(ganymede.pixels[3]).toBe(255)

    const callisto = createPixelCanvasContext(16, 8)
    drawCallisto(callisto.ctx, 16, 8)
    expect(callisto.pixels[0]).toBe(callisto.pixels[1])
    expect(callisto.pixels[0]).toBeLessThanOrEqual(135)

    const titan = createPixelCanvasContext(16, 8)
    drawTitan(titan.ctx, 16, 8)
    expect(titan.pixels[0]).toBeGreaterThan(titan.pixels[1])
    expect(titan.pixels[1]).toBeGreaterThan(titan.pixels[2])

    const triton = createPixelCanvasContext(16, 8)
    drawTriton(triton.ctx, 16, 8)
    expect(triton.pixels[2]).toBeGreaterThanOrEqual(triton.pixels[0])
    expect(triton.pixels[3]).toBe(255)
  })

  it('draws Earth Moon grayscale maria/highlands and wrapped impact craters', () => {
    const moon = createPixelCanvasContext(32, 16)
    drawMoon(moon.ctx, 32, 16)
    expect(moon.spies.putImageData).toHaveBeenCalledTimes(1)
    expect(moon.pixels[0]).toBe(moon.pixels[1])
    expect(moon.pixels[1]).toBe(moon.pixels[2])
    expect(moon.spies.arc.mock.calls.length).toBeGreaterThanOrEqual(400)

    const moonFallback = createPixelCanvasContext(16, 8, { byteFallback: true })
    drawMoon(moonFallback.ctx, 16, 8)
    expect(moonFallback.pixels[3]).toBe(255)

    const nullMock = createPixelCanvasContext(8, 4, { nullImageData: true })
    drawMoon(nullMock.ctx, 8, 4)
    expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
  })
})
