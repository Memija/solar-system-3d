import { describe, expect, it, vi } from 'vitest'

import {
  drawWrappedCrater,
  fillLinearNoiseSurface,
  getUint32View,
  safeCreateImageData,
} from './texture-canvas'

describe('texture-canvas', () => {
  it('validates ImageData creation and Uint32Array view alignment/bounds', () => {
    const validCtx = {
      createImageData: vi.fn((w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4),
      })),
    } as unknown as CanvasRenderingContext2D

    expect(safeCreateImageData(validCtx, 0, 10)).toBeNull()
    expect(safeCreateImageData(validCtx, 4, -1)).toBeNull()
    expect(safeCreateImageData(validCtx, 4, 2)?.data.length).toBe(32)

    const throwingCtx = {
      createImageData: vi.fn(() => {
        throw new Error('OOM')
      }),
    } as unknown as CanvasRenderingContext2D
    expect(safeCreateImageData(throwingCtx, 4, 2)).toBeNull()

    const aligned = new Uint8ClampedArray(16)
    expect(getUint32View(aligned, 4)).toBeInstanceOf(Uint32Array)
    expect(getUint32View(aligned, 5)).toBeNull()

    // Unaligned subarray offset must return null instead of throwing RangeError
    const unaligned = aligned.subarray(1)
    expect(getUint32View(unaligned, 2)).toBeNull()
  })

  it('fills linear noise surfaces on both the Uint32Array fast path and byte-fallback path', () => {
    const realPixels = new Uint8ClampedArray(8 * 4 * 4)
    const realCtx = {
      createImageData: vi.fn(() => ({ width: 8, height: 4, data: realPixels })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D

    const okFast = fillLinearNoiseSurface(realCtx, 8, 4, {
      octaves: 3,
      persistence: 0.5,
      seed: 99,
      r0: 250,
      rScale: 20,
      g0: -10,
      gScale: 5,
      b0: 100,
      bScale: 50,
    })
    expect(okFast).toBe(true)
    expect(realCtx.putImageData).toHaveBeenCalledTimes(1)
    expect(realPixels[3]).toBe(255)
    expect(realPixels[0]).toBeLessThanOrEqual(255)
    expect(realPixels[1]).toBe(0)

    // Short stub buffer triggers byte-wise fallback without throwing
    const stubPixels = new Uint8ClampedArray(4)
    const fallbackCtx = {
      createImageData: vi.fn(() => ({ width: 4, height: 2, data: stubPixels })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D
    expect(
      fillLinearNoiseSurface(fallbackCtx, 4, 2, {
        octaves: 2,
        persistence: 0.5,
        r0: 100,
        rScale: 50,
        g0: 100,
        gScale: 50,
        b0: 100,
        bScale: 50,
      }),
    ).toBe(true)

    // Zero dimensions returns false cleanly
    expect(
      fillLinearNoiseSurface(realCtx, 0, 4, {
        octaves: 2,
        persistence: 0.5,
        r0: 0,
        rScale: 1,
        g0: 0,
        gScale: 1,
        b0: 0,
        bScale: 1,
      }),
    ).toBe(false)
  })

  it('wraps craters seamlessly across u = 0 and u = 1 boundaries', () => {
    const calls: number[] = []
    drawWrappedCrater(100, 50, 20, 10, (x) => calls.push(x))
    expect(calls).toEqual([50])

    calls.length = 0
    drawWrappedCrater(100, 5, 20, 10, (x) => calls.push(x))
    expect(calls).toEqual([5, 105])

    calls.length = 0
    drawWrappedCrater(100, 95, 20, 10, (x) => calls.push(x))
    expect(calls).toEqual([95, -5])

    calls.length = 0
    drawWrappedCrater(100, 50, 20, 60, (x) => calls.push(x))
    expect(calls).toEqual([50, 150, -50])
  })
})
