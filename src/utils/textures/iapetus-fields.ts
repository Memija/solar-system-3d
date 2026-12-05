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
    const peakH = Math.pow(1.0 - peakR, 1.55) * depth * (isGiantBasin ? 0.68 : 0.56)
    dh += peakH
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
        // Track concave crater floor interior for thermal dark-dust trapping along the boundary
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

function applyIapetusEquatorialRidge(
  w: number,
  h: number,
  luts: SphereLuts,
  bumpField: Float32Array,
  ridgeMask: Float32Array,
): void {
  const { latLut, cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = luts
  // Rugged Discontinuous Equatorial Mountain Ridge (Toledo Montes / Voyager Mountains)
  // Concentrated across dark leading hemisphere Cassini Regio (px > -0.20), breaking into craggy massifs
  const ridgeBandMinY = Math.max(0, Math.floor((0.5 - 0.11 / Math.PI) * h))
  const ridgeBandMaxY = Math.min(h - 1, Math.ceil((0.5 + 0.11 / Math.PI) * h))
  for (let y = ridgeBandMinY; y <= ridgeBandMaxY; y++) {
    const absLat = Math.abs(latLut[y])
    const cLat = cosLatLut[y]
    const sLat = sinLatLut[y]
    const rowBase = y * w
    for (let x = 0; x < w; x++) {
      const px = -cosPhiLut[x] * cLat
      if (px <= -0.2) {
        continue
      }
      const pz = sinPhiLut[x] * cLat
      const lon = Math.atan2(pz, px)

      const spanT = Math.max(0, Math.min(1, (px + 0.2) / 0.46))
      const cassiniSpan = spanT * spanT * (3 - 2 * spanT)
      const peakMod =
        0.62 +
        0.22 * Math.sin(lon * 5 + 0.4) +
        0.14 * Math.cos(lon * 11 - 1.1) +
        0.08 * Math.sin(lon * 17 + 2.3)
      const ridgeWidth = 0.068 + 0.018 * Math.max(0, peakMod)
      if (absLat >= ridgeWidth) {
        continue
      }

      const idx = rowBase + x
      const ridgeFactor = 1.0 - absLat / ridgeWidth
      const crag = ridged3D(px * 26 + 3.1, sLat * 34 - 1.2, pz * 26 + 5.7, 3)
      const subRidge = ridged3D(px * 64 - 4.3, sLat * 70 + 2.1, pz * 64 - 2.9, 2)
      const hRidge =
        Math.pow(ridgeFactor, 1.75) *
        cassiniSpan *
        Math.max(0.25, peakMod) *
        (0.28 + 0.34 * crag + 0.14 * subRidge)
      bumpField[idx] += hRidge
      ridgeMask[idx] = Math.min(1, ridgeFactor * cassiniSpan * (0.55 + 0.65 * crag))
    }
  }
}

const IAPETUS_NAMED_BASINS: ReadonlyArray<IapetusCraterSpec> = [
  // Engelier Basin (~504 km in southern bright Saragossa Terra — dominant feature of bright hemisphere!)
  {
    centerU: 0.8,
    centerLat: -0.58,
    angRadius: 0.3,
    depth: 0.48,
    hasPeak: true,
    sharpness: 3.5,
    isGiantBasin: true,
  },
  // Gerin Basin (~445 km overlapping south-southwest of Engelier)
  {
    centerU: 0.71,
    centerLat: -0.82,
    angRadius: 0.22,
    depth: 0.38,
    hasPeak: true,
    sharpness: 3.3,
    isGiantBasin: true,
  },
  // Turgis Basin (~580 km inside northern Cassini Regio)
  {
    centerU: 0.52,
    centerLat: 0.34,
    angRadius: 0.32,
    depth: 0.46,
    hasPeak: true,
    sharpness: 3.4,
    isGiantBasin: true,
  },
  // Falsaron Basin (~424 km near northern transition)
  {
    centerU: 0.37,
    centerLat: 0.56,
    angRadius: 0.21,
    depth: 0.38,
    hasPeak: true,
    sharpness: 3.3,
    isGiantBasin: true,
  },
  // Roland Basin (~144 km in northern bright Roncevaux Terra)
  { centerU: 0.89, centerLat: 0.88, angRadius: 0.13, depth: 0.34, hasPeak: true, sharpness: 3.5 },
  // Abisme & Malun Basins near the equatorial transition
  { centerU: 0.24, centerLat: 0.09, angRadius: 0.14, depth: 0.33, hasPeak: true, sharpness: 3.4 },
  { centerU: 0.64, centerLat: -0.22, angRadius: 0.16, depth: 0.34, hasPeak: true, sharpness: 3.4 },
]

function computeIapetusFields(w: number, h: number): IapetusFields {
  // Synthesizes Iapetus's true spherical topography & Cassini-style geology:
  // - Saturated multi-scale impact cratering + giant ancient scalloped basins (Engelier, Turgis, Gerin, Falsaron, Roland)
  // - Rugged discontinuous equatorial mountain ridge (Toledo Montes / Voyager Mountains) across Cassini Regio
  // - Crater-floor & slope fields used to drive physically realistic thermal-segregation frost/tholin contrast
  const total = w * h
  const baseNoise = createNoise(w, h, 6, 0.56, 81817)
  const fineNoise = createNoise(w, h, 4, 0.62, 82997)
  const bumpField = new Float32Array(total)
  const craterFloorMask = new Float32Array(total)
  const ridgeMask = new Float32Array(total)
  const luts = createSphereLuts(w, h)

  // Base multi-scale icy/dusty regolith roughness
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

  // 1. Ancient saturated background craters across Iapetus
  for (let i = 0; i < 20; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.085 + rand() * 0.065,
      depth: 0.28 + rand() * 0.12,
      hasPeak: rand() > 0.4,
      sharpness: 2.9,
    })
  }
  for (let i = 0; i < 105; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.038 + rand() * 0.044,
      depth: 0.26 + rand() * 0.12,
      hasPeak: rand() > 0.72,
      sharpness: 3.3,
    })
  }
  for (let i = 0; i < 320; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.018 + rand() * 0.022,
      depth: 0.23 + rand() * 0.1,
      hasPeak: false,
      sharpness: 3.5,
    })
  }

  // 2. Iconic Named Giant Impact Basins of Iapetus (matched to CelestialBody.applyIapetusShape)
  for (const basin of IAPETUS_NAMED_BASINS) {
    stampIapetusCrater(stampCtx, basin)
  }

  // 3. Rugged Discontinuous Equatorial Mountain Ridge
  applyIapetusEquatorialRidge(w, h, luts, bumpField, ridgeMask)

  // 4. Younger crisp craters stamped over ALL terrain (including Engelier/Turgis floors & equatorial ridge!)
  for (let i = 0; i < 85; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.014 + rand() * 0.024,
      depth: 0.24 + rand() * 0.11,
      hasPeak: false,
      sharpness: 3.6,
    })
  }
  for (let i = 0; i < 520; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.007 + rand() * 0.012,
      depth: 0.19 + rand() * 0.09,
      hasPeak: false,
      sharpness: 3.6,
    })
  }
  for (let i = 0; i < 1850; i++) {
    stampIapetusCrater(stampCtx, {
      centerU: rand(),
      centerLat: randLat(),
      angRadius: 0.0033 + rand() * 0.0056,
      depth: 0.15 + rand() * 0.08,
      hasPeak: false,
      sharpness: 3.5,
    })
  }

  return { bumpField, craterFloorMask, ridgeMask, fineNoise, baseNoise }
}

export function getIapetusFields(w: number, h: number): IapetusFields {
  if (!iapetusFieldCache || iapetusFieldCache.w !== w || iapetusFieldCache.h !== h) {
    iapetusFieldCache = { w, h, fields: computeIapetusFields(w, h) }
  }
  return iapetusFieldCache.fields
}
