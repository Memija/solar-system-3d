import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { classifyBucket, mergeStaticSubMeshes } from './SpacecraftMeshMerger'

describe('SpacecraftMeshMerger', () => {
  it('classifies explicit and heuristic PBR buckets accurately', () => {
    const explicitChrome = new THREE.MeshStandardMaterial({ color: 0x000000 })
    explicitChrome.userData.pbrBucket = 'chrome'
    expect(classifyBucket(explicitChrome)).toBe('chrome')

    const dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.5, metalness: 0.5 })
    const foil = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.2, metalness: 0.7 })
    const matte = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.1,
    })
    const metal = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.5,
    })

    expect(classifyBucket(dark)).toBe('dark')
    expect(classifyBucket(foil)).toBe('foil')
    expect(classifyBucket(matte)).toBe('matte')
    expect(classifyBucket(metal)).toBe('metal')

    ;[explicitChrome, dark, foil, matte, metal].forEach((m) => m.dispose())
  })

  it('merges indexed and non-indexed vertex-colored geometries, prunes empty pivots, and skips empty buffers', () => {
    const mesh = new THREE.Group()
    mesh.rotation.set(0.2, 0.4, 0.1)
    mesh.scale.set(2, 2, 2)

    const pivot = new THREE.Group()
    pivot.position.set(1, 0, 0)

    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x050505,
      roughness: 0.5,
      metalness: 0.5,
    })
    const foilMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      roughness: 0.2,
      metalness: 0.7,
    })
    const matteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.1,
    })
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.5,
    })
    const emptyGeoMat = new THREE.MeshStandardMaterial({ color: 0x111111 })
    emptyGeoMat.userData.pbrBucket = 'chrome'

    // Mix indexed box, non-indexed vertex-colored geometry, and empty geometry in same bucket
    const nonIndexedBox = new THREE.BoxGeometry(0.1, 0.1, 0.1).toNonIndexed()
    const vCount = nonIndexedBox.getAttribute('position').count
    nonIndexedBox.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(vCount * 3).fill(0.8), 3),
    )

    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), darkMat))
    pivot.add(new THREE.Mesh(nonIndexedBox, foilMat))
    pivot.add(new THREE.Mesh(new THREE.BufferGeometry(), foilMat)) // skipped inside populated bucket
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), matteMat))
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), metalMat))
    pivot.add(new THREE.Mesh(new THREE.BufferGeometry(), emptyGeoMat)) // totalVerts === 0 bucket
    mesh.add(pivot)

    const ctx = {
      mesh,
      materials: [darkMat, foilMat, matteMat, metalMat, emptyGeoMat] as THREE.Material[],
    }
    mergeStaticSubMeshes(ctx)

    // Empty pivot group pruned; 4 valid buckets remain; root rotation & scale preserved
    expect(mesh.children.every((c) => c instanceof THREE.Mesh)).toBe(true)
    expect(mesh.children).toHaveLength(4)
    expect(mesh.rotation.y).toBeCloseTo(0.4, 5)
    expect(mesh.scale.x).toBeCloseTo(2, 5)

    ctx.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose()
      }
    })
    ctx.materials.forEach((m) => m.dispose())
  })
})
