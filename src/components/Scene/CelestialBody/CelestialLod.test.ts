import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CelestialBodyData, MoonData } from '../../../types'
import { TextureGenerator } from '../../../utils/textures/texture-generator'
import { type CelestialLodTarget, updateCelestialBodyLOD } from './CelestialLod'
import {
  disposeSharedCelestialGeometries,
  getSharedAtmoHighGeo,
  getSharedAtmoLowGeo,
} from './geometry/CelestialGeometry'

function createLodTarget(overrides: Partial<CelestialLodTarget> = {}): CelestialLodTarget {
  const orbitGroup = new THREE.Group()
  const tiltGroup = new THREE.Group()
  return {
    data: {
      name: 'Earth',
      radius: 2,
      distance: 130,
      period: 1,
      color: 0x3b82f6,
      texture: '',
      description: '',
      imageUrl: '',
    } as CelestialBodyData,
    isMoon: false,
    orbitGroup,
    tiltGroup,
    mesh: new THREE.Mesh(),
    cloudMesh: new THREE.Mesh(),
    atmosphereMesh: new THREE.Mesh(getSharedAtmoLowGeo(), new THREE.MeshBasicMaterial()),
    auroraMeshNorth: new THREE.Mesh(),
    auroraMeshSouth: new THREE.Mesh(),
    ringMeshes: [],
    labelSprite: new THREE.Sprite(),
    velocityArrowMesh: new THREE.Mesh(),
    velocityPulseChevron: new THREE.Mesh(),
    velocityLabelSprite: new THREE.Sprite(),
    orbitLine: new THREE.LineLoop(),
    trailLine: null,
    meteorParticles: null,
    hasAttachedChildren: false,
    hasShadowCastingChild: false,
    isCulled: false,
    moons: [],
    applyGeometryLOD: vi.fn(),
    ensureLabelRendered: vi.fn(),
    ensureVelocityLabelRendered: vi.fn(),
    isOrbitEnabledForLod: () => true,
    isMoonsEnabledForLod: () => true,
    resyncAfterUncull: vi.fn(),
    ...overrides,
  }
}

describe('CelestialLod', () => {
  afterEach(() => {
    disposeSharedCelestialGeometries()
    vi.restoreAllMocks()
  })

  it('toggles high/low geometry, clouds, auroras, atmosphere, velocity details, shadows, and textures by camera distance', () => {
    const deferredSpy = vi
      .spyOn(TextureGenerator, 'ensureDeferredLoaded')
      .mockImplementation(() => {})
    const moon = createLodTarget({
      data: {
        name: 'Moon',
        radius: 0.3,
        distance: 5,
        period: 0.074,
        color: 0x888888,
        description: '',
      } as MoonData,
      isMoon: true,
      cloudMesh: undefined,
      auroraMeshNorth: null,
      auroraMeshSouth: null,
    })
    const earth = createLodTarget({ moons: [moon] })
    earth.labelSprite!.visible = true

    // Close/focused camera enables every detail layer, high atmosphere geo, shadows, and deferred textures
    updateCelestialBodyLOD(earth, new THREE.Vector3(0, 0, 10), true)

    expect(earth.auroraMeshNorth!.visible).toBe(true)
    expect(earth.auroraMeshSouth!.visible).toBe(true)
    expect(earth.cloudMesh!.visible).toBe(true)
    expect(earth.cloudMesh!.receiveShadow).toBe(true)
    expect(earth.atmosphereMesh!.visible).toBe(true)
    expect(earth.atmosphereMesh!.geometry).toBe(getSharedAtmoHighGeo())
    expect(earth.velocityArrowMesh!.visible).toBe(true)
    expect(earth.velocityPulseChevron!.visible).toBe(true)
    expect(earth.velocityLabelSprite!.visible).toBe(true)
    expect(earth.ensureLabelRendered).toHaveBeenCalled()
    expect(earth.ensureVelocityLabelRendered).toHaveBeenCalled()
    expect(earth.applyGeometryLOD).toHaveBeenCalledWith(true)
    expect(earth.mesh!.castShadow).toBe(true)
    expect(earth.mesh!.receiveShadow).toBe(true)
    expect(moon.mesh!.visible).toBe(true)
    expect(moon.mesh!.castShadow).toBe(true)
    expect(moon.atmosphereMesh!.geometry).toBe(getSharedAtmoHighGeo())
    expect(deferredSpy).toHaveBeenCalledWith('Earth')
    expect(deferredSpy).toHaveBeenCalledWith('EarthClouds')
    expect(deferredSpy).toHaveBeenCalledWith('Moon')

    // Distant unfocused camera hides fine effects, swaps atmosphere to low geo when visible, and culls distant moon
    moon.labelSprite!.visible = false
    updateCelestialBodyLOD(earth, new THREE.Vector3(0, 0, 5000), false)

    expect(earth.auroraMeshNorth!.visible).toBe(false)
    expect(earth.cloudMesh!.visible).toBe(false)
    expect(earth.atmosphereMesh!.visible).toBe(false)
    expect(earth.velocityArrowMesh!.visible).toBe(false)
    expect(earth.velocityLabelSprite!.visible).toBe(false)
    expect(earth.applyGeometryLOD).toHaveBeenLastCalledWith(false)
    expect(moon.mesh!.visible).toBe(false)
    expect(moon.orbitLine!.visible).toBe(false)
    expect(moon.isCulled).toBe(true)
    expect(moon.orbitGroup.matrixAutoUpdate).toBe(false)

    // Returning close unculls the moon and calls resyncAfterUncull()
    updateCelestialBodyLOD(earth, new THREE.Vector3(0, 0, 100), false)
    expect(moon.isCulled).toBe(false)
    expect(moon.orbitGroup.matrixAutoUpdate).toBe(true)
    expect(moon.resyncAfterUncull).toHaveBeenCalledTimes(1)
  })

  it('swaps atmosphere to low geometry at mid-range, culls distant dwarf planets, and keeps moons with attached children active', () => {
    vi.spyOn(TextureGenerator, 'ensureDeferredLoaded').mockImplementation(() => {})

    // Mid-range planet (dist = 155: > geomLodMaxDist=140, <= atmoMaxDist=190) uses low atmosphere geometry
    const titan = createLodTarget({
      data: {
        name: 'Titan',
        radius: 0.4,
        distance: 10,
        period: 0.04,
        color: 0xd97706,
        description: '',
      } as MoonData,
      isMoon: true,
      hasAttachedChildren: true,
      cloudMesh: undefined,
      auroraMeshNorth: null,
      auroraMeshSouth: null,
    })
    titan.atmosphereMesh!.geometry = getSharedAtmoHighGeo()

    const saturn = createLodTarget({
      data: {
        name: 'Saturn',
        radius: 2,
        distance: 350,
        period: 29,
        color: 0xfef08a,
        texture: '',
        description: '',
        imageUrl: '',
      } as CelestialBodyData,
      ringMeshes: [new THREE.Mesh()],
      moons: [titan],
    })
    saturn.atmosphereMesh!.geometry = getSharedAtmoHighGeo()

    updateCelestialBodyLOD(saturn, new THREE.Vector3(0, 0, 155), false)
    expect(saturn.atmosphereMesh!.visible).toBe(true)
    expect(saturn.atmosphereMesh!.geometry).toBe(getSharedAtmoLowGeo())
    expect(saturn.mesh!.castShadow).toBe(true) // ringMeshes keeps castShadow true

    // Far away, Titan stays uncullable because hasAttachedChildren is true
    updateCelestialBodyLOD(saturn, new THREE.Vector3(0, 0, 5000), false)
    expect(titan.mesh!.visible).toBe(false)
    expect(titan.isCulled).toBe(false)

    // Dwarf planet mesh is hidden far away and shown when focused
    const pluto = createLodTarget({
      data: {
        name: 'Pluto',
        radius: 0.2,
        distance: 600,
        period: 248,
        color: 0xaaaaaa,
        texture: '',
        description: '',
        imageUrl: '',
        isDwarfPlanet: true,
      } as CelestialBodyData,
      cloudMesh: undefined,
      atmosphereMesh: undefined,
      auroraMeshNorth: null,
      auroraMeshSouth: null,
    })
    updateCelestialBodyLOD(pluto, new THREE.Vector3(0, 0, 5000), false)
    expect(pluto.mesh!.visible).toBe(false)

    updateCelestialBodyLOD(pluto, new THREE.Vector3(0, 0, 5000), true)
    expect(pluto.mesh!.visible).toBe(true)
  })
})
