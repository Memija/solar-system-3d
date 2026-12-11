import { clearIapetusFieldCache, getIapetusFields } from './iapetus-fields'
import { getUint32View, safeCreateImageData } from './texture-canvas'
import { createSphereLuts, fbm3D, smoothstep } from './texture-noise'

export { clearIapetusFieldCache }

export function drawIapetus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)

  const { bumpField, craterFloorMask, ridgeMask, fineNoise, baseNoise } = getIapetusFields(w, h)
  const { cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = createSphereLuts(w, h)

  for (let y = 0; y < h; y++) {
    const cLat = cosLatLut[y]
    const sLat = sinLatLut[y]
    const absSy = Math.abs(sLat)
    // Smooth polar penalty ensures BOTH poles stay 100% pure bright icy water frost (zero cow-camo poles!)
    const polarPenalty = Math.pow(absSy / 0.72, 2.45)
    const rowBase = y * w
    const yUp = Math.max(0, y - 1) * w
    const yDn = Math.min(h - 1, y + 1) * w
    // Sign of hemisphere for pole-facing vs equator-facing thermal slope segregation
    const hemiSign = sLat >= 0 ? 1 : -1

    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const px = -cosPhiLut[x] * cLat
      const py = sLat
      const pz = sinPhiLut[x] * cLat

      const xL = x === 0 ? w - 1 : x - 1
      const xR = x === w - 1 ? 0 : x + 1
      const hC = bumpField[idx]
      const hUp = bumpField[yUp + x]
      const hDn = bumpField[yDn + x]
      const hAvg = (bumpField[rowBase + xL] + bumpField[rowBase + xR] + hUp + hDn) * 0.25
      const curvature = Math.max(-14, Math.min(16, (hC - hAvg) * 52))

      // Slope toward equator vs pole: in northern hemisphere (yUp is north/pole),
      // hUp > hDn means terrain slopes DOWN toward equator (warm sun-facing -> traps dark dust!)
      const slopeToEquator = (hUp - hDn) * hemiSign

      // Ovoid Cassini Regio signed field: strongly positive inside Cassini Regio,
      // strongly negative on trailing bright hemisphere AND both polar caps
      const macroWarp =
        (fbm3D(px * 2.5 + 1.3, py * 2.5 - 0.9, pz * 2.5 + 2.1, 3, 2.09) - 0.5) * 0.34
      const baseEnvelope = px + 0.14 - polarPenalty * 0.95 + macroWarp

      // Smooth-edged high-contrast dark fraction (0 = pure bright Roncevaux ice, 1 = deep dark Cassini Regio)
      // Short-circuit outside the transition envelope where thermal segregation cannot flip the clamp
      let darkFrac: number
      if (baseEnvelope < -0.72) {
        darkFrac = 0
      } else if (baseEnvelope > 0.62) {
        darkFrac = 1
      } else {
        const midPatch =
          (fbm3D(px * 9.5 - 2.4, py * 9.5 + 3.1, pz * 9.5 - 1.7, 3, 2.09) - 0.5) * 0.3
        const fineMottle = (fbm3D(px * 28 + 4.1, py * 28 - 2.7, pz * 28 + 1.9, 2, 2.09) - 0.5) * 0.2
        // Physically inspired thermal segregation (Spencer & Denk 2010):
        // Warm crater floors & equator-facing scarps trap dark dust; cold pole-facing slopes & sharp rims keep white frost
        const craterTrap = craterFloorMask[idx] * 0.36
        const thermalSlope = Math.max(-0.28, Math.min(0.28, slopeToEquator * 3.8))
        const polarGuard = smoothstep(0.76, 0.52, absSy) // Suppresses dust near cold polar caps
        const transitionZone = 1.0 - smoothstep(0.18, 0.72, Math.abs(baseEnvelope))
        const localSegregation =
          (midPatch + fineMottle + craterTrap + thermalSlope) *
          (0.3 + 0.95 * transitionZone) *
          polarGuard
        darkFrac = smoothstep(-0.08, 0.09, baseEnvelope + localSegregation)
      }

      // Subtle cold-slope icy frosting along steep pole-facing scarps of the tallest Cassini Regio ridge peaks
      const ridgeFrost = ridgeMask[idx] * Math.max(0, -slopeToEquator * 3.2 - 0.08) * 0.42
      darkFrac = Math.max(0, Math.min(1, darkFrac - ridgeFrost))

      // Authentic Cassini ISS colors:
      // Dark Cassini Regio: warm reddish-sepia / dark chocolate-charcoal (NOT flat dead black)
      const regolith = (baseNoise[idx] - 0.5) * 16 + (fineNoise[idx] - 0.5) * 12
      const apexRedness = Math.max(0, px) * 7
      const darkR = Math.max(
        28,
        Math.min(108, 56 + apexRedness + regolith * 0.55 + curvature * 0.45),
      )
      const darkG = Math.max(
        24,
        Math.min(96, 48 + apexRedness * 0.5 + regolith * 0.48 + curvature * 0.4),
      )
      const darkB = Math.max(20, Math.min(84, 39 + regolith * 0.4 + curvature * 0.35))

      // Bright Roncevaux / Saragossa Terra & Poles: dusty silver-white water ice
      const polarSnow = smoothstep(0.62, 0.92, absSy) * 10
      const iceBase = 204 + polarSnow + regolith * 0.75 + curvature * 0.65
      const brightR = Math.max(152, Math.min(244, iceBase - 1))
      const brightG = Math.max(154, Math.min(246, iceBase))
      const brightB = Math.max(156, Math.min(249, iceBase + 3))

      // Warm dusty sepia tint right along the subtle feathered transition rim
      const dustHalo = darkFrac * (1.0 - darkFrac) * 4.0
      const r = Math.max(
        22,
        Math.min(246, Math.round(brightR * (1 - darkFrac) + darkR * darkFrac - dustHalo * 6)),
      )
      const g = Math.max(
        20,
        Math.min(248, Math.round(brightG * (1 - darkFrac) + darkG * darkFrac - dustHalo * 9)),
      )
      const b = Math.max(
        18,
        Math.min(250, Math.round(brightB * (1 - darkFrac) + darkB * darkFrac - dustHalo * 13)),
      )

      if (u32) {
        u32[idx] = 0xff000000 | (b << 16) | (g << 8) | r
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

export function drawIapetusBump(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)

  const { bumpField } = getIapetusFields(w, h)
  clearIapetusFieldCache()

  // Map continuous heightfield cleanly across [8..250] for crisp unclipped 3D crater & mountain ridge normals
  for (let i = 0; i < total; i++) {
    const v = Math.max(8, Math.min(250, Math.round(138 + bumpField[i] * 175)))
    if (u32) {
      u32[i] = 0xff000000 | (v << 16) | (v << 8) | v
    } else {
      const p = i * 4
      data[p] = v
      data[p + 1] = v
      data[p + 2] = v
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}
