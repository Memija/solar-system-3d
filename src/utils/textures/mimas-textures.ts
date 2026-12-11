import { clearMimasFieldCache, getMimasFields } from './mimas-fields'
import { getUint32View, safeCreateImageData } from './texture-canvas'

export { clearMimasFieldCache }

export function drawMimas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)

  const { bumpField, albedoMod, fineNoise } = getMimasFields(w, h)

  // Render authentic silvery-grey Cassini water-ice albedo (zero painted dark-gray crater blobs
  // or chalky uniform white outlines; crisp 3D shadows & sunlit cliffs come from geometry + Mimas_bump.webp)
  for (let y = 0; y < h; y++) {
    const rowBase = y * w
    const yUp = Math.max(0, y - 1) * w
    const yDn = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x++) {
      const idx = rowBase + x
      const xL = x === 0 ? w - 1 : x - 1
      const xR = x === w - 1 ? 0 : x + 1

      const hC = bumpField[idx]
      const hAvg =
        (bumpField[rowBase + xL] +
          bumpField[rowBase + xR] +
          bumpField[yUp + x] +
          bumpField[yDn + x]) *
        0.25
      // Subtle high-frequency edge gleam & pit micro-AO without bright chalky ring artifacts
      const curvature = Math.max(-14, Math.min(16, (hC - hAvg) * 58))
      const regolithGrit = (fineNoise[idx] - 0.5) * 14

      const baseGrey = 172 + albedoMod[idx] + curvature + regolithGrit
      const r = Math.max(108, Math.min(240, Math.round(baseGrey - 1)))
      const g = Math.max(110, Math.min(242, Math.round(baseGrey)))
      const b = Math.max(113, Math.min(246, Math.round(baseGrey + 3)))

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

export function drawMimasBump(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)

  const { bumpField } = getMimasFields(w, h)
  // Release cached intermediate heightfield once both albedo and bump have been extracted
  clearMimasFieldCache()

  // Map continuous heightfield cleanly across [12..246] for crisp unclipped 3D bump normals
  for (let i = 0; i < total; i++) {
    const v = Math.max(8, Math.min(250, Math.round(142 + bumpField[i] * 175)))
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
