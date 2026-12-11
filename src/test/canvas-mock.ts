import { vi } from 'vitest'

export interface PixelCanvasMock {
  ctx: CanvasRenderingContext2D
  pixels: Uint8ClampedArray
  spies: {
    createImageData: ReturnType<typeof vi.fn>
    putImageData: ReturnType<typeof vi.fn>
    getImageData: ReturnType<typeof vi.fn>
    drawImage: ReturnType<typeof vi.fn>
    fillRect: ReturnType<typeof vi.fn>
    arc: ReturnType<typeof vi.fn>
    ellipse: ReturnType<typeof vi.fn>
    bezierCurveTo: ReturnType<typeof vi.fn>
    lineTo: ReturnType<typeof vi.fn>
    stroke: ReturnType<typeof vi.fn>
    fill: ReturnType<typeof vi.fn>
    createLinearGradient: ReturnType<typeof vi.fn>
    createRadialGradient: ReturnType<typeof vi.fn>
  }
}

export interface PixelCanvasMockOptions {
  /** Allocate a short unaligned-style buffer so `getUint32View` returns `null` (byte-fallback path). */
  byteFallback?: boolean
  /** Return `null` from `createImageData` to exercise early-return guards. */
  nullImageData?: boolean
  /** Seed pixel data directly (used by `getImageData`). */
  initialPixels?: Uint8ClampedArray
}

export function createPixelCanvasContext(
  w: number,
  h: number,
  options: PixelCanvasMockOptions = {},
): PixelCanvasMock {
  const pixels =
    options.initialPixels ??
    (options.byteFallback
      ? new Uint8ClampedArray(Math.max(4, w * h * 4 + 4)).subarray(1, w * h * 4 + 1)
      : new Uint8ClampedArray(w * h * 4))

  const createImageData = vi.fn(() =>
    options.nullImageData ? null : { width: w, height: h, data: pixels },
  )
  const putImageData = vi.fn()
  const getImageData = vi.fn(() =>
    options.nullImageData ? null : { width: w, height: h, data: pixels },
  )
  const drawImage = vi.fn()
  const fillRect = vi.fn()
  const arc = vi.fn()
  const ellipse = vi.fn()
  const bezierCurveTo = vi.fn()
  const lineTo = vi.fn()
  const stroke = vi.fn()
  const fill = vi.fn()
  const createLinearGradient = vi.fn(() => ({ addColorStop: vi.fn() }))
  const createRadialGradient = vi.fn(() => ({ addColorStop: vi.fn() }))

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    filter: 'none',
    createImageData,
    putImageData,
    getImageData,
    drawImage,
    fillRect,
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo,
    bezierCurveTo,
    arc,
    ellipse,
    fill,
    stroke,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    createLinearGradient,
    createRadialGradient,
  } as unknown as CanvasRenderingContext2D

  return {
    ctx,
    pixels,
    spies: {
      createImageData,
      putImageData,
      getImageData,
      drawImage,
      fillRect,
      arc,
      ellipse,
      bezierCurveTo,
      lineTo,
      stroke,
      fill,
      createLinearGradient,
      createRadialGradient,
    },
  }
}
