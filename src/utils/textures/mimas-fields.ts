import { stampHerschelCrater } from './mimas-herschel'
import { computeScallopedRadiusNorm, prepareSphericalCrater } from './spherical-crater'
import type { SphereLuts } from './texture-noise'
import { createNoise, createSphereLuts } from './texture-noise'

export interface MimasFields {
  bumpField: Float32Array
  albedoMod: Float32Array
  baseNoise: Float32Array
  fineNoise: Float32Array
}

interface MimasStampContext {
  w: number
  h: number
  luts: SphereLuts
  bumpField: Float32Array
  albedoMod: Float32Array
  rand: () => number
}

interface MimasCraterSpec {
  centerU: number
  centerLat: number
  angRadius: number
  depth: number
  hasPeak: boolean
  rimBright: number
  sharpness: number
}

let mimasFieldCache: { w: number; h: number; fields: MimasFields } | null = null

export function clearMimasFieldCache(): void {
  mimasFieldCache = null
}

function stampMimasCrater(ctx: MimasStampContext, spec: MimasCraterSpec): void {
  const { w, h, luts, bumpField, albedoMod, rand } = ctx
  const { centerU, centerLat, angRadius, depth, hasPeak, rimBright, sharpness } = spec
  const { cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = luts

  const c = prepareSphericalCrater({ w, h, centerU, centerLat, outerReach: angRadius * 1.46, rand })
  const useScallop = angRadius > 0.015

  for (let y = c.minY; y <= c.maxY; y++) {
    const cLat = cosLatLut[y]
    const sLat = sinLatLut[y]
    const rowBase = y * w
    const fullRow = c.spanX * 2 >= w
    const dxStart = fullRow ? 0 : -c.spanX
    const dxEnd = fullRow ? w - 1 : c.spanX

    for (let dx = dxStart; dx <= dxEnd; dx++) {
      const x = fullRow ? dx : (((c.centerPx + dx) % w) + w) % w
      const px = -cosPhiLut[x] * cLat
      const py = sLat
      const pz = sinPhiLut[x] * cLat

      const dot = c.cx * px + c.cy * py + c.cz * pz
      if (dot < c.cosOuter) {
        continue
      }

      const ang = Math.acos(Math.max(-1, Math.min(1, dot)))
      const rNorm = useScallop
        ? computeScallopedRadiusNorm(c, px, py, pz, ang, angRadius)
        : ang / angRadius
      if (rNorm >= 1.42) {
        continue
      }

      const idx = rowBase + x
      let dh = 0
      let da = 0
      let preserve = 0.88

      if (rNorm < 1.0) {
        // Steep sharp-walled lunar/icy impact bowl (high exponent gives crisp rim cliff edge)
        const wallT = Math.pow(rNorm, sharpness)
        const rimLip = Math.exp(-Math.pow((rNorm - 1.0) / 0.085, 2))
        dh = -depth * (1.0 - wallT) + depth * 0.36 * rimLip
        // Subtle natural icy albedo modulation (avoid uniform chalk-white outline rings)
        const scarp = Math.exp(-Math.pow((rNorm - 0.95) / 0.11, 2))
        da = -depth * 6.0 * (1.0 - wallT) + rimBright * 0.32 * scarp
        preserve = rNorm < 0.84 ? 0.28 : 0.28 + ((rNorm - 0.84) / 0.16) * 0.54

        if (hasPeak && rNorm < 0.32) {
          const peakR = rNorm / 0.32
          const peakH = Math.pow(1.0 - peakR, 1.75) * depth * 0.58
          dh += peakH
          da += peakH * 14
        }
      } else {
        // Crisp raised exterior rim ridge tapering cleanly into surrounding terrain
        const outT = (rNorm - 1.0) / 0.4
        const rimFall = Math.pow(Math.max(0, 1.0 - outT), 2.4)
        dh = depth * 0.36 * rimFall
        da = rimBright * 0.3 * rimFall
        preserve = 0.72 + Math.min(1, outT) * 0.28
      }

      bumpField[idx] = bumpField[idx] * preserve + dh
      albedoMod[idx] = albedoMod[idx] * (0.7 + 0.3 * preserve) + da
    }
  }
}

const POST_HERSCHEL_CRATERS: ReadonlyArray<MimasCraterSpec> = [
  {
    centerU: 0.402,
    centerLat: -0.31,
    angRadius: 0.044,
    depth: 0.34,
    hasPeak: false,
    rimBright: 12,
    sharpness: 3.6,
  },
  {
    centerU: 0.448,
    centerLat: 0.275,
    angRadius: 0.03,
    depth: 0.29,
    hasPeak: false,
    rimBright: 11,
    sharpness: 3.6,
  },
  {
    centerU: 0.394,
    centerLat: 0.07,
    angRadius: 0.025,
    depth: 0.27,
    hasPeak: false,
    rimBright: 10,
    sharpness: 3.6,
  },
  {
    centerU: 0.438,
    centerLat: -0.105,
    angRadius: 0.023,
    depth: 0.26,
    hasPeak: false,
    rimBright: 10,
    sharpness: 3.6,
  },
  {
    centerU: 0.408,
    centerLat: -0.155,
    angRadius: 0.018,
    depth: 0.23,
    hasPeak: false,
    rimBright: 9,
    sharpness: 3.6,
  },
  {
    centerU: 0.428,
    centerLat: 0.165,
    angRadius: 0.019,
    depth: 0.23,
    hasPeak: false,
    rimBright: 9,
    sharpness: 3.6,
  },
  {
    centerU: 0.382,
    centerLat: -0.085,
    angRadius: 0.017,
    depth: 0.22,
    hasPeak: false,
    rimBright: 9,
    sharpness: 3.6,
  },
  {
    centerU: 0.454,
    centerLat: -0.02,
    angRadius: 0.02,
    depth: 0.24,
    hasPeak: false,
    rimBright: 9,
    sharpness: 3.6,
  },
]

function computeMimasFields(w: number, h: number): MimasFields {
  // Synthesizes a true spherical height-field (saturated multi-scale Cassini-style impact craters +
  // organically terraced Herschel Crater + jagged multi-lobe central mountain massif) used for both
  // Mimas's silvery-ice albedo map and its full-resolution dedicated heightfield bump map.
  const total = w * h
  const baseNoise = createNoise(w, h, 6, 0.56, 178901)
  const fineNoise = createNoise(w, h, 4, 0.62, 178907)
  const bumpField = new Float32Array(total)
  const albedoMod = new Float32Array(total)
  const luts = createSphereLuts(w, h)

  // Base multi-scale icy regolith undulations (subtle regional albedo mottling, zero dark blobs)
  for (let i = 0; i < total; i++) {
    bumpField[i] = (baseNoise[i] - 0.5) * 0.14 + (fineNoise[i] - 0.5) * 0.1
    albedoMod[i] = (baseNoise[i] - 0.5) * 22 + (fineNoise[i] - 0.5) * 11
  }

  // Deterministic PRNG for power-law saturated Cassini-style cratering across Mimas
  let seed = 1789421
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const randLat = () => Math.asin(Math.max(-0.996, Math.min(0.996, rand() * 2 - 1)))
  const stampCtx: MimasStampContext = { w, h, luts, bumpField, albedoMod, rand }

  // 1. Pre-Herschel saturated ancient & mature craters (uniform spherical distribution via asin(2u-1))
  for (let i = 0; i < 24; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.08 + rand() * 0.075,
      depth: 0.32 + rand() * 0.14,
      hasPeak: rand() > 0.45,
      rimBright: 9,
      sharpness: 2.9,
    })
  }
  for (let i = 0; i < 110; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.04 + rand() * 0.044,
      depth: 0.3 + rand() * 0.14,
      hasPeak: rand() > 0.72,
      rimBright: 10,
      sharpness: 3.3,
    })
  }
  for (let i = 0; i < 340; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.019 + rand() * 0.022,
      depth: 0.26 + rand() * 0.12,
      hasPeak: false,
      rimBright: 9,
      sharpness: 3.5,
    })
  }
  for (let i = 0; i < 950; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.009 + rand() * 0.011,
      depth: 0.21 + rand() * 0.1,
      hasPeak: false,
      rimBright: 8,
      sharpness: 3.6,
    })
  }

  // 2. Colossal Herschel Crater
  stampHerschelCrater(w, h, luts, bumpField, albedoMod)

  // 3. Post-Herschel crisp younger impacts stamped across ALL terrain (including Herschel's floor, walls & rim!)
  // Notable craters breaking Herschel's southern rim & pockmarking its floor (as seen in Cassini ISS imagery)
  for (const crater of POST_HERSCHEL_CRATERS) {
    stampMimasCrater(stampCtx, crater)
  }

  for (let i = 0; i < 95; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.014 + rand() * 0.024,
      depth: 0.24 + rand() * 0.12,
      hasPeak: false,
      rimBright: 10,
      sharpness: 3.6,
    })
  }
  for (let i = 0; i < 450; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.007 + rand() * 0.011,
      depth: 0.19 + rand() * 0.09,
      hasPeak: false,
      rimBright: 8,
      sharpness: 3.6,
    })
  }
  for (let i = 0; i < 1600; i++) {
    stampMimasCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.0034 + rand() * 0.0055,
      depth: 0.15 + rand() * 0.08,
      hasPeak: false,
      rimBright: 7,
      sharpness: 3.5,
    })
  }

  return { bumpField, albedoMod, baseNoise, fineNoise }
}

export function getMimasFields(w: number, h: number): MimasFields {
  if (!mimasFieldCache || mimasFieldCache.w !== w || mimasFieldCache.h !== h) {
    mimasFieldCache = { w, h, fields: computeMimasFields(w, h) }
  }
  return mimasFieldCache.fields
}
