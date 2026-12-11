import { createNoise } from './texture-noise'

export interface LinearNoiseSurfaceSpec {
  octaves: number
  persistence: number
  seed?: number
  r0: number
  rScale: number
  g0: number
  gScale: number
  b0: number
  bScale: number
}

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([0x11223344]).buffer)[0] === 0x44

export function safeCreateImageData(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): ImageData | null {
  if (w <= 0 || h <= 0) {
    return null
  }
  try {
    if (typeof ctx.createImageData === 'function') {
      const data = ctx.createImageData(w, h)
      if (data && data.data) {
        return data
      }
    }
  } catch {
    // fallback
  }
  return null
}

export function getUint32View(data: Uint8ClampedArray, length: number): Uint32Array | null {
  if (
    IS_LITTLE_ENDIAN &&
    data &&
    data.buffer &&
    length >= 0 &&
    (data.byteOffset & 3) === 0 &&
    data.byteLength >= length * 4
  ) {
    return new Uint32Array(data.buffer, data.byteOffset, length)
  }
  return null
}

/**
 * Synthesize a seamless 2D noise surface and fill an RGBA canvas using linear channel ramps.
 * Uses a fast 32-bit packed pixel loop on real little-endian ImageData buffers and falls back
 * to byte-wise writes otherwise.
 */
export function fillLinearNoiseSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spec: LinearNoiseSurfaceSpec,
): boolean {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return false
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, spec.octaves, spec.persistence, spec.seed)
  const { r0, rScale, g0, gScale, b0, bScale } = spec

  if (u32) {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const rRaw = (r0 + n * rScale) | 0
      const gRaw = (g0 + n * gScale) | 0
      const bRaw = (b0 + n * bScale) | 0
      const r = rRaw > 255 ? 255 : rRaw < 0 ? 0 : rRaw
      const g = gRaw > 255 ? 255 : gRaw < 0 ? 0 : gRaw
      const b = bRaw > 255 ? 255 : bRaw < 0 ? 0 : bRaw
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      data[p] = (r0 + n * rScale) | 0
      data[p + 1] = (g0 + n * gScale) | 0
      data[p + 2] = (b0 + n * bScale) | 0
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
  return true
}

/**
 * Draw an impact crater wrapped seamlessly across the equirectangular u = 0 / 1 boundary.
 */
export function drawWrappedCrater(
  w: number,
  cx: number,
  cy: number,
  r: number,
  drawFn: (x: number, y: number, radius: number) => void,
): void {
  drawFn(cx, cy, r)
  if (cx - r < 0) {
    drawFn(cx + w, cy, r)
  }
  if (cx + r > w) {
    drawFn(cx - w, cy, r)
  }
}
