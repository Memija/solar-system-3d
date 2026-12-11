import { getUint32View, safeCreateImageData } from './texture-canvas'
import { createNoise } from './texture-noise'

export function drawJupiter(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 5, 0.5)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    // Characteristic horizontal band turbulence
    const bandBase = (Math.sin(lat * 16) * 0.5 + Math.sin(lat * 32) * 0.2 + 0.7) * 0.5
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const n = noise[idx]
      const combined = bandBase + n * 0.3
      let r: number
      let g: number
      let b: number

      // Belts and zones (russet, ochre, cream, and white)
      if (combined > 0.65) {
        r = 185 + ((n * 35) | 0)
        g = 105 + ((n * 30) | 0)
        b = 65 + ((n * 20) | 0)
      } else if (combined > 0.45) {
        r = 215 + ((n * 30) | 0)
        g = 165 + ((n * 30) | 0)
        b = 120 + ((n * 25) | 0)
      } else {
        r = 240 + ((n * 15) | 0)
        g = 220 + ((n * 20) | 0)
        b = 190 + ((n * 25) | 0)
      }

      if (u32) {
        u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = idx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Draw Great Red Spot (southern hemisphere)
  const grsX = w * 0.62
  const grsY = h * 0.68
  const radX = 65
  const radY = 40

  const grsGrad = ctx.createRadialGradient(grsX, grsY, 5, grsX, grsY, radX)
  grsGrad.addColorStop(0, 'rgba(215, 65, 30, 0.95)')
  grsGrad.addColorStop(0.6, 'rgba(235, 120, 60, 0.85)')
  grsGrad.addColorStop(1, 'rgba(215, 165, 90, 0.0)')

  ctx.fillStyle = grsGrad
  ctx.beginPath()
  ctx.ellipse(grsX, grsY, radX, radY, 0, 0, Math.PI * 2)
  ctx.fill()

  // GRS central vortex core
  ctx.fillStyle = 'rgba(180, 45, 20, 0.9)'
  ctx.beginPath()
  ctx.ellipse(grsX - 4, grsY, radX * 0.35, radY * 0.4, 0.1, 0, Math.PI * 2)
  ctx.fill()
}

export function drawSaturn(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 4, 0.45)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    const band = Math.sin(lat * 20) * 0.25 + Math.sin(lat * 8) * 0.4
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const v = band + noise[idx] * 0.2
      const r = (220 + v * 30) | 0
      const g = (195 + v * 35) | 0
      const b = (145 + v * 30) | 0

      if (u32) {
        u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = idx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawUranus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 3, 0.4)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    const polarGlow = Math.cos(lat) * 0.15
    const baseR = 145 + polarGlow * 30
    const baseG = 215 + polarGlow * 20
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const n = noise[idx] * 0.1
      const r = (baseR + n * 20) | 0
      const g = (baseG + n * 15) | 0
      const b = (235 + n * 15) | 0

      if (u32) {
        u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = idx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawNeptune(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 4, 0.5)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    const band = Math.sin(lat * 14) * 0.2
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const n = noise[idx]
      const bn = band + n
      const r = (35 + bn * 30) | 0
      const g = (80 + bn * 45) | 0
      const b = (210 + n * 35) | 0

      if (u32) {
        u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = idx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

function sampleSaturnRingRgba(t: number): [number, number, number, number] {
  // C Ring (inner, translucent dusty charcoal-amber): 0.0 to 0.25
  if (t < 0.25) {
    const cWave = Math.sin(t * 260) * 14
    return [164, 148, 126, Math.max(0, Math.min(255, Math.floor(t * 4 * 115 + cWave)))]
  }
  // B Ring (main, bright, high optical depth with fine Cassini ringlets): 0.25 to 0.63
  if (t < 0.63) {
    const ringlet = Math.sin(t * 210) * 18 + Math.sin(t * 590) * 9
    return [
      Math.min(255, Math.floor(228 + ringlet)),
      Math.min(255, Math.floor(208 + ringlet)),
      Math.min(255, Math.floor(168 + ringlet)),
      Math.min(250, Math.floor(232 + Math.sin(t * 95) * 14)),
    ]
  }
  // Cassini Division (Huygens gap): 0.63 to 0.71
  if (t < 0.71) {
    return [58, 48, 40, 12]
  }
  // A Ring (outer bright icy ring with Encke & Keeler gaps): 0.71 to 0.98
  if (t < 0.98) {
    if (t > 0.895 && t < 0.915) {
      // Encke Gap
      return [215, 195, 155, 8]
    }
    if (t > 0.962 && t < 0.968) {
      // Keeler Gap
      return [215, 195, 155, 14]
    }
    const aWave = Math.sin(t * 280) * 12
    return [
      Math.min(255, Math.floor(212 + aWave)),
      Math.min(255, Math.floor(192 + aWave)),
      Math.min(255, Math.floor(158 + aWave)),
      Math.floor(188 + aWave * 0.5),
    ]
  }
  // Faint F-ring / outer feathering
  return [215, 195, 155, Math.max(0, Math.floor((1.0 - t) * 50 * 48))]
}

export function drawRingTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  name: string,
): void {
  const imgData = safeCreateImageData(ctx, width, height)
  if (!imgData) {
    return
  }
  const data = imgData.data

  for (let x = 0; x < width; x++) {
    const t = x / width // 0 at inner radius, 1 at outer radius
    let r: number
    let g: number
    let b: number
    let alpha: number

    if (name === 'Saturn') {
      ;[r, g, b, alpha] = sampleSaturnRingRgba(t)
    } else {
      // Uranus / Neptune / ice-giant narrow ringlets
      const band1 = t > 0.24 && t < 0.34 ? 120 : 0
      const band2 = t > 0.45 && t < 0.58 ? 145 : 0
      const epsilon = t > 0.74 && t < 0.88 ? 185 : 0
      alpha = Math.max(band1, band2, epsilon)
      r = 182
      g = 206
      b = 228
    }

    for (let y = 0; y < height; y++) {
      const p = (y * width + x) * 4
      data[p] = r
      data[p + 1] = g
      data[p + 2] = b
      data[p + 3] = alpha
    }
  }

  ctx.putImageData(imgData, 0, 0)
}
