import * as THREE from 'three'

import type { PbrBucket, SpacecraftModelContext } from '../SpacecraftMaterials'

export type { PbrBucket, SpacecraftModelContext }

export interface CrinkledFoilOptions {
  topR: number
  bottomR: number
  height: number
  radialSegs: number
  heightSegs: number
  paletteHex: number[]
  crinkleAmp?: number
  minRadius?: number
  freqX?: number
  freqY?: number
  freqZ?: number
  jitterBase?: number
  jitterRange?: number
}

let sharedBeaconGeo: THREE.SphereGeometry | null = null

export function createSpacecraftMaterial(
  ctx: SpacecraftModelContext,
  hex: number,
  bucket: PbrBucket,
  roughness = 0.34,
  metalness = 0.55,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness })
  mat.userData.pbrBucket = bucket
  ctx.materials.push(mat)
  return mat
}

export function addSpacecraftStrut(
  target: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  radialSegs = 6,
): void {
  const dir = new THREE.Vector3().subVectors(p2, p1)
  const len = dir.length()
  if (len < 1e-5) {
    return
  }
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs)
  const strut = new THREE.Mesh(geo, mat)
  strut.position.copy(p1).addScaledVector(dir, 0.5)
  strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  target.add(strut)
}

export function createCrinkledFoilCylinder(options: CrinkledFoilOptions): THREE.BufferGeometry {
  const {
    topR,
    bottomR,
    height,
    radialSegs,
    heightSegs,
    paletteHex,
    crinkleAmp = 0.022,
    minRadius = Math.min(topR, bottomR) * 0.5,
    freqX = 78,
    freqY = 92,
    freqZ = 68,
    jitterBase = 0.95,
    jitterRange = 0.1,
  } = options

  const geo = new THREE.CylinderGeometry(
    topR,
    bottomR,
    height,
    radialSegs,
    heightSegs,
  ).toNonIndexed()
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const cols = new Float32Array(pos.count * 3)
  const palette = paletteHex.map((h) => new THREE.Color(h))

  for (let t = 0; t < pos.count; t += 3) {
    const hash = Math.abs(Math.sin(t * 12.9898 + 4.1414) * 43758.5453)
    const c = palette[Math.floor(hash * palette.length) % palette.length]
    const jitter = jitterBase + (hash - Math.floor(hash)) * jitterRange
    for (let k = 0; k < 3; k++) {
      const idx = t + k
      const vx = pos.getX(idx)
      const vy = pos.getY(idx)
      const vz = pos.getZ(idx)
      if (Math.hypot(vx, vz) > minRadius) {
        const crinkle = 1.0 + Math.sin(vx * freqX + vy * freqY + vz * freqZ) * crinkleAmp
        pos.setXYZ(idx, vx * crinkle, vy, vz * crinkle)
      }
      cols[idx * 3] = Math.min(1, c.r * jitter)
      cols[idx * 3 + 1] = Math.min(1, c.g * jitter)
      cols[idx * 3 + 2] = Math.min(1, c.b * jitter)
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  geo.computeVertexNormals()
  return geo
}

export function getSharedBeaconGeometry(): THREE.SphereGeometry {
  if (!sharedBeaconGeo) {
    sharedBeaconGeo = new THREE.SphereGeometry(0.04, 8, 8)
    sharedBeaconGeo.userData.shared = true
  }
  return sharedBeaconGeo
}
