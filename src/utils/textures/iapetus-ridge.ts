import type { SphereLuts } from './texture-noise'
import { ridged3D } from './texture-noise'

/**
 * Applies Iapetus's discontinuous equatorial mountain ridge (Toledo Montes / Voyager Mountains),
 * concentrated across the dark leading hemisphere Cassini Regio (`px > -0.20`).
 */
export function applyIapetusEquatorialRidge(
  w: number,
  h: number,
  luts: SphereLuts,
  bumpField: Float32Array,
  ridgeMask: Float32Array,
): void {
  const { latLut, cosLatLut, sinLatLut, cosPhiLut, sinPhiLut } = luts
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
