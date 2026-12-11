import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import {
  deriveLuminanceBumpTexture,
  drawCeres,
  drawGenericPlanet,
  drawHaumea,
  drawMakemake,
  drawPluto,
} from './dwarf-planet-textures'

describe('dwarf-planet-textures', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('draws Pluto, Ceres, Haumea, Makemake, and deterministic generic planets', () => {
    const pluto = createPixelCanvasContext(16, 8)
    drawPluto(pluto.ctx, 16, 8)
    expect(pluto.pixels[0]).toBeGreaterThan(pluto.pixels[1])
    expect(pluto.pixels[1]).toBeGreaterThan(pluto.pixels[2])

    const ceres = createPixelCanvasContext(32, 16)
    drawCeres(ceres.ctx, 32, 16)
    expect(ceres.spies.putImageData).toHaveBeenCalledTimes(1)
    // Lunar crater arcs + bright Occator crater salt spot
    expect(ceres.spies.arc.mock.calls.length).toBeGreaterThanOrEqual(401)

    const haumea = createPixelCanvasContext(32, 16)
    drawHaumea(haumea.ctx, 32, 16)
    expect(haumea.spies.arc).toHaveBeenCalledTimes(1)
    expect(haumea.pixels[2]).toBeGreaterThanOrEqual(haumea.pixels[0])

    const haumeaNull = createPixelCanvasContext(16, 8, { nullImageData: true })
    drawHaumea(haumeaNull.ctx, 16, 8)
    expect(haumeaNull.spies.arc).not.toHaveBeenCalled()

    const makemake = createPixelCanvasContext(16, 8)
    drawMakemake(makemake.ctx, 16, 8)
    expect(makemake.pixels[0]).toBeGreaterThan(makemake.pixels[1])
    expect(makemake.pixels[1]).toBeGreaterThan(makemake.pixels[2])

    const genA = createPixelCanvasContext(16, 8)
    const genB = createPixelCanvasContext(16, 8)
    const genC = createPixelCanvasContext(16, 8)
    drawGenericPlanet(genA.ctx, 16, 8, 'Eris')
    drawGenericPlanet(genB.ctx, 16, 8, 'Eris')
    drawGenericPlanet(genC.ctx, 16, 8, 'Sedna')
    expect(Array.from(genA.pixels)).toEqual(Array.from(genB.pixels))
    expect(Array.from(genA.pixels)).not.toEqual(Array.from(genC.pixels))
  })

  it('derives luminance bump textures across Uint32, byte-fallback, and missing-context paths', () => {
    const srcCanvas = document.createElement('canvas')
    srcCanvas.width = 4
    srcCanvas.height = 1

    // Missing 2D context returns null
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(null)
    expect(deriveLuminanceBumpTexture(srcCanvas)).toBeNull()

    // Uint32 CPU contrast path: bright white -> 255, dark black -> 0, midtone preserved
    const fast = createPixelCanvasContext(4, 1, {
      initialPixels: new Uint8ClampedArray([
        255, 255, 255, 255, 0, 0, 0, 255, 128, 128, 128, 255, 200, 100, 50, 255,
      ]),
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(fast.ctx as never)
    const fastTex = deriveLuminanceBumpTexture(srcCanvas)
    expect(fastTex).toBeInstanceOf(THREE.CanvasTexture)
    expect(fast.pixels[0]).toBe(255)
    expect(fast.pixels[4]).toBe(0)
    expect(fast.pixels[8]).toBe(128)
    expect(fast.pixels[12]).toBe(fast.pixels[13])
    expect(fast.pixels[13]).toBe(fast.pixels[14])

    // Byte-fallback CPU contrast path
    const fallbackBuf = new Uint8ClampedArray(20).subarray(1, 17)
    fallbackBuf.set([255, 255, 255, 255, 0, 0, 0, 255, 128, 128, 128, 255, 200, 100, 50, 255])
    const fallback = createPixelCanvasContext(4, 1, { initialPixels: fallbackBuf })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(fallback.ctx as never)
    const fallbackTex = deriveLuminanceBumpTexture(srcCanvas)
    expect(fallbackTex).toBeInstanceOf(THREE.CanvasTexture)
    expect(fallbackBuf[0]).toBe(255)
    expect(fallbackBuf[4]).toBe(0)
  })
})
