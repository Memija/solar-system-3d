import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  addSpacecraftStrut,
  createCrinkledFoilCylinder,
  createSpacecraftMaterial,
  getSharedBeaconGeometry,
} from './SpacecraftGeometryHelpers'
import { buildSpacecraftModel, mergeStaticSubMeshes } from './SpacecraftModelFactory'

describe('SpacecraftModelFactory & SpacecraftGeometryHelpers', () => {
  it('builds every named spacecraft model and generic fallback box with merged PBR buckets and beacon', () => {
    const names = [
      'ISS',
      'Hubble Space Telescope',
      'Voyager 1',
      'James Webb Space Telescope',
      'Cassini',
      'Sputnik 1',
      'Apollo 11',
      'Generic Deep Space Probe',
    ]

    for (const name of names) {
      const ctx = { mesh: new THREE.Group(), materials: [] as THREE.Material[] }
      const built = buildSpacecraftModel(
        ctx,
        { name, distance: 10, period: 1, color: 0x94a3b8 },
        name !== 'Apollo 11',
      )

      expect(built.beaconMesh).toBeInstanceOf(THREE.Mesh)
      expect(built.beaconMesh.geometry).toBe(getSharedBeaconGeometry())
      expect(built.subMeshes.length).toBeGreaterThanOrEqual(2)
      expect(built.subMeshes.length).toBeLessThanOrEqual(6)
      expect(built.subMeshes.every((m) => !m.castShadow && !m.receiveShadow)).toBe(true)

      ctx.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.geometry.userData?.shared) {
          child.geometry.dispose()
        }
      })
      ctx.materials.forEach((m) => m.dispose())
    }
  })

  it('classifies unbucketed materials, prunes empty pivot groups, and handles zero-vertex geometries safely', () => {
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

    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), darkMat))
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), foilMat))
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), matteMat))
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), metalMat))
    // Empty geometry without position attribute exercises totalVerts === 0 guard
    pivot.add(new THREE.Mesh(new THREE.BufferGeometry(), emptyGeoMat))
    mesh.add(pivot)

    const ctx = {
      mesh,
      materials: [darkMat, foilMat, matteMat, metalMat, emptyGeoMat] as THREE.Material[],
    }
    mergeStaticSubMeshes(ctx)

    // Empty pivot group is pruned; 4 valid buckets remain (dark, foil, matte, metal); rotation/scale preserved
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

  it('builds struts, skips degenerate zero-length struts, and generates vertex-colored crinkled foil geometry', () => {
    const group = new THREE.Group()
    const ctx = { mesh: group, materials: [] as THREE.Material[] }
    const mat = createSpacecraftMaterial(ctx, 0xdca024, 'foil')

    addSpacecraftStrut(group, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), 0.01, mat)
    expect(group.children).toHaveLength(0)

    addSpacecraftStrut(group, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 0.01, mat)
    expect(group.children).toHaveLength(1)

    const foilGeo = createCrinkledFoilCylinder({
      topR: 0.1,
      bottomR: 0.1,
      height: 0.2,
      radialSegs: 8,
      heightSegs: 2,
      paletteHex: [0xffd700, 0xe5a823],
    })
    expect(foilGeo.getAttribute('color')).toBeDefined()
    expect(foilGeo.getAttribute('normal')).toBeDefined()

    foilGeo.dispose()
    ;(group.children[0] as THREE.Mesh).geometry.dispose()
    mat.dispose()
  })
})
