import { vi } from 'vitest'

export interface MockCanvasContext2D {
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  filter: string
  font: string
  textAlign: CanvasTextAlign
  textBaseline: CanvasTextBaseline
  globalAlpha: number
  globalCompositeOperation: GlobalCompositeOperation
  shadowBlur: number
  shadowColor: string
  fillRect: ReturnType<typeof vi.fn>
  clearRect: ReturnType<typeof vi.fn>
  getImageData: ReturnType<typeof vi.fn>
  putImageData: ReturnType<typeof vi.fn>
  createImageData: ReturnType<typeof vi.fn>
  createLinearGradient: ReturnType<typeof vi.fn>
  createRadialGradient: ReturnType<typeof vi.fn>
  setTransform: ReturnType<typeof vi.fn>
  drawImage: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  fillText: ReturnType<typeof vi.fn>
  strokeText: ReturnType<typeof vi.fn>
  restore: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  bezierCurveTo: ReturnType<typeof vi.fn>
  quadraticCurveTo: ReturnType<typeof vi.fn>
  setLineDash: ReturnType<typeof vi.fn>
  roundRect: ReturnType<typeof vi.fn>
  closePath: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
  translate: ReturnType<typeof vi.fn>
  scale: ReturnType<typeof vi.fn>
  rotate: ReturnType<typeof vi.fn>
  arc: ReturnType<typeof vi.fn>
  ellipse: ReturnType<typeof vi.fn>
  fill: ReturnType<typeof vi.fn>
  measureText: ReturnType<typeof vi.fn>
  transform: ReturnType<typeof vi.fn>
  rect: ReturnType<typeof vi.fn>
  clip: ReturnType<typeof vi.fn>
}

export function createMockCanvasContext(
  overrides: Partial<MockCanvasContext2D> = {},
): MockCanvasContext2D {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    filter: 'none',
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    getImageData: vi.fn((_x?: number, _y?: number, w = 2, h = 2) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(16),
    })),
    putImageData: vi.fn(),
    createImageData: vi.fn((w = 2, h = 2) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(16),
    })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    setLineDash: vi.fn(),
    roundRect: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    measureText: vi.fn((text?: string) => ({ width: (text?.length || 6) * 14 })),
    transform: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    ...overrides,
  }
}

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
  /** Allocate an unaligned subarray so `getUint32View` returns `null` (byte-fallback path). */
  byteFallback?: boolean
  /** Return `null` from `createImageData`/`getImageData` to exercise early-return guards. */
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

  const mock = createMockCanvasContext({
    createImageData: vi.fn(() =>
      options.nullImageData ? null : { width: w, height: h, data: pixels },
    ),
    getImageData: vi.fn(() =>
      options.nullImageData ? null : { width: w, height: h, data: pixels },
    ),
  })

  return {
    ctx: mock as unknown as CanvasRenderingContext2D,
    pixels,
    spies: {
      createImageData: mock.createImageData,
      putImageData: mock.putImageData,
      getImageData: mock.getImageData,
      drawImage: mock.drawImage,
      fillRect: mock.fillRect,
      arc: mock.arc,
      ellipse: mock.ellipse,
      bezierCurveTo: mock.bezierCurveTo,
      lineTo: mock.lineTo,
      stroke: mock.stroke,
      fill: mock.fill,
      createLinearGradient: mock.createLinearGradient,
      createRadialGradient: mock.createRadialGradient,
    },
  }
}
