import * as THREE from 'three'

import type { PbrBucket, SpacecraftModelContext } from './SpacecraftGeometryHelpers'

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

const BUCKET_ORDER: readonly PbrBucket[] = ['chrome', 'metal', 'foil', 'matte', 'dark']

const BUCKET_MATERIAL_CONFIG: Record<PbrBucket, BucketMaterialSpec> = {
  chrome: { roughness: 0.16, metalness: 0.69, emissive: 0x1a2434, emissiveIntensity: 0.21 },
  metal: { roughness: 0.38, metalness: 0.56, emissive: 0x1a2434, emissiveIntensity: 0.22 },
  foil: { roughness: 0.36, metalness: 0.62, emissive: 0x1f1910, emissiveIntensity: 0.21 },
  matte: { roughness: 0.84, metalness: 0.04, emissive: 0x141c28, emissiveIntensity: 0.16 },
  dark: { roughness: 0.58, metalness: 0.26, emissive: 0x0b0f18, emissiveIntensity: 0.16 },
}

export function classifyBucket(mat: THREE.MeshStandardMaterial): PbrBucket {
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

/**
 * Merges static spacecraft sub-meshes into up to 5 vertex-colored PBR bucket meshes
 * (chrome, metal, foil, matte, dark), preserving transforms strictly relative to `ctx.mesh`.
 */
export function mergeStaticSubMeshes(ctx: SpacecraftModelContext): void {
  const { mesh } = ctx
  const savedRot = mesh.rotation.clone()
  const savedScale = mesh.scale.clone()
  mesh.position.set(0, 0, 0)
  mesh.rotation.set(0, 0, 0)
  mesh.scale.set(1, 1, 1)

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
      m.parent?.remove(m)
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
