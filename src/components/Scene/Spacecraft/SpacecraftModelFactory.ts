import * as THREE from 'three'

import type { SpacecraftData } from '../../../types'
import { buildApolloModel } from './SpacecraftApolloModel'
import { buildCassiniModel } from './SpacecraftCassiniModel'
import { buildIssModel } from './SpacecraftIssModel'
import {
  getSharedBeaconGeometry,
  type PbrBucket,
  type SpacecraftModelContext,
} from './SpacecraftMaterials'
import { buildSputnikModel } from './SpacecraftSputnikModel'
import { buildHubbleModel, buildJwstModel } from './SpacecraftTelescopeModels'
import { buildVoyagerModel } from './SpacecraftVoyagerModel'

interface BakedBucketGeometry {
  g: THREE.BufferGeometry
  r: number
  gr: number
  b: number
}

interface BucketMaterialSpec {
  roughness: number
  metalness: number
  emissive: number
  emissiveIntensity: number
}

export interface BuiltSpacecraftModel {
  beaconMesh: THREE.Mesh
  beaconMaterial: THREE.MeshBasicMaterial
  subMeshes: THREE.Mesh[]
}

const BUCKET_ORDER: readonly PbrBucket[] = ['chrome', 'metal', 'foil', 'matte', 'dark']

const BUCKET_MATERIAL_CONFIG: Record<PbrBucket, BucketMaterialSpec> = {
  chrome: { roughness: 0.16, metalness: 0.69, emissive: 0x1a2434, emissiveIntensity: 0.21 },
  metal: { roughness: 0.38, metalness: 0.56, emissive: 0x1a2434, emissiveIntensity: 0.22 },
  foil: { roughness: 0.36, metalness: 0.62, emissive: 0x1f1910, emissiveIntensity: 0.21 },
  matte: { roughness: 0.84, metalness: 0.04, emissive: 0x141c28, emissiveIntensity: 0.16 },
  dark: { roughness: 0.58, metalness: 0.26, emissive: 0x0b0f18, emissiveIntensity: 0.16 },
}

export function getDefaultModelScale(name: string): number {
  if (name.includes('ISS') || name.includes('Hubble')) {
    return 0.5
  }
  if (name.includes('Voyager')) {
    return 2.0
  }
  if (
    name.includes('James Webb') ||
    name.includes('Cassini') ||
    name.includes('Sputnik') ||
    name.includes('Apollo')
  ) {
    return 1.5
  }
  return 1.0
}

export function getRawModelRadius(name: string): number {
  if (name.includes('ISS')) {
    return 0.4
  }
  if (name.includes('Hubble')) {
    return 0.3
  }
  if (name.includes('Sputnik')) {
    return 0.34
  }
  if (name.includes('Apollo')) {
    return 0.42
  }
  if (name.includes('James Webb')) {
    return 0.46
  }
  if (name.includes('Cassini')) {
    return 0.46
  }
  if (name.includes('Voyager')) {
    return 0.54
  }
  return 0.24
}

function configureBeaconTransform(name: string, beaconMesh: THREE.Mesh): void {
  if (name.includes('Apollo')) {
    beaconMesh.position.set(-0.08, 0.22, 0)
    beaconMesh.scale.setScalar(0.55)
  } else if (name.includes('Sputnik')) {
    beaconMesh.position.set(0.06, 0.17, 0)
    beaconMesh.scale.setScalar(0.42)
  } else if (name.includes('ISS')) {
    beaconMesh.position.set(0, 0.15, 0)
    beaconMesh.scale.setScalar(0.45)
  } else if (name.includes('Hubble')) {
    beaconMesh.position.set(0, 0.29, 0)
    beaconMesh.scale.setScalar(0.42)
  } else if (name.includes('James Webb')) {
    beaconMesh.position.set(0, 0.34, 0)
    beaconMesh.scale.setScalar(0.45)
  } else if (name.includes('Cassini')) {
    beaconMesh.position.set(0, 0.34, 0)
    beaconMesh.scale.setScalar(0.45)
  } else if (name.includes('Voyager')) {
    beaconMesh.position.set(0, 0.28, 0.06)
    beaconMesh.scale.setScalar(0.4)
  } else {
    beaconMesh.position.set(0, 0.25, 0)
  }
}

function classifyBucket(mat: THREE.MeshStandardMaterial): PbrBucket {
  const explicit = mat.userData?.pbrBucket as PbrBucket | undefined
  if (explicit) {
    return explicit
  }
  const col = mat.color
  const lum = col ? 0.299 * col.r + 0.587 * col.g + 0.114 * col.b : 1
  if (lum < 0.08) {
    return 'dark'
  }
  if (mat.metalness >= 0.62 && mat.roughness <= 0.3) {
    return 'foil'
  }
  if (mat.metalness < 0.32) {
    return 'matte'
  }
  return 'metal'
}

function accumulateSubMeshes(
  node: THREE.Object3D,
  parentRelMatrix: THREE.Matrix4,
  out: Array<{ mesh: THREE.Mesh; relMatrix: THREE.Matrix4 }>,
): void {
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]
    child.updateMatrix()
    const childRelMatrix = parentRelMatrix.clone().multiply(child.matrix)
    if (child instanceof THREE.Mesh && child.material && !Array.isArray(child.material)) {
      out.push({ mesh: child, relMatrix: childRelMatrix })
    }
    if (child.children.length > 0) {
      accumulateSubMeshes(child, childRelMatrix, out)
    }
  }
}

function mergeBucketGeometries(bakedGeoms: BakedBucketGeometry[]): THREE.BufferGeometry | null {
  let totalVerts = 0
  let totalIndices = 0
  for (let i = 0; i < bakedGeoms.length; i++) {
    const pos = bakedGeoms[i].g.getAttribute('position')
    if (!pos) {
      continue
    }
    totalVerts += pos.count
    const idx = bakedGeoms[i].g.getIndex()
    totalIndices += idx ? idx.count : pos.count
  }
  if (totalVerts === 0) {
    bakedGeoms.forEach((item) => item.g.dispose())
    return null
  }

  const mergedPos = new Float32Array(totalVerts * 3)
  const mergedNorm = new Float32Array(totalVerts * 3)
  const mergedColors = new Float32Array(totalVerts * 3)
  const mergedIndices = new Uint32Array(totalIndices)

  let vertOffset = 0
  let idxOffset = 0

  for (let i = 0; i < bakedGeoms.length; i++) {
    const { g, r, gr, b } = bakedGeoms[i]
    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!pos) {
      g.dispose()
      continue
    }
    const norm = g.getAttribute('normal') as THREE.BufferAttribute | undefined
    const vCol = g.getAttribute('color') as THREE.BufferAttribute | undefined

    for (let v = 0; v < pos.count; v++) {
      const base = (vertOffset + v) * 3
      mergedPos[base] = pos.getX(v)
      mergedPos[base + 1] = pos.getY(v)
      mergedPos[base + 2] = pos.getZ(v)
      if (norm) {
        mergedNorm[base] = norm.getX(v)
        mergedNorm[base + 1] = norm.getY(v)
        mergedNorm[base + 2] = norm.getZ(v)
      }
      if (vCol) {
        mergedColors[base] = r * vCol.getX(v)
        mergedColors[base + 1] = gr * vCol.getY(v)
        mergedColors[base + 2] = b * vCol.getZ(v)
      } else {
        mergedColors[base] = r
        mergedColors[base + 1] = gr
        mergedColors[base + 2] = b
      }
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

  const mergedGeo = new THREE.BufferGeometry()
  mergedGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3))
  mergedGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3))
  mergedGeo.setAttribute('color', new THREE.BufferAttribute(mergedColors, 3))
  mergedGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1))
  return mergedGeo
}

export function mergeStaticSubMeshes(ctx: SpacecraftModelContext): void {
  const { mesh } = ctx
  const savedRot = mesh.rotation.clone()
  const savedScale = mesh.scale.clone()
  mesh.position.set(0, 0, 0)
  mesh.rotation.set(0, 0, 0)
  mesh.scale.set(1, 1, 1)

  // Accumulate transforms strictly relative to `mesh` (NEVER `m.matrixWorld`),
  // otherwise lazy model builds bake the host planet's heliocentric world offset into vertices!
  const meshEntries: Array<{ mesh: THREE.Mesh; relMatrix: THREE.Matrix4 }> = []
  accumulateSubMeshes(mesh, new THREE.Matrix4(), meshEntries)

  if (meshEntries.length > 0) {
    const buckets = new Map<PbrBucket, BakedBucketGeometry[]>()

    for (let i = 0; i < meshEntries.length; i++) {
      const { mesh: m, relMatrix } = meshEntries[i]
      const g = m.geometry.clone()
      g.applyMatrix4(relMatrix)
      const stdMat = m.material as THREE.MeshStandardMaterial
      const matColor = stdMat?.color
      const r = matColor ? matColor.r : 1
      const gr = matColor ? matColor.g : 1
      const b = matColor ? matColor.b : 1
      const key = classifyBucket(stdMat)
      let arr = buckets.get(key)
      if (!arr) {
        arr = []
        buckets.set(key, arr)
      }
      arr.push({ g, r, gr, b })
    }

    for (let i = 0; i < meshEntries.length; i++) {
      const m = meshEntries[i].mesh
      m.geometry.dispose()
      if (m.parent) {
        m.parent.remove(m)
      }
    }

    // Dispose temporary per-part materials and replace with up to 5 batched PBR materials
    ctx.materials.forEach((mat) => mat.dispose())
    ctx.materials.length = 0

    for (const key of BUCKET_ORDER) {
      const bakedGeoms = buckets.get(key)
      if (!bakedGeoms || bakedGeoms.length === 0) {
        continue
      }

      const mergedGeo = mergeBucketGeometries(bakedGeoms)
      if (!mergedGeo) {
        continue
      }

      const cfg = BUCKET_MATERIAL_CONFIG[key]
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: cfg.roughness,
        metalness: cfg.metalness,
        emissive: new THREE.Color(cfg.emissive),
        emissiveIntensity: cfg.emissiveIntensity,
        side: THREE.DoubleSide,
      })
      bodyMat.userData.pbrBucket = key
      ctx.materials.push(bodyMat)
      mesh.add(new THREE.Mesh(mergedGeo, bodyMat))
    }
  }

  // Remove any now-empty pivot groups
  for (let i = mesh.children.length - 1; i >= 0; i--) {
    const child = mesh.children[i]
    if (!(child as Partial<THREE.Mesh>).isMesh && child.children.length === 0) {
      mesh.remove(child)
    }
  }

  mesh.rotation.copy(savedRot)
  mesh.scale.copy(savedScale)
}

export function buildSpacecraftModel(
  ctx: SpacecraftModelContext,
  data: SpacecraftData,
  isActive: boolean,
): BuiltSpacecraftModel {
  const material = new THREE.MeshStandardMaterial({
    color: data.color,
    roughness: 0.35,
    metalness: 0.5,
  })
  const goldFoil = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    roughness: 0.25,
    metalness: 0.65,
  })
  const silverFoil = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.55,
  })
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.45,
    roughness: 0.25,
  })

  ctx.materials.push(material, goldFoil, silverFoil, panelMat)

  const name = data.name
  if (name.includes('ISS')) {
    buildIssModel(ctx, silverFoil, panelMat)
  } else if (name.includes('Hubble')) {
    buildHubbleModel(ctx, silverFoil, panelMat)
  } else if (name.includes('Voyager')) {
    buildVoyagerModel(ctx, material, goldFoil)
  } else if (name.includes('James Webb')) {
    buildJwstModel(ctx, silverFoil, goldFoil)
  } else if (name.includes('Cassini')) {
    buildCassiniModel(ctx, material, goldFoil)
  } else if (name.includes('Sputnik')) {
    buildSputnikModel(ctx, silverFoil)
  } else if (name.includes('Apollo')) {
    buildApolloModel(ctx, silverFoil, material, goldFoil)
  } else {
    const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2)
    ctx.mesh.add(new THREE.Mesh(geo, material))
  }

  mergeStaticSubMeshes(ctx)

  // Active telemetry beacon / navigation strobe indicator
  const beaconMaterial = new THREE.MeshBasicMaterial({
    color: isActive ? 0x38bdf8 : 0xf59e0b,
    transparent: true,
    opacity: 0.85,
  })
  ctx.materials.push(beaconMaterial)
  const beaconMesh = new THREE.Mesh(getSharedBeaconGeometry(), beaconMaterial)
  configureBeaconTransform(name, beaconMesh)
  ctx.mesh.add(beaconMesh)

  const subMeshes: THREE.Mesh[] = []
  ctx.mesh.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      // Disable shadow cubemap casting by default on tiny (<0.5 unit) spacecraft parts;
      // enabled dynamically when the camera focuses on this spacecraft.
      child.castShadow = false
      child.receiveShadow = false
      subMeshes.push(child)
    }
  })

  return { beaconMesh, beaconMaterial, subMeshes }
}
