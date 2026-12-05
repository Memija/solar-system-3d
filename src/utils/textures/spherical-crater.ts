export interface PreparedSphericalCrater {
  cx: number
  cy: number
  cz: number
  tx: number
  tz: number
  bx: number
  by: number
  bz: number
  p2: number
  p3: number
  p5: number
  a2: number
  a3: number
  a5: number
  minY: number
  maxY: number
  spanX: number
  centerPx: number
  cosOuter: number
}

export interface SphericalCraterBoundsInput {
  w: number
  h: number
  centerU: number
  centerLat: number
  outerReach: number
  rand: () => number
}

export function prepareSphericalCrater(input: SphericalCraterBoundsInput): PreparedSphericalCrater {
  const { w, h, centerU, centerLat, outerReach, rand } = input
  const cPhi = centerU * Math.PI * 2
  const cCosLat = Math.cos(centerLat)
  const cx = -Math.cos(cPhi) * cCosLat
  const cy = Math.sin(centerLat)
  const cz = Math.sin(cPhi) * cCosLat

  const tx = Math.sin(cPhi)
  const tz = Math.cos(cPhi)
  const bx = Math.cos(cPhi) * cy
  const by = cCosLat
  const bz = -Math.sin(cPhi) * cy

  const p2 = rand() * 6.283
  const p3 = rand() * 6.283
  const p5 = rand() * 6.283
  const a2 = (rand() - 0.5) * 0.055
  const a3 = (rand() - 0.5) * 0.048
  const a5 = (rand() - 0.5) * 0.032

  const minLat = Math.max(-Math.PI * 0.5, centerLat - outerReach)
  const maxLat = Math.min(Math.PI * 0.5, centerLat + outerReach)
  const minY = Math.max(0, Math.floor((0.5 - maxLat / Math.PI) * h))
  const maxY = Math.min(h - 1, Math.ceil((0.5 - minLat / Math.PI) * h))

  const lonHalfSpan =
    cCosLat > 0.12
      ? Math.min(
          Math.PI,
          outerReach /
            Math.max(0.14, Math.cos(Math.min(Math.PI * 0.48, Math.abs(centerLat) + outerReach))),
        )
      : Math.PI
  const spanX = Math.ceil((lonHalfSpan / (Math.PI * 2)) * w)
  const centerPx = Math.round(centerU * w)
  const cosOuter = Math.cos(outerReach)

  return {
    cx,
    cy,
    cz,
    tx,
    tz,
    bx,
    by,
    bz,
    p2,
    p3,
    p5,
    a2,
    a3,
    a5,
    minY,
    maxY,
    spanX,
    centerPx,
    cosOuter,
  }
}

export function computeScallopedRadiusNorm(
  c: PreparedSphericalCrater,
  px: number,
  py: number,
  pz: number,
  ang: number,
  angRadius: number,
): number {
  const localX = (px - c.cx) * c.tx + (pz - c.cz) * c.tz
  const localY = (px - c.cx) * c.bx + (py - c.cy) * c.by + (pz - c.cz) * c.bz
  const az = Math.atan2(localY, localX)
  const scallop =
    1.0 +
    c.a2 * Math.sin(az * 2 + c.p2) +
    c.a3 * Math.cos(az * 3 + c.p3) +
    c.a5 * Math.sin(az * 5 + c.p5)
  return ang / (angRadius * scallop)
}
