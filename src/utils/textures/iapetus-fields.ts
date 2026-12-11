import { applyIapetusEquatorialRidge } from './iapetus-ridge'
import { computeScallopedRadiusNorm, prepareSphericalCrater } from './spherical-crater'
import type { SphereLuts } from './texture-noise'
import { createNoise, createSphereLuts, ridged3D } from './texture-noise'

export interface IapetusFields {
  bumpField: Float32Array
  craterFloorMask: Float32Array
  ridgeMask: Float32Array
  fineNoise: Float32Array
  baseNoise: Float32Array
}

interface IapetusStampContext {
  w: number
  h: number
  luts: SphereLuts
  bumpField: Float32Array
  craterFloorMask: Float32Array
  rand: () => number
}

interface IapetusCraterSpec {
  centerU: number
  centerLat: number
  angRadius: number
  depth: number
  hasPeak: boolean
  sharpness: number
  isGiantBasin?: boolean
}

// [centerU, centerLat, angRadius, depth, sharpness, isGiantBasin]
const IAPETUS_NAMED_BASINS: ReadonlyArray<
  readonly [number, number, number, number, number, boolean]
> = [
  [0.8, -0.58, 0.3, 0.48, 3.5, true], // Engelier (~504 km)
  [0.71, -0.82, 0.22, 0.38, 3.3, true], // Gerin (~445 km)
  [0.52, 0.34, 0.32, 0.46, 3.4, true], // Turgis (~580 km)
  [0.37, 0.56, 0.21, 0.38, 3.3, true], // Falsaron (~424 km)
  [0.89, 0.88, 0.13, 0.34, 3.5, false], // Roland (~144 km)
  [0.24, 0.09, 0.14, 0.33, 3.4, false], // Abisme
  [0.64, -0.22, 0.16, 0.34, 3.4, false], // Malun
]

// [count, minRadius, radiusSpan, minDepth, depthSpan, sharpness, peakThreshold?]
type CraterTier = readonly [number, number, number, number, number, number, number?]

const PRE_BASIN_TIERS: ReadonlyArray<CraterTier> = [
  [20, 0.085, 0.065, 0.28, 0.12, 2.9, 0.4],
  [105, 0.038, 0.044, 0.26, 0.12, 3.3, 0.72],
  [320, 0.018, 0.022, 0.23, 0.1, 3.5],
]

const POST_RIDGE_TIERS: ReadonlyArray<CraterTier> = [
  [85, 0.014, 0.024, 0.24, 0.11, 3.6],
  [520, 0.007, 0.012, 0.19, 0.09, 3.6],
  [1850, 0.0033, 0.0056, 0.15, 0.08, 3.5],
]

let iapetusFieldCache: { w: number; h: number; fields: IapetusFields } | null = null

export function clearIapetusFieldCache(): void {
  iapetusFieldCache = null
}

function evaluateIapetusCraterInterior(
  rNorm: number,
  px: number,
  py: number,
  pz: number,
  spec: IapetusCraterSpec,
): { dh: number; preserve: number; floorWeight: number } {
  const { depth, hasPeak, sharpness, isGiantBasin = false } = spec
  const wallT = Math.pow(rNorm, sharpness)
  const rimLip = Math.exp(-Math.pow((rNorm - 1.0) / 0.085, 2))
  let dh = -depth * (1.0 - wallT) + depth * 0.35 * rimLip

  if (isGiantBasin) {
    // Terraced slumped cliff walls & rough craggy floor for Engelier / Turgis / Gerin
    const nCrag = ridged3D(px * 32 + 2.4, py * 32 - 3.1, pz * 32 + 4.7, 3)
    if (rNorm > 0.76) {
      const wt = (rNorm - 0.76) / 0.24
      dh += Math.sin(wt * Math.PI * 3.0) * depth * 0.11 * Math.sin(wt * Math.PI)
    } else {
      dh += (nCrag - 0.45) * depth * 0.24
    }
  }

  if (hasPeak && rNorm < 0.3) {
    const peakR = rNorm / 0.3
    dh += Math.pow(1.0 - peakR, 1.55) * depth * (isGiantBasin ? 0.68 : 0.56)
  }

  const preserve =
    rNorm < 0.84 ? (isGiantBasin ? 0.18 : 0.28) : 0.28 + ((rNorm - 0.84) / 0.16) * 0.54
  const floorWeight = (1.0 - wallT) * Math.min(1.0, depth * 2.8)
  return { dh, preserve, floorWeight }
}

function stampIapetusCrater(ctx: IapetusStampContext, spec: IapetusCraterSpec): void {
  const { w, h, luts, bumpField, craterFloorMask, rand } = ctx
  const { centerU, centerLat, angRadius, depth, isGiantBasin = false } = spec
  const { cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = luts

  const outerReach = angRadius * (isGiantBasin ? 1.44 : 1.42)
  const c = prepareSphericalCrater({ w, h, centerU, centerLat, outerReach, rand })
  const useScallop = angRadius > 0.014
  const maxRNorm = isGiantBasin ? 1.4 : 1.38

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
      if (rNorm >= maxRNorm) {
        continue
      }

      const idx = rowBase + x
      if (rNorm < 1.0) {
        const res = evaluateIapetusCraterInterior(rNorm, px, py, pz, spec)
        if (res.floorWeight > craterFloorMask[idx]) {
          craterFloorMask[idx] = res.floorWeight
        }
        bumpField[idx] = bumpField[idx] * res.preserve + res.dh
      } else {
        const outT = (rNorm - 1.0) / (isGiantBasin ? 0.4 : 0.38)
        const rimFall = Math.pow(Math.max(0, 1.0 - outT), 2.45)
        const dh = depth * 0.35 * rimFall
        const preserve = 0.72 + Math.min(1, outT) * 0.28
        bumpField[idx] = bumpField[idx] * preserve + dh
      }
    }
  }
}

function stampCraterTiers(
  ctx: IapetusStampContext,
  tiers: ReadonlyArray<CraterTier>,
  randLat: () => number,
): void {
  const { rand } = ctx
  for (const [count, minR, spanR, minD, spanD, sharpness, peakThreshold] of tiers) {
    for (let i = 0; i < count; i++) {
      stampIapetusCrater(ctx, {
        centerU: rand(),
        centerLat: randLat(),
        angRadius: minR + rand() * spanR,
        depth: minD + rand() * spanD,
        hasPeak: peakThreshold !== undefined ? rand() > peakThreshold : false,
        sharpness,
      })
    }
  }
}

function computeIapetusFields(w: number, h: number): IapetusFields {
  const total = w * h
  const baseNoise = createNoise(w, h, 6, 0.56, 81817)
  const fineNoise = createNoise(w, h, 4, 0.62, 82997)
  const bumpField = new Float32Array(total)
  const craterFloorMask = new Float32Array(total)
  const ridgeMask = new Float32Array(total)
  const luts = createSphereLuts(w, h)

  for (let i = 0; i < total; i++) {
    bumpField[i] = (baseNoise[i] - 0.5) * 0.14 + (fineNoise[i] - 0.5) * 0.09
  }

  let seed = 16711025 // Cassini discovered Iapetus on Oct 25, 1671
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const randLat = () => Math.asin(Math.max(-0.996, Math.min(0.996, rand() * 2 - 1)))
  const stampCtx: IapetusStampContext = { w, h, luts, bumpField, craterFloorMask, rand }

  // 1. Saturated ancient background craters
  stampCraterTiers(stampCtx, PRE_BASIN_TIERS, randLat)
  // 2. Named giant impact basins (matched to CelestialBody.applyIapetusShape)
  for (const [
    centerU,
    centerLat,
    angRadius,
    depth,
    sharpness,
    isGiantBasin,
  ] of IAPETUS_NAMED_BASINS) {
    stampIapetusCrater(stampCtx, {
      centerU,
      centerLat,
      angRadius,
      depth,
      hasPeak: true,
      sharpness,
      isGiantBasin,
    })
  }
  // 3. Discontinuous equatorial mountain ridge across Cassini Regio
  applyIapetusEquatorialRidge(w, h, luts, bumpField, ridgeMask)
  // 4. Younger crisp craters stamped over basins and equatorial ridge
  stampCraterTiers(stampCtx, POST_RIDGE_TIERS, randLat)

  return { bumpField, craterFloorMask, ridgeMask, fineNoise, baseNoise }
}

export function getIapetusFields(w: number, h: number): IapetusFields {
  if (!iapetusFieldCache || iapetusFieldCache.w !== w || iapetusFieldCache.h !== h) {
    iapetusFieldCache = { w, h, fields: computeIapetusFields(w, h) }
  }
  return iapetusFieldCache.fields
}
