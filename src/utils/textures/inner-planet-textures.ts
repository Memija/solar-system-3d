import { createNoise, drawWrappedCrater, getUint32View, safeCreateImageData } from './texture-noise'

export function drawMercury(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 6, 0.55, 10113)

  if (u32) {
    for (let idx = 0; idx < total; idx++) {
      const base = (100 + noise[idx] * 110) | 0
      const r = base + 8 > 255 ? 255 : base + 8
      const g = base + 4 > 255 ? 255 : base + 4
      u32[idx] = (255 << 24) | (base << 16) | (g << 8) | r
    }
  } else {
    for (let idx = 0; idx < total; idx++) {
      const base = (100 + noise[idx] * 110) | 0
      const p = idx * 4
      data[p] = Math.min(255, base + 8)
      data[p + 1] = Math.min(255, base + 4)
      data[p + 2] = base
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Add impact craters wrapped seamlessly across u = 0 / 1
  ctx.fillStyle = 'rgba(40, 40, 40, 0.4)'
  ctx.strokeStyle = 'rgba(210, 210, 210, 0.35)'
  ctx.lineWidth = 2

  let seed = 42
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }

  for (let i = 0; i < 350; i++) {
    const cx = rand() * w
    const cy = (0.1 + rand() * 0.8) * h
    const r = 3 + rand() * 22

    drawWrappedCrater(w, cx, cy, r, (x, y, rad) => {
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      if (rad > 12) {
        ctx.fillStyle = 'rgba(230, 230, 230, 0.4)'
        ctx.beginPath()
        ctx.arc(x, y, rad * 0.25, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(40, 40, 40, 0.4)'
      }
    })
  }
}

export function drawVenus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise1 = createNoise(w, h, 5, 0.5, 20229)
  const noise2 = createNoise(w, h, 3, 0.6, 20987)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    const latFlow = Math.sin(lat * 3) * 0.15
    const shiftOffset = (Math.floor(latFlow * w) + w) % w
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const shiftX = (x + shiftOffset) % w
      const idx = rowBase + shiftX
      const n = noise1[idx] * 0.6 + noise2[idx] * 0.4
      const r = (220 + n * 35) | 0
      const g = (180 + n * 45) | 0
      const b = (110 + n * 40) | 0
      const outIdx = rowBase + x

      if (u32) {
        u32[outIdx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = outIdx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Add prominent horizontal cloud storm bands
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, 'rgba(190, 140, 70, 0.35)')
  grad.addColorStop(0.2, 'rgba(245, 210, 140, 0.1)')
  grad.addColorStop(0.5, 'rgba(215, 165, 90, 0.25)')
  grad.addColorStop(0.8, 'rgba(245, 210, 140, 0.1)')
  grad.addColorStop(1, 'rgba(190, 140, 70, 0.35)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
}

const EARTH_COL_ICE = (255 << 24) | (255 << 16) | (248 << 8) | 240
const EARTH_COL_MTN = (255 << 24) | (120 << 16) | (145 << 8) | 165
const EARTH_COL_DESERT = (255 << 24) | (110 << 16) | (170 << 8) | 195
const EARTH_COL_FOREST = (255 << 24) | (45 << 16) | (115 << 8) | 45
const EARTH_COL_COAST = (255 << 24) | (150 << 16) | (95 << 8) | 25
const EARTH_COL_OCEAN = (255 << 24) | (105 << 16) | (40 << 8) | 10

function classifyEarthColorU32(
  n: number,
  isPolar: boolean,
  isSubPolar: boolean,
  isDesertLat: boolean,
): number {
  if (isPolar || (isSubPolar && n > 0.35)) {
    return EARTH_COL_ICE
  }
  if (n > 0.52) {
    if (n > 0.68) {
      return EARTH_COL_MTN
    }
    return isDesertLat && n > 0.58 ? EARTH_COL_DESERT : EARTH_COL_FOREST
  }
  return n > 0.49 ? EARTH_COL_COAST : EARTH_COL_OCEAN
}

export function drawEarth(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise = createNoise(w, h, 6, 0.55)

  for (let y = 0; y < h; y++) {
    const lat = y / h // 0 (North Pole) to 1 (South Pole)
    const isPolar = lat < 0.12 || lat > 0.88
    const isSubPolar = lat < 0.18 || lat > 0.82
    const isDesertLat = lat > 0.35 && lat < 0.55
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const col = classifyEarthColorU32(noise[idx], isPolar, isSubPolar, isDesertLat)

      if (u32) {
        u32[idx] = col
      } else {
        const p = idx * 4
        data[p] = col & 0xff
        data[p + 1] = (col >>> 8) & 0xff
        data[p + 2] = (col >>> 16) & 0xff
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawEarthClouds(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise1 = createNoise(w, h, 6, 0.55, 31337)
  const noise2 = createNoise(w, h, 4, 0.65, 32993)
  const noise3 = createNoise(w, h, 2, 0.75, 34711)

  // Precompute longitude trig tables so Math.sin is not called 2M times in the inner pixel loop
  const sinLonLut = new Float32Array(w)
  const cosLonLut = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    const angle = (x / w) * Math.PI * 8
    sinLonLut[x] = Math.sin(angle)
    cosLonLut[x] = Math.cos(angle)
  }

  for (let y = 0; y < h; y++) {
    const lat = y / h // 0 = North pole, 0.5 = Equator, 1 = South pole

    // Earth atmospheric meteorological circulation belts:
    // 1. ITCZ: Intense equatorial convective cloud band
    const itcz = Math.exp(-Math.pow((lat - 0.5) * 16, 2)) * 0.18

    // 2. Mid-latitude storm tracks (35 - 55 deg N & S) with cyclonic waves
    const midLatWaveNorth = Math.exp(-Math.pow((lat - 0.28) * 9, 2)) * 0.16
    const midLatWaveSouth = Math.exp(-Math.pow((lat - 0.72) * 9, 2)) * 0.16
    const midLatBelts = midLatWaveNorth + midLatWaveSouth

    // 3. Subtropical high-pressure clear belts (Sahara, Kalahari, oceanic dry zones at ~20-30 deg)
    const dryZoneNorth = Math.exp(-Math.pow((lat - 0.38) * 12, 2)) * 0.12
    const dryZoneSouth = Math.exp(-Math.pow((lat - 0.62) * 12, 2)) * 0.12
    const dryZones = dryZoneNorth + dryZoneSouth

    const latBias = itcz + midLatBelts - dryZones
    const hasVorticity = midLatBelts > 0.05
    const sinLat14 = hasVorticity ? Math.sin(lat * 14) * 0.07 : 0
    const cosLat14 = hasVorticity ? Math.cos(lat * 14) * 0.07 : 0
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const cycloneVorticity = hasVorticity ? sinLonLut[x] * cosLat14 + cosLonLut[x] * sinLat14 : 0

      // Multi-scale cloud noise synthesis
      const rawN = noise1[idx] * 0.52 + noise2[idx] * 0.33 + noise3[idx] * 0.15
      const n = rawN + latBias + cycloneVorticity

      let alpha = 0
      if (n > 0.53) {
        if (n > 0.58) {
          alpha = Math.min(255, (210 + (n - 0.58) * 450) | 0)
        } else {
          const t = (n - 0.53) * 20
          alpha = (60 + t * 150) | 0
        }
      }

      if (u32) {
        u32[idx] = (alpha << 24) | 0x00ffffff
      } else {
        const p = idx * 4
        data[p] = 255
        data[p + 1] = 255
        data[p + 2] = 255
        data[p + 3] = alpha
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 6, 0.55)

  if (u32) {
    for (let idx = 0; idx < total; idx++) {
      const n = noise[idx]
      const base = (n < 0.45 ? 65 + n * 60 : 140 + n * 90) | 0
      u32[idx] = 0xff000000 | (base << 16) | (base << 8) | base
    }
  } else {
    for (let idx = 0; idx < total; idx++) {
      const n = noise[idx]
      const p = idx * 4
      const base = (n < 0.45 ? 65 + n * 60 : 140 + n * 90) | 0
      data[p] = base
      data[p + 1] = base
      data[p + 2] = base
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Impact craters and ray systems
  ctx.fillStyle = 'rgba(30, 30, 30, 0.5)'
  ctx.strokeStyle = 'rgba(240, 240, 240, 0.4)'
  ctx.lineWidth = 1.5

  let seed = 101
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }

  for (let i = 0; i < 400; i++) {
    const cx = rand() * w
    const cy = (0.05 + rand() * 0.9) * h
    const r = 2 + rand() * 18

    drawWrappedCrater(w, cx, cy, r, (x, y, rad) => {
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  }
}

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
  let seed = 777
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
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
