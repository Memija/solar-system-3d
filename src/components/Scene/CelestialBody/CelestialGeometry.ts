import * as THREE from 'three'

import type { CelestialBodyData, MoonData, RingData } from '../../../types'
import { isMobileTextureViewport } from '../../../utils/textures/texture-device'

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

let sharedAtmoLowGeo: THREE.SphereGeometry | null = null
let sharedAtmoHighGeo: THREE.SphereGeometry | null = null
let sharedVelArrowGeo: THREE.BufferGeometry | null = null
let sharedVelPulseGeo: THREE.ConeGeometry | null = null

export function getSharedAtmoLowGeo(): THREE.SphereGeometry {
  if (!sharedAtmoLowGeo) {
    const geo = new THREE.SphereGeometry(1, 20, 20)
    geo.userData.shared = true
    sharedAtmoLowGeo = geo
  }
  return sharedAtmoLowGeo
}

export function getSharedAtmoHighGeo(): THREE.SphereGeometry {
  if (!sharedAtmoHighGeo) {
    const segs = isMobileTextureViewport() ? 32 : 48
    const geo = new THREE.SphereGeometry(1, segs, segs)
    geo.userData.shared = true
    sharedAtmoHighGeo = geo
  }
  return sharedAtmoHighGeo
}

export function getSharedVelPulseGeo(): THREE.ConeGeometry {
  if (!sharedVelPulseGeo) {
    const geo = new THREE.ConeGeometry(0.065, 0.18, 12)
    geo.rotateX(Math.PI / 2)
    geo.userData.shared = true
    sharedVelPulseGeo = geo
  }
  return sharedVelPulseGeo
}

export function getSharedVelArrowGeo(): THREE.BufferGeometry {
  if (sharedVelArrowGeo) {
    return sharedVelArrowGeo
  }

  const shaft = new THREE.CylinderGeometry(0.022, 0.022, 1.1, 8)
  shaft.rotateX(Math.PI / 2)
  shaft.translate(0, 0, 0.55)

  const head = new THREE.ConeGeometry(0.09, 0.3, 12)
  head.rotateX(Math.PI / 2)
  head.translate(0, 0, 1.25)

  const sPos = shaft.getAttribute('position') as THREE.BufferAttribute
  const hPos = head.getAttribute('position') as THREE.BufferAttribute
  const sNorm = shaft.getAttribute('normal') as THREE.BufferAttribute
  const hNorm = head.getAttribute('normal') as THREE.BufferAttribute
  const sIdx = shaft.getIndex()
  const hIdx = head.getIndex()

  const totalVerts = sPos.count + hPos.count
  const positions = new Float32Array(totalVerts * 3)
  positions.set(sPos.array as Float32Array, 0)
  positions.set(hPos.array as Float32Array, sPos.count * 3)

  const normals = new Float32Array(totalVerts * 3)
  if (sNorm && hNorm) {
    normals.set(sNorm.array as Float32Array, 0)
    normals.set(hNorm.array as Float32Array, sNorm.count * 3)
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))

  if (sIdx && hIdx) {
    const indices = new Uint16Array(sIdx.count + hIdx.count)
    for (let i = 0; i < sIdx.count; i++) {
      indices[i] = sIdx.getX(i)
    }
    const offset = sPos.count
    for (let i = 0; i < hIdx.count; i++) {
      indices[sIdx.count + i] = hIdx.getX(i) + offset
    }
    merged.setIndex(new THREE.BufferAttribute(indices, 1))
  }

  shaft.dispose()
  head.dispose()
  merged.userData.shared = true
  sharedVelArrowGeo = merged
  return merged
}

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

function applySpecializedSurfaceRelief(name: string, geometry: THREE.BufferGeometry): void {
  if (name === 'Iapetus') {
    applyIapetusShape(geometry)
  } else if (name === 'Mimas') {
    applyMimasShape(geometry)
  }
}

export function createLowBodyGeometry(
  data: CelestialBodyData | MoonData,
  isMoon: boolean,
): THREE.SphereGeometry {
  // Even heightSegments=14 preserves exact lat=0 equatorial ring vertices for Iapetus's walnut ridge
  const initSegments = data.name === 'Sun' ? 32 : isMoon ? 14 : 20
  const geometry = new THREE.SphereGeometry(data.radius, initSegments, initSegments)
  applySpecializedSurfaceRelief(data.name, geometry)
  return geometry
}

export function createHighBodyGeometry(
  data: CelestialBodyData | MoonData,
  isMoon: boolean,
): THREE.SphereGeometry {
  const isMobile = isMobileTextureViewport()
  let segments = isMobile ? 32 : 48
  if (data.name === 'Mimas' || data.name === 'Iapetus') {
    segments = isMobile ? 64 : 96
  } else if (isMoon) {
    segments = data.radius < 0.5 ? (isMobile ? 18 : 24) : isMobile ? 24 : 32
  } else if (data.radius > 3 || data.name === 'Earth') {
    segments = isMobile ? 40 : 64
  }
  const geometry = new THREE.SphereGeometry(data.radius, segments, segments)
  applySpecializedSurfaceRelief(data.name, geometry)
  return geometry
}

export function applyBodyMeshScale(mesh: THREE.Mesh, bodyName: string): void {
  if (bodyName === 'Haumea') {
    // Haumea is a fast-spinning, triaxial Jacobi ellipsoid (approx 2,100 x 1,680 x 1,074 km)
    // Normalized scale: equatorial X (longest) = 1.4, polar Y (shortest) = 0.7, equatorial Z (intermediate) = 1.05
    mesh.scale.set(1.4, 0.7, 1.05)
  }
}

function mergeRingBandGeometries(
  bandGeoms: THREE.BufferGeometry[],
  totalVerts: number,
  totalIndices: number,
): THREE.BufferGeometry {
  const mergedPos = new Float32Array(totalVerts * 3)
  const mergedNorm = new Float32Array(totalVerts * 3)
  const mergedUvs = new Float32Array(totalVerts * 2)
  const mergedIndices = new Uint32Array(totalIndices)
  let vertOffset = 0
  let idxOffset = 0

  for (let b = 0; b < bandGeoms.length; b++) {
    const g = bandGeoms[b]
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const norm = g.getAttribute('normal') as THREE.BufferAttribute
    const uv = g.getAttribute('uv') as THREE.BufferAttribute
    for (let v = 0; v < pos.count; v++) {
      const pBase = (vertOffset + v) * 3
      mergedPos[pBase] = pos.getX(v)
      mergedPos[pBase + 1] = pos.getY(v)
      mergedPos[pBase + 2] = pos.getZ(v)
      mergedNorm[pBase] = norm.getX(v)
      mergedNorm[pBase + 1] = norm.getY(v)
      mergedNorm[pBase + 2] = norm.getZ(v)
      const uBase = (vertOffset + v) * 2
      mergedUvs[uBase] = uv.getX(v)
      mergedUvs[uBase + 1] = uv.getY(v)
    }
    const idx = g.getIndex()
    if (idx) {
      for (let k = 0; k < idx.count; k++) {
        mergedIndices[idxOffset + k] = idx.getX(k) + vertOffset
      }
      idxOffset += idx.count
    } else {
      for (let k = 0; k < pos.count; k++) {
        mergedIndices[idxOffset + k] = vertOffset + k
      }
      idxOffset += pos.count
    }
    vertOffset += pos.count
    g.dispose()
  }

  const finalGeo = new THREE.BufferGeometry()
  finalGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3))
  finalGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3))
  finalGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUvs, 2))
  finalGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1))
  return finalGeo
}

export function createRingGeometry(rings: RingData[]): THREE.BufferGeometry {
  // Compute global radial span across all sub-rings of this body so multi-part ring systems
  // (e.g. Saturn's inner C/B rings + outer A ring across the Cassini gap) sample their true
  // radial fraction of the ring texture rather than duplicating the entire C->A texture per sub-ring.
  const minInner = Math.min(...rings.map((r) => r.innerRadius))
  const maxOuter = Math.max(...rings.map((r) => r.outerRadius))
  const totalSpan = Math.max(0.0001, maxOuter - minInner)
  const segments = 96

  const bandGeoms: THREE.BufferGeometry[] = []
  let totalVerts = 0
  let totalIndices = 0

  rings.forEach((ringData) => {
    const geometry = new THREE.RingGeometry(ringData.innerRadius, ringData.outerRadius, segments)
    const pos = geometry.attributes.position
    const uvs = geometry.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const r = Math.sqrt(x * x + y * y)
      const u = Math.max(0, Math.min(1, (r - minInner) / totalSpan))
      uvs.setXY(i, u, 0.5)
    }
    uvs.needsUpdate = true

    bandGeoms.push(geometry)
    totalVerts += pos.count
    const idx = geometry.getIndex()
    totalIndices += idx ? idx.count : pos.count
  })

  if (bandGeoms.length === 1) {
    return bandGeoms[0]
  }
  return mergeRingBandGeometries(bandGeoms, totalVerts, totalIndices)
}
