import type { SphereLuts } from './texture-noise'
import { fbm3D, ridged3D } from './texture-noise'

interface HerschelSampleParams {
  px: number
  py: number
  pz: number
  localX: number
  localY: number
  az: number
  rNorm: number
  hRadius: number
}

function evaluateHerschelInterior(
  p: HerschelSampleParams,
  nFloor: number,
  nCrag: number,
  nFine: number,
): { bowlH: number; peakH: number; wallIce: number } {
  const { px, py, pz, localX, localY, az, rNorm, hRadius } = p
  // Organic slumped icy landslide chutes along the steep inner wall (radial-stretched 3D noise)
  const uxAz = Math.cos(az)
  const uyAz = Math.sin(az)
  const chuteNoise = fbm3D(uxAz * 5.2 + 1.4, uyAz * 5.2 - 2.8, rNorm * 1.6 + 0.7, 3)
  const fineChute = fbm3D(uxAz * 15.0 - 3.2, uyAz * 15.0 + 1.1, rNorm * 2.8, 3)

  let bowlH: number
  let wallIce = 0
  if (rNorm > 0.72) {
    const wt = (rNorm - 0.72) / 0.28 // 0 at floor edge, 1 at sharp rim crest
    // Irregular discontinuous slumped cliff terraces & craggy fractured wall chutes
    const terraceShift = (chuteNoise - 0.5) * 0.44
    const terracePhase = (wt + terraceShift) * Math.PI * 3.0
    const terraceStep = Math.sin(terracePhase) * 0.075 * Math.sin(wt * Math.PI)
    const chuteGroove = ((fineChute - 0.5) * 0.12 + (nCrag - 0.5) * 0.085) * Math.sin(wt * Math.PI)
    // Knife-sharp rim crest peak right at rNorm = 1.0
    const rimCrest = Math.exp(-Math.pow((1.0 - wt) / 0.11, 2)) * 0.17
    bowlH = -0.52 + Math.pow(wt, 1.55) * 0.84 + terraceStep + chuteGroove + rimCrest
    // Bright fresh water-ice streaks on steeper wall scarps
    const wallMask = Math.sin(wt * Math.PI)
    wallIce =
      wallMask * (4.0 + 16.0 * Math.max(0, chuteNoise - 0.42) + 9.0 * Math.max(0, fineChute - 0.48))
  } else {
    // Broad craggy hummocky icy floor (packed with impact melt ridges & micro-roughness)
    const ft = rNorm / 0.72
    bowlH = -0.56 + ft * ft * 0.04 + (nFloor - 0.45) * 0.19 + (nCrag - 0.48) * 0.09 + nFine * 0.07
  }

  // Prominent asymmetric craggy multi-lobe central mountain massif matching applyMimasShape
  let peakH = 0
  if (rNorm < 0.34) {
    const lx = localX / hRadius
    const ly = localY / hRadius
    const d1 = Math.hypot((lx - 0.018) * 1.12, (ly - 0.012) * 0.92)
    const d2 = Math.hypot((lx + 0.072) * 1.02, (ly + 0.036) * 1.22)
    const d3 = Math.hypot((lx - 0.062) * 1.28, (ly + 0.054) * 1.08)
    const p1 = d1 < 0.25 ? Math.pow(1.0 - d1 / 0.25, 1.35) * 0.74 : 0
    const p2 = d2 < 0.19 ? Math.pow(1.0 - d2 / 0.19, 1.45) * 0.46 : 0
    const p3 = d3 < 0.17 ? Math.pow(1.0 - d3 / 0.17, 1.5) * 0.38 : 0
    const peakRidge = ridged3D(px * 34 - 4.1, py * 34 + 2.2, pz * 34 + 6.7, 3)
    const rawPeak = Math.max(p1, Math.max(p2, p3) + p1 * 0.35)
    peakH = rawPeak * (0.64 + 0.62 * peakRidge)
  }

  return { bowlH, peakH, wallIce }
}

/**
 * Stamps colossal Herschel Crater onto Mimas's spherical height & albedo fields
 * (exact match to CelestialBody.applyMimasShape: u = 0.42, lat = 0, angRadius = 0.345 rad).
 */
export function stampHerschelCrater(
  w: number,
  h: number,
  luts: SphereLuts,
  bumpField: Float32Array,
  albedoMod: Float32Array,
): void {
  const { cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = luts
  const hU = 0.42
  const hPhi = hU * Math.PI * 2
  const hCx = -Math.cos(hPhi)
  const hCy = 0
  const hCz = Math.sin(hPhi)
  const hTx = Math.sin(hPhi)
  const hTz = Math.cos(hPhi)
  const hRadius = 0.345
  const hOuter = hRadius * 1.54

  const hMinY = Math.max(0, Math.floor((0.5 - hOuter / Math.PI) * h))
  const hMaxY = Math.min(h - 1, Math.ceil((0.5 + hOuter / Math.PI) * h))
  const hSpanX = Math.ceil((hOuter / (Math.PI * 2)) * w * 1.25)
  const hCenterPx = Math.round(hU * w)
  const cosHOuter = Math.cos(hOuter)

  for (let y = hMinY; y <= hMaxY; y++) {
    const cLat = cosLatLut[y]
    const sLat = sinLatLut[y]
    const rowBase = y * w
    for (let dx = -hSpanX; dx <= hSpanX; dx++) {
      const x = (((hCenterPx + dx) % w) + w) % w
      const px = -cosPhiLut[x] * cLat
      const py = sLat
      const pz = sinPhiLut[x] * cLat

      const dot = hCx * px + hCy * py + hCz * pz
      if (dot < cosHOuter) {
        continue
      }

      const idx = rowBase + x
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)))
      const localX = (px - hCx) * hTx + (pz - hCz) * hTz
      const localY = py
      const az = Math.atan2(localY, localX)

      // Seamless 3D organic noise — zero periodic petals or symmetrical star peaks
      const nRim = fbm3D(px * 9.5 + 3.1, py * 9.5 - 1.7, pz * 9.5 + 2.3, 3) - 0.5
      const rimWarp =
        1.0 +
        0.036 * Math.sin(az * 2 + 0.9) +
        0.028 * Math.cos(az * 3 - 0.5) +
        0.022 * Math.sin(az * 5 + 1.4) +
        0.014 * Math.cos(az * 7 - 0.8) +
        nRim * 0.055
      const rNorm = ang / (hRadius * rimWarp)
      if (rNorm >= 1.5) {
        continue
      }

      const nFloor = ridged3D(px * 26 + 5.4, py * 26 + 1.9, pz * 26 - 4.2, 3)
      const nCrag = ridged3D(px * 58 - 3.7, py * 58 + 4.1, pz * 58 - 1.8, 3)
      const nFine = fbm3D(px * 44 - 2.1, py * 44 + 7.3, pz * 44 + 3.6, 2) - 0.5

      if (rNorm < 1.0) {
        const { bowlH, peakH, wallIce } = evaluateHerschelInterior(
          { px, py, pz, localX, localY, az, rNorm, hRadius },
          nFloor,
          nCrag,
          nFine,
        )
        bumpField[idx] = bumpField[idx] * 0.12 + bowlH + peakH

        // Authentic bright Cassini icy albedo: Herschel's floor stays silver-grey (NOT dark!)
        // while exposed upper icy scarps and rocky central summit catch subtle bright albedo lift
        const subtleFloorAO = -4.5 * (1.0 - Math.pow(rNorm, 2.4))
        const peakBright = peakH * 20.0
        albedoMod[idx] =
          albedoMod[idx] * 0.42 + subtleFloorAO + wallIce + peakBright + (nFloor - 0.5) * 9.0
      } else if (rNorm < 1.38) {
        // Crisp raised outer rim & hummocky ejecta apron fading organically into cratered plains
        const outT = (rNorm - 1.0) / 0.38
        const rimDecay = Math.pow(1.0 - outT, 2.2)
        const ejectaNoise = fbm3D(Math.cos(az) * 4.5 + 6.2, Math.sin(az) * 4.5 - 1.5, outT * 2.2, 3)
        const hummock = ((nFloor - 0.45) * 0.16 + (nCrag - 0.48) * 0.08) * rimDecay
        const blendOld = 0.24 + 0.76 * outT
        bumpField[idx] = bumpField[idx] * blendOld + (0.38 * rimDecay + hummock)
        albedoMod[idx] += rimDecay * (5.0 + 13.0 * ejectaNoise)
      }
    }
  }
}
