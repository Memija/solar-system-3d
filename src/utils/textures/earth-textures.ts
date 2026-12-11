import { getUint32View, safeCreateImageData } from './texture-canvas'
import { createNoise } from './texture-noise'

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
