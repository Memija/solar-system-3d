import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MajorConstellations } from '../../../data/constellation-data'
import { equatorialToEcliptic3D } from '../../../utils/astronomy/math-utils'
import { LineBatcher } from '../../../utils/rendering/line-batcher'
import { ConstellationManager } from './ConstellationManager'

vi.mock('../../../data/constellation-data', () => {
  return {
    MajorConstellations: [
      {
        name: 'TestConstellation',
        color: 0xff0000,
        stars: [
          { ra: 0, dec: 0 },
          { ra: 12, dec: 0 },
        ],
        connections: [
          [0, 1],
          [0, 99],
        ],
      },
      {
        name: 'UnconnectedAsterism',
        color: 0x00ff00,
        stars: [{ ra: 6, dec: 45 }],
        connections: [],
      },
    ],
  }
})

describe('ConstellationManager', () => {
  let scene: THREE.Scene

  beforeEach(() => {
    scene = new THREE.Scene()
    vi.restoreAllMocks()
  })

  it('creates constellation groups, batchable line segments, raycast star targets, and a single merged star mesh without redundant vertex colors', () => {
    const manager = new ConstellationManager(scene)
    manager.createConstellations()

    expect(manager.constellationMeshes).toHaveLength(2)
    expect(manager.interactableObjects).toHaveLength(3)

    const connectedGroup = manager.constellationMeshes[0]
    expect(connectedGroup.userData.name).toBe('TestConstellation')
    expect(scene.children).toContain(connectedGroup)
    expect(connectedGroup.children).toHaveLength(1)

    const lineSegments = connectedGroup.children[0] as THREE.LineSegments
    expect(lineSegments).toBeInstanceOf(THREE.LineSegments)
    expect(lineSegments.userData.batchable).toBe(true)
    expect(lineSegments.userData.type).toBe('ConstellationLine')
    // Out-of-bounds connection [0, 99] is ignored -> 1 valid segment (2 vertices = 6 floats)
    expect(lineSegments.geometry.getAttribute('position').count).toBe(2)

    // Connectionless constellation has no lineSegments child
    const unconnectedGroup = manager.constellationMeshes[1]
    expect(unconnectedGroup.children).toHaveLength(0)

    // Star raycast target position matches equatorialToEcliptic3D projection
    const firstStar = manager.getInteractableObjects()[0]
    expect(firstStar.userData.type).toBe('ConstellationStar')
    const expectedPos = equatorialToEcliptic3D(0, 0, 49000)
    expect(firstStar.position.x).toBeCloseTo(expectedPos.x, 3)
    expect(firstStar.position.y).toBeCloseTo(expectedPos.y, 3)
    expect(firstStar.position.z).toBeCloseTo(expectedPos.z, 3)

    // Merged star mesh added to scene uses plain white material without a wasted color attribute
    const mergedStars = scene.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh
    expect(mergedStars).toBeDefined()
    expect(mergedStars.frustumCulled).toBe(false)
    expect(mergedStars.geometry.getAttribute('color')).toBeUndefined()
    expect((mergedStars.material as THREE.MeshBasicMaterial).vertexColors).toBe(false)

    manager.dispose()
  })

  it('toggles visibility explicitly and implicitly across groups, merged stars, and interactables', () => {
    const manager = new ConstellationManager(scene)

    // Toggling before creation sets initial visibility cleanly
    expect(manager.toggleVisibility(false)).toBe(false)
    expect(manager.isVisible).toBe(false)

    manager.createConstellations()
    const mergedStars = scene.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh
    expect(manager.constellationMeshes[0].visible).toBe(false)
    expect(mergedStars.visible).toBe(false)
    expect(manager.interactableObjects[0].visible).toBe(false)

    // Implicit toggle flips false -> true
    expect(manager.toggleVisibility()).toBe(true)
    expect(manager.constellationMeshes[0].visible).toBe(true)
    expect(mergedStars.visible).toBe(true)
    expect(manager.interactableObjects[0].visible).toBe(true)

    // Implicit toggle flips true -> false
    expect(manager.toggleVisibility()).toBe(false)
    expect(manager.constellationMeshes[0].visible).toBe(false)
    expect(mergedStars.visible).toBe(false)
    expect(manager.interactableObjects[0].visible).toBe(false)

    manager.dispose()
  })

  it('computes constellation center for connected constellations and returns null for missing or empty groups', () => {
    const manager = new ConstellationManager(scene)
    manager.createConstellations()

    const center = manager.getConstellationCenter('TestConstellation')
    expect(center).not.toBeNull()
    // Stars at RA 0h and 12h (Dec 0) are diametrically opposite -> midpoint at origin
    expect(center!.x).toBeCloseTo(0, -1)
    expect(center!.y).toBeCloseTo(0, -1)
    expect(center!.z).toBeCloseTo(0, -1)

    expect(manager.getConstellationCenter('UnconnectedAsterism')).toBeNull()
    expect(manager.getConstellationCenter('NonExistent')).toBeNull()

    manager.dispose()
  })

  it('disposes all geometries, single/array materials, removes scene nodes, invalidates LineBatcher, and handles re-init idempotently', () => {
    const manager = new ConstellationManager(scene)
    const invalidateSpy = vi.spyOn(LineBatcher, 'invalidateTopology')

    manager.createConstellations()
    const initialChildCount = scene.children.length
    expect(initialChildCount).toBe(3) // 2 groups + 1 mergedStarsMesh

    // Calling createConstellations again disposes old resources instead of duplicating scene nodes
    manager.createConstellations()
    expect(scene.children).toHaveLength(initialChildCount)
    expect(manager.constellationMeshes).toHaveLength(2)
    expect(manager.interactableObjects).toHaveLength(3)

    // Attach a multi-material mesh child to verify array-material disposal path too
    const matA = new THREE.MeshBasicMaterial()
    const matB = new THREE.MeshBasicMaterial()
    const matADispose = vi.spyOn(matA, 'dispose')
    const matBDispose = vi.spyOn(matB, 'dispose')
    const extraMesh = new THREE.Mesh(new THREE.BoxGeometry(), [matA, matB])
    const extraGeoDispose = vi.spyOn(extraMesh.geometry, 'dispose')
    manager.constellationMeshes[0].add(extraMesh)

    const line = manager.constellationMeshes[0].children[0] as THREE.LineSegments
    const lineGeoDispose = vi.spyOn(line.geometry, 'dispose')
    const lineMatDispose = vi.spyOn(line.material as THREE.Material, 'dispose')
    const mergedStars = scene.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh
    const mergedGeoDispose = vi.spyOn(mergedStars.geometry, 'dispose')

    invalidateSpy.mockClear()
    manager.dispose()

    expect(lineGeoDispose).toHaveBeenCalledTimes(1)
    expect(lineMatDispose).toHaveBeenCalledTimes(1)
    expect(extraGeoDispose).toHaveBeenCalledTimes(1)
    expect(matADispose).toHaveBeenCalledTimes(1)
    expect(matBDispose).toHaveBeenCalledTimes(1)
    expect(mergedGeoDispose).toHaveBeenCalledTimes(1)
    expect(invalidateSpy).toHaveBeenCalledTimes(1)
    expect(scene.children).toHaveLength(0)
    expect(manager.constellationMeshes).toHaveLength(0)
    expect(manager.interactableObjects).toHaveLength(0)

    // Second dispose is a safe no-op
    expect(() => manager.dispose()).not.toThrow()
  })

  it('skips allocation cleanly when constellation catalog is empty', () => {
    const saved = MajorConstellations.splice(0, MajorConstellations.length)
    try {
      const manager = new ConstellationManager(scene)
      manager.createConstellations()
      expect(scene.children).toHaveLength(0)
      expect(manager.constellationMeshes).toHaveLength(0)
      expect(manager.interactableObjects).toHaveLength(0)
    } finally {
      MajorConstellations.push(...saved)
    }
  })
})
