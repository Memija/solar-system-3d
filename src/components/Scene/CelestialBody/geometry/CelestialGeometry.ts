import * as THREE from 'three'

import type { CelestialBodyData, MoonData, RingData } from '../../../../types'
import { isMobileTextureViewport } from '../../../../utils/textures/texture-device'
import { applySpecializedSurfaceRelief } from './CelestialSurfaceRelief'

export { applyIapetusShape, applyMimasShape } from './CelestialSurfaceRelief'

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
  const sIdx = shaft.getIndex()!
  const hIdx = head.getIndex()!

  const totalVerts = sPos.count + hPos.count
  const positions = new Float32Array(totalVerts * 3)
  positions.set(sPos.array as Float32Array, 0)
  positions.set(hPos.array as Float32Array, sPos.count * 3)

  const normals = new Float32Array(totalVerts * 3)
  normals.set(sNorm.array as Float32Array, 0)
  normals.set(hNorm.array as Float32Array, sNorm.count * 3)

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))

  const indices = new Uint16Array(sIdx.count + hIdx.count)
  for (let i = 0; i < sIdx.count; i++) {
    indices[i] = sIdx.getX(i)
  }
  const offset = sPos.count
  for (let i = 0; i < hIdx.count; i++) {
    indices[sIdx.count + i] = hIdx.getX(i) + offset
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1))

  shaft.dispose()
  head.dispose()
  merged.userData.shared = true
  sharedVelArrowGeo = merged
  return merged
}

export function disposeSharedCelestialGeometries(): void {
  sharedAtmoLowGeo?.dispose()
  sharedAtmoHighGeo?.dispose()
  sharedVelArrowGeo?.dispose()
  sharedVelPulseGeo?.dispose()
  sharedAtmoLowGeo = null
  sharedAtmoHighGeo = null
  sharedVelArrowGeo = null
  sharedVelPulseGeo = null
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
    const idx = g.getIndex()!
    for (let k = 0; k < idx.count; k++) {
      mergedIndices[idxOffset + k] = idx.getX(k) + vertOffset
    }
    idxOffset += idx.count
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
  if (rings.length === 0) {
    return new THREE.BufferGeometry()
  }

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
    totalIndices += geometry.getIndex()!.count
  })

  if (bandGeoms.length === 1) {
    return bandGeoms[0]
  }
  return mergeRingBandGeometries(bandGeoms, totalVerts, totalIndices)
}
