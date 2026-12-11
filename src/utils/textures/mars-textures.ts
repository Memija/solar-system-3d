import { drawWrappedCrater, getUint32View, safeCreateImageData } from './texture-canvas'
import { createLcgRandom, createNoise } from './texture-noise'

function computeMarsPolarFrostFactor(
  lat: number,
  lon: number,
  n: number,
  fn: number,
  isNorth: boolean,
): number {
  if (isNorth) {
    const northSpiral = Math.sin(lon * 3 + (1.0 - lat * 15)) * 0.008
    const northCapEdge = 0.035 + n * 0.015 + northSpiral
    if (lat < northCapEdge + 0.02) {
      return Math.min(1, Math.max(0, ((northCapEdge + 0.02 - lat) / 0.025) * (0.6 + fn * 0.4)))
    }
    return 0
  }
  const southSpiral = Math.sin(lon * 2 + lat * 15) * 0.006
  const southCapEdge = 0.965 - n * 0.012 + southSpiral
  if (lat > southCapEdge - 0.02) {
    return Math.min(1, Math.max(0, ((lat - (southCapEdge - 0.02)) / 0.025) * (0.6 + fn * 0.4)))
  }
  return 0
}

function drawMarsFeatures(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Olympus Mons volcano
  ctx.fillStyle = 'rgba(120, 45, 25, 0.7)'
  ctx.beginPath()
  ctx.arc(w * 0.26, h * 0.43, 24, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(55, 18, 10, 0.8)'
  ctx.beginPath()
  ctx.arc(w * 0.26, h * 0.43, 8, 0, Math.PI * 2)
  ctx.fill()

  // Impact craters in southern highlands
  ctx.fillStyle = 'rgba(45, 15, 10, 0.35)'
  ctx.strokeStyle = 'rgba(215, 120, 80, 0.3)'
  ctx.lineWidth = 1.5
  const rand = createLcgRandom(777)
  for (let i = 0; i < 120; i++) {
    const cx = rand() * w
    const cy = (0.45 + rand() * 0.45) * h
    const cr = 2 + rand() * 12
    drawWrappedCrater(w, cx, cy, cr, (x, y, rad) => {
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  }
}

export function drawMars(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 6, 0.52, 41519)
  const fineNoise = createNoise(w, h, 3, 0.6, 42899)
  const invW2Pi = (Math.PI * 2) / w

  for (let y = 0; y < h; y++) {
    const lat = y / h // 0 = North pole, 1 = South pole
    const nearNorthPole = lat < 0.08
    const nearSouthPole = lat > 0.92
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const n = noise[idx]

      // Base Martian iron-oxide colors
      let r: number
      let g: number
      let b: number

      if (n > 0.58) {
        // Dark volcanic basaltic provinces (Syrtis Major, Acidalia, etc.)
        r = (135 + n * 45) | 0
        g = (55 + n * 25) | 0
        b = (35 + n * 18) | 0
      } else {
        // Rusty reddish-ochre desert regolith & sand seas
        r = (190 + n * 45) | 0
        g = (82 + n * 30) | 0
        b = (45 + n * 20) | 0
      }

      // Natural organic polar ice caps with spiral pinwheel chasmata (Chasma Boreale)
      if (nearNorthPole || nearSouthPole) {
        const fn = fineNoise[idx]
        const frostFactor = computeMarsPolarFrostFactor(lat, x * invW2Pi, n, fn, nearNorthPole)
        if (frostFactor > 0) {
          const iceR = 230 + ((fn * 20) | 0)
          const iceG = 220 + ((fn * 20) | 0)
          const iceB = 210 + ((fn * 25) | 0)
          r = (r * (1 - frostFactor) + iceR * frostFactor) | 0
          g = (g * (1 - frostFactor) + iceG * frostFactor) | 0
          b = (b * (1 - frostFactor) + iceB * frostFactor) | 0
        }
      }

      const cr = r > 255 ? 255 : r
      const cg = g > 255 ? 255 : g
      const cb = b > 255 ? 255 : b
      if (u32) {
        u32[idx] = (255 << 24) | (cb << 16) | (cg << 8) | cr
      } else {
        const p = idx * 4
        data[p] = cr
        data[p + 1] = cg
        data[p + 2] = cb
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
  drawMarsFeatures(ctx, w, h)
}
