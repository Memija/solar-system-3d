import * as THREE from 'three'

interface IapetusBasin {
  rad: number
  depth: number
  rim: number
  peak: number
  dx: number
  dy: number
  dz: number
}

// Major basins synchronized with TextureGenerator.computeIapetusFields
const IAPETUS_BASINS: readonly IapetusBasin[] = [
  // Engelier Basin (~504 km in southern bright Saragossa Terra)
  { u: 0.8, lat: -0.58, rad: 0.3, depth: 0.026, rim: 0.011, peak: 0.014 },
  // Turgis Basin (~580 km in northern Cassini Regio)
  { u: 0.52, lat: 0.34, rad: 0.32, depth: 0.024, rim: 0.01, peak: 0.012 },
].map((b) => {
  const phi = b.u * Math.PI * 2
  const cLat = Math.cos(b.lat)
  return {
    rad: b.rad,
    depth: b.depth,
    rim: b.rim,
    peak: b.peak,
    dx: -Math.cos(phi) * cLat,
    dy: Math.sin(b.lat),
    dz: Math.sin(phi) * cLat,
  }
})

const HERSCHEL_PHI = 0.42 * Math.PI * 2
const HERSCHEL_DIR_X = -Math.cos(HERSCHEL_PHI)
const HERSCHEL_DIR_Z = Math.sin(HERSCHEL_PHI)
const HERSCHEL_TX = Math.sin(HERSCHEL_PHI)
const HERSCHEL_TZ = Math.cos(HERSCHEL_PHI)
const HERSCHEL_RADIUS = 0.345 // radians (~19.8 deg angular radius -> ~40 deg diameter)

function computeIapetusRidgeDisplacement(ux: number, lat: number, lon: number): number {
  // Discontinuous rugged equatorial mountain chain concentrated across Cassini Regio (ux > -0.15)
  // rather than an artificial uniform 360-degree flange
  const absLat = Math.abs(lat)
  if (absLat >= 0.088 || ux <= -0.2) {
    return 0
  }
  const spanT = Math.max(0, Math.min(1, (ux + 0.2) / 0.46))
  const cassiniSpan = spanT * spanT * (3 - 2 * spanT)
  const peakMod =
    0.62 +
    0.22 * Math.sin(lon * 5 + 0.4) +
    0.14 * Math.cos(lon * 11 - 1.1) +
    0.08 * Math.sin(lon * 17 + 2.3)
  const ridgeWidth = 0.068 + 0.018 * Math.max(0, peakMod)
  if (absLat >= ridgeWidth) {
    return 0
  }
  const ridgeFactor = 1.0 - absLat / ridgeWidth
  // Steep jagged crest reaching ~0.036-0.044*R at the tallest Voyager/Toledo summits
  return Math.pow(ridgeFactor, 1.9) * 0.043 * cassiniSpan * Math.max(0.25, peakMod)
}

function computeIapetusBasinDisplacement(ux: number, uy: number, uz: number): number {
  // Subtle 3D concave relief for giant multi-hundred-km basins (Engelier & Turgis)
  let basinDisp = 0
  for (let b = 0; b < IAPETUS_BASINS.length; b++) {
    const basin = IAPETUS_BASINS[b]
    const dot = Math.max(-1, Math.min(1, ux * basin.dx + uy * basin.dy + uz * basin.dz))
    const rNorm = Math.acos(dot) / basin.rad
    if (rNorm >= 1.32) {
      continue
    }
    if (rNorm < 1.0) {
      const wallT = Math.pow(rNorm, 3.2)
      basinDisp +=
        -basin.depth * (1.0 - wallT) + basin.rim * Math.exp(-Math.pow((rNorm - 1.0) / 0.12, 2))
      if (rNorm < 0.26) {
        basinDisp += Math.pow(1.0 - rNorm / 0.26, 1.6) * basin.peak
      }
    } else {
      const outT = (rNorm - 1.0) / 0.32
      basinDisp += basin.rim * Math.pow(1.0 - outT, 2.2)
    }
  }
  return basinDisp
}

/**
 * Sculpt Iapetus's oblate figure (~746 x 712 km), rugged discontinuous equatorial mountain chain
 * (Toledo Montes / Voyager Mountains) across Cassini Regio, and giant ancient impact basins.
 */
export function applyIapetusShape(geometry: THREE.BufferGeometry): void {
  const pos = geometry.attributes.position
  const v = new THREE.Vector3()

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const r = v.length()
    if (r <= 0) {
      continue
    }
    const ux = v.x / r
    const uy = v.y / r
    const uz = v.z / r
    const lat = Math.asin(Math.max(-1, Math.min(1, uy)))
    const lon = Math.atan2(uz, ux)

    // Authentic oblate polar flattening (polar radius ~0.96 of equatorial)
    const sinLat = Math.sin(lat)
    const oblateness = 1.0 - 0.04 * sinLat * sinLat
    const ridge = computeIapetusRidgeDisplacement(ux, lat, lon)
    const basinDisp = computeIapetusBasinDisplacement(ux, uy, uz)

    v.setLength(r * oblateness * (1.0 + ridge + basinDisp))
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
}

function computeMimasHerschelDisplacement(ux: number, uy: number, uz: number, ang: number): number {
  const localX = (ux - HERSCHEL_DIR_X) * HERSCHEL_TX + (uz - HERSCHEL_DIR_Z) * HERSCHEL_TZ
  const localY = uy
  const az = Math.atan2(localY, localX)
  // Organic polygonal/scalloped rim outline matching Cassini ISS imagery
  const rimWarp =
    1.0 +
    0.036 * Math.sin(az * 2 + 0.9) +
    0.028 * Math.cos(az * 3 - 0.5) +
    0.022 * Math.sin(az * 5 + 1.4) +
    0.014 * Math.cos(az * 7 - 0.8)
  const rNorm = ang / (HERSCHEL_RADIUS * rimWarp)

  if (rNorm >= 1.34) {
    return 0
  }
  if (rNorm >= 1.0) {
    // Crisp raised rim crest tapering cleanly into the surrounding cratered plains
    const outT = (rNorm - 1.0) / 0.34
    return 0.026 * Math.pow(1.0 - outT, 2.15)
  }

  let disp: number
  if (rNorm > 0.72) {
    // Crisp steep inner cliff wall with subtle slumped terrace step
    const wt = (rNorm - 0.72) / 0.28
    const terrace = Math.sin(wt * Math.PI * 2.0) * 0.004
    disp = -0.068 + Math.pow(wt, 1.55) * 0.094 + terrace
  } else {
    // Broad gently dished floor (~10 km below rim crest)
    const ft = rNorm / 0.72
    disp = -0.074 + ft * ft * 0.006
  }

  // Prominent asymmetric craggy multi-lobe central mountain massif (~6 km tall)
  if (rNorm < 0.34) {
    const lx = localX / HERSCHEL_RADIUS
    const ly = localY / HERSCHEL_RADIUS
    const d1 = Math.hypot((lx - 0.018) * 1.12, (ly - 0.012) * 0.92)
    const d2 = Math.hypot((lx + 0.072) * 1.02, (ly + 0.036) * 1.22)
    const d3 = Math.hypot((lx - 0.062) * 1.28, (ly + 0.054) * 1.08)
    const p1 = d1 < 0.25 ? Math.pow(1.0 - d1 / 0.25, 1.45) * 0.058 : 0
    const p2 = d2 < 0.19 ? Math.pow(1.0 - d2 / 0.19, 1.55) * 0.035 : 0
    const p3 = d3 < 0.17 ? Math.pow(1.0 - d3 / 0.17, 1.6) * 0.028 : 0
    disp += Math.max(p1, Math.max(p2, p3) + p1 * 0.35)
  }

  return disp
}

/**
 * Sculpt Mimas's colossal Herschel Crater (139 km diameter, ~10 km deep bowl, raised rim,
 * and ~6 km asymmetric central mountain massif) directly into the sphere mesh at u = 0.42, lat = 0.
 */
export function applyMimasShape(geometry: THREE.BufferGeometry): void {
  const pos = geometry.attributes.position
  const v = new THREE.Vector3()
  const maxInfluenceAng = HERSCHEL_RADIUS * 1.36

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const r = v.length()
    if (r <= 0) {
      continue
    }
    const ux = v.x / r
    const uy = v.y / r
    const uz = v.z / r
    const dot = Math.max(-1, Math.min(1, ux * HERSCHEL_DIR_X + uz * HERSCHEL_DIR_Z))
    const ang = Math.acos(dot)
    if (ang >= maxInfluenceAng) {
      continue
    }

    const disp = computeMimasHerschelDisplacement(ux, uy, uz, ang)
    v.setLength(r * (1.0 + disp))
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
}

export function applySpecializedSurfaceRelief(name: string, geometry: THREE.BufferGeometry): void {
  if (name === 'Iapetus') {
    applyIapetusShape(geometry)
  } else if (name === 'Mimas') {
    applyMimasShape(geometry)
  }
}
