import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { getDefaultModelScale } from '../SpacecraftMaterials'
import {
  addSpacecraftStrut,
  createCrinkledFoilCylinder,
  createSpacecraftMaterial,
  getSharedBeaconGeometry,
} from './SpacecraftGeometryHelpers'
import { buildSpacecraftModel } from './SpacecraftModelFactory'

describe('SpacecraftModelFactory & SpacecraftGeometryHelpers', () => {
  it('builds every named spacecraft and fallback box with valid scales, finite geometry, and merged PBR buckets', () => {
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
      expect(ctx.mesh.scale.x).toBeCloseTo(getDefaultModelScale(name), 5)

      // Verify finite vertex positions/normals and non-zero bounding box
      const box = new THREE.Box3().setFromObject(ctx.mesh)
      const size = new THREE.Vector3()
      box.getSize(size)
      expect(size.length()).toBeGreaterThan(0)
      expect(Number.isFinite(size.length())).toBe(true)

      ctx.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const pos = child.geometry.getAttribute('position') as THREE.BufferAttribute
          for (let i = 0; i < pos.array.length; i++) {
            expect(Number.isFinite(pos.array[i])).toBe(true)
          }
          if (!child.geometry.userData?.shared) {
            child.geometry.dispose()
          }
        }
      })
      ctx.materials.forEach((m) => m.dispose())
    }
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
