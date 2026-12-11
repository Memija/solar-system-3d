import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createPixelCanvasContext } from '../../test/canvas-mock'
import { applyEarthRoughnessFromImage, drawEarthNightLights } from './earth-city-lights'

describe('earth-city-lights', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('synthesizes metropolitan night lights concentrated over urban corridors and dark over open ocean', () => {
    const w = 128
    const h = 64
    const fast = createPixelCanvasContext(w, h)
    drawEarthNightLights(fast.ctx, w, h)
    expect(fast.spies.putImageData).toHaveBeenCalledTimes(1)

    const sampleAt = (latDeg: number, lonDeg: number): number => {
      const x = Math.min(w - 1, Math.max(0, Math.round(((lonDeg + 180) / 360) * w)))
      const y = Math.min(h - 1, Math.max(0, Math.round(((90 - latDeg) / 180) * h)))
      return fast.pixels[(y * w + x) * 4]
    }

    // Tokyo (35.68, 139.76) and London (51.5, -0.1) emit strong city lights; South Pacific (Point Nemo) is dark
    expect(sampleAt(35.68, 139.76)).toBeGreaterThan(50)
    expect(sampleAt(51.5, -0.1)).toBeGreaterThan(50)
    expect(sampleAt(-48.8, -123.4)).toBe(0)

    const fallback = createPixelCanvasContext(32, 16, { byteFallback: true })
    drawEarthNightLights(fallback.ctx, 32, 16)
    expect(fallback.spies.putImageData).toHaveBeenCalledTimes(1)

    const nullMock = createPixelCanvasContext(32, 16, { nullImageData: true })
    drawEarthNightLights(nullMock.ctx, 32, 16)
    expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
  })

  it('classifies ocean, ice, and land roughness across Uint32, byte-fallback, and guard paths', () => {
    const source = document.createElement('canvas')

    // Missing canvas, zero dimensions, or missing 2D context return safely
    const noCanvasTex = new THREE.CanvasTexture({} as HTMLCanvasElement)
    expect(() => applyEarthRoughnessFromImage(noCanvasTex, source)).not.toThrow()

    const zeroCanvas = document.createElement('canvas')
    zeroCanvas.width = 0
    zeroCanvas.height = 0
    expect(() =>
      applyEarthRoughnessFromImage(new THREE.CanvasTexture(zeroCanvas), source),
    ).not.toThrow()

    const noCtxCanvas = document.createElement('canvas')
    noCtxCanvas.width = 3
    noCtxCanvas.height = 1
    vi.spyOn(noCtxCanvas, 'getContext').mockReturnValueOnce(null)
    expect(() =>
      applyEarthRoughnessFromImage(new THREE.CanvasTexture(noCtxCanvas), source),
    ).not.toThrow()

    // Byte-fallback buffer + non-flipped draw path
    const fallbackBuf = new Uint8ClampedArray(16).subarray(1, 13)
    fallbackBuf.set([10, 40, 120, 255, 220, 220, 220, 255, 90, 130, 50, 255])
    const fallbackMock = createPixelCanvasContext(3, 1, { initialPixels: fallbackBuf })
    const fbCanvas = document.createElement('canvas')
    fbCanvas.width = 3
    fbCanvas.height = 1
    vi.spyOn(fbCanvas, 'getContext').mockReturnValue(fallbackMock.ctx as never)

    const fbTex = new THREE.CanvasTexture(fbCanvas)
    applyEarthRoughnessFromImage(fbTex, source, false)
    expect(fallbackBuf[0]).toBe(30) // Ocean
    expect(fallbackBuf[4]).toBe(120) // Ice
    expect(fallbackBuf[8]).toBe(225) // Land

    // Null ImageData returns early without throwing
    const nullMock = createPixelCanvasContext(3, 1, { nullImageData: true })
    vi.spyOn(fbCanvas, 'getContext').mockReturnValueOnce(nullMock.ctx as never)
    applyEarthRoughnessFromImage(fbTex, source, true)
    expect(nullMock.spies.putImageData).not.toHaveBeenCalled()
  })
})
