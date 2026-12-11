import { describe, expect, it } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { drawEarth, drawEarthClouds } from './earth-textures'

describe('earth-textures', () => {
  it('draws Earth polar ice caps and biomes and Earth meteorological cloud belts', () => {
    const earth = createPixelCanvasContext(32, 32)
    drawEarth(earth.ctx, 32, 32)
    expect(earth.spies.putImageData).toHaveBeenCalledTimes(1)
    // Row 0 is North Pole -> polar ice RGB (240, 248, 255)
    expect(earth.pixels[0]).toBe(240)
    expect(earth.pixels[1]).toBe(248)
    expect(earth.pixels[2]).toBe(255)

    const earthFallback = createPixelCanvasContext(16, 16, { byteFallback: true })
    drawEarth(earthFallback.ctx, 16, 16)
    expect(earthFallback.pixels[0]).toBe(240)

    const clouds = createPixelCanvasContext(32, 32)
    drawEarthClouds(clouds.ctx, 32, 32)
    expect(clouds.spies.putImageData).toHaveBeenCalledTimes(1)
    // Cloud RGB is pure white (255, 255, 255) with variable alpha
    expect(clouds.pixels[0]).toBe(255)
    expect(clouds.pixels[1]).toBe(255)
    expect(clouds.pixels[2]).toBe(255)

    const cloudsFallback = createPixelCanvasContext(16, 16, { byteFallback: true })
    drawEarthClouds(cloudsFallback.ctx, 16, 16)
    expect(cloudsFallback.pixels[0]).toBe(255)

    for (const drawFn of [drawEarth, drawEarthClouds]) {
      const nullMock = createPixelCanvasContext(8, 4, { nullImageData: true })
      drawFn(nullMock.ctx, 8, 4)
      expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
    }
  })
})
