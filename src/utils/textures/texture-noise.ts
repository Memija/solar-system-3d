export interface SphereLuts {
  cosLatLut: Float32Array
  sinLatLut: Float32Array
  latLut: Float32Array
  cosPhiLut: Float32Array
  sinPhiLut: Float32Array
}

export function isSmallViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 768
}

export function isMobileTextureViewport(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  if (window.innerWidth > 0 && window.innerWidth <= 768) {
    return true
  }
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  if (hasCoarsePointer && window.innerWidth <= 1024) {
    return true
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  return /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
}

export function isDataSaverEnabled(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData)
}

export function isLowPowerMobileDevice(): boolean {
  if (!isMobileTextureViewport()) {
    return false
  }
  if (isDataSaverEnabled()) {
    return true
  }
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 4
  const lowMemory =
    typeof navigator !== 'undefined' &&
    typeof navigator.deviceMemory === 'number' &&
    navigator.deviceMemory > 0 &&
    navigator.deviceMemory <= 4
  return lowCores || lowMemory
}

export function hashSeed(label: string): number {
  let h = 2166136261
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (Math.abs(h) % 2147483645) + 1
}

export function safeCreateImageData(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): ImageData | null {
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
  if (data && data.buffer && data.buffer.byteLength >= length * 4) {
    return new Uint32Array(data.buffer, data.byteOffset || 0, length)
  }
  return null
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
  } else if (cx + r > w) {
    drawFn(cx - w, cy, r)
  }
}

export function createNoise(
  w: number,
  h: number,
  octaves = 4,
  persistence = 0.5,
  seed = 1234567,
): Float32Array {
  const size = w * h
  const result = new Float32Array(size)

  // Deterministic per-seed Lehmer PRNG so every planet/layer gets unique geology & cloud structure
  const baseNoise = new Float32Array(size)
  let s = (Math.abs(Math.floor(seed)) % 2147483645) + 1
  for (let i = 0; i < size; i++) {
    // Schrage's method: bit-identical to (s * 16807) % 2147483647, but stays in int32
    // arithmetic instead of a floating-point modulo (~2.4x faster for 2M-texel maps)
    const hi = (s / 127773) | 0
    s = 16807 * (s - hi * 127773) - 2836 * hi
    if (s <= 0) {
      s += 2147483647
    }
    baseNoise[i] = (s - 1) / 2147483646
  }

  let maxVal = 0
  let amplitude = 1

  for (let o = 0; o < octaves; o++) {
    const step = Math.max(1, Math.floor(Math.pow(2, octaves - o)))
    const invStep = 1 / step
    const sxLut = new Float32Array(step)
    for (let f = 0; f < step; f++) {
      const fx = f * invStep
      sxLut[f] = fx * fx * (3 - 2 * fx)
    }

    for (let y = 0; y < h; y++) {
      const y0 = Math.floor(y * invStep) * step
      const y1 = Math.min(h - 1, y0 + step)
      const fy = (y - y0) * invStep
      const sy = fy * fy * (3 - 2 * fy)
      const row0 = y0 * w
      const row1 = y1 * w
      const outRow = y * w

      for (let x0 = 0; x0 < w; x0 += step) {
        const x1 = (x0 + step) % w
        const v00 = baseNoise[row0 + x0]
        const v10 = baseNoise[row0 + x1]
        const v01 = baseNoise[row1 + x0]
        const v11 = baseNoise[row1 + x1]

        const c0 = (v00 + (v01 - v00) * sy) * amplitude
        const c1 = (v10 + (v11 - v10) * sy) * amplitude
        const dc = c1 - c0

        const span = Math.min(step, w - x0)
        const baseIdx = outRow + x0
        for (let f = 0; f < span; f++) {
          result[baseIdx + f] += c0 + dc * sxLut[f]
        }
      }
    }
    maxVal += amplitude
    amplitude *= persistence
  }

  const invMaxVal = maxVal > 0 ? 1 / maxVal : 1
  for (let i = 0; i < size; i++) {
    result[i] *= invMaxVal
  }

  return result
}

export function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647)
  n = (n ^ (n >>> 13)) >>> 0
  n = Math.imul(n, 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)
  const n000 = hash3(ix, iy, iz)
  const n100 = hash3(ix + 1, iy, iz)
  const n010 = hash3(ix, iy + 1, iz)
  const n110 = hash3(ix + 1, iy + 1, iz)
  const n001 = hash3(ix, iy, iz + 1)
  const n101 = hash3(ix + 1, iy, iz + 1)
  const n011 = hash3(ix, iy + 1, iz + 1)
  const n111 = hash3(ix + 1, iy + 1, iz + 1)
  const nx00 = n000 + (n100 - n000) * ux
  const nx10 = n010 + (n110 - n010) * ux
  const nx01 = n001 + (n101 - n001) * ux
  const nx11 = n011 + (n111 - n011) * ux
  const nxy0 = nx00 + (nx10 - nx00) * uy
  const nxy1 = nx01 + (nx11 - nx01) * uy
  return nxy0 + (nxy1 - nxy0) * uz
}

export function fbm3D(x: number, y: number, z: number, octaves: number, lacunarity = 2.07): number {
  let val = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    val += noise3D(x * freq, y * freq, z * freq) * amp
    norm += amp
    freq *= lacunarity
    amp *= 0.5
  }
  return val / norm
}

export function ridged3D(x: number, y: number, z: number, octaves: number): number {
  let val = 0
  let amp = 0.55
  let freq = 1
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    const n = 1.0 - Math.abs(noise3D(x * freq, y * freq, z * freq) * 2.0 - 1.0)
    val += n * n * amp
    norm += amp
    freq *= 2.13
    amp *= 0.48
  }
  return val / norm
}

export function smoothstep(e0: number, e1: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export function createSphereLuts(w: number, h: number): SphereLuts {
  const cosLatLut = new Float32Array(h)
  const sinLatLut = new Float32Array(h)
  const latLut = new Float32Array(h)
  for (let y = 0; y < h; y++) {
    const lat = (0.5 - (y + 0.5) / h) * Math.PI
    latLut[y] = lat
    cosLatLut[y] = Math.cos(lat)
    sinLatLut[y] = Math.sin(lat)
  }
  const cosPhiLut = new Float32Array(w)
  const sinPhiLut = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    const phi = ((x + 0.5) / w) * Math.PI * 2
    cosPhiLut[x] = Math.cos(phi)
    sinPhiLut[x] = Math.sin(phi)
  }
  return { cosLatLut, sinLatLut, latLut, cosPhiLut, sinPhiLut }
}
