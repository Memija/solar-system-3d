import * as THREE from 'three'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SpacecraftData } from '../../../types'
import { Spacecraft } from './Spacecraft'

const isTransparentMesh = (child: THREE.Object3D): child is THREE.Mesh =>
  child instanceof THREE.Mesh &&
  !Array.isArray(child.material) &&
  Boolean(child.material?.transparent)

describe('Spacecraft', () => {
  let parentGroup: THREE.Group

  beforeAll(async () => {
    await Spacecraft.preloadModelFactory()
  })

  beforeEach(() => {
    parentGroup = new THREE.Group()
  })

  it('should initialize a spacecraft correctly', () => {
    const mockData: SpacecraftData = {
      name: 'TestCraft',
      distance: 10,
      period: 1,
      color: 0xffffff,
      description: 'A test spacecraft',
    }

    const spacecraft = new Spacecraft(mockData, parentGroup)

    expect(spacecraft.data).toBe(mockData)
    expect(spacecraft.baseGroup.parent).toBe(parentGroup)
    expect(spacecraft.orbitGroup.parent).toBe(spacecraft.baseGroup)
    expect(spacecraft.mesh.parent).toBe(spacecraft.orbitGroup)
    expect(spacecraft.orbitLine).toBeDefined()
  })

  it('should handle escaping spacecraft (like Voyager)', () => {
    const mockData: SpacecraftData = {
      name: 'Voyager',
      distance: 10,
      period: 1,
      color: 0xffffff,
      description: 'Escaping',
      escaping: true,
      speed: 2,
    }

    const spacecraft = new Spacecraft(mockData, parentGroup)

    // Should not create orbit line for escaping
    expect(spacecraft.orbitLine).toBeNull()

    // Update should move it outwards
    const initialX = spacecraft.orbitGroup.position.x
    spacecraft.update(1)

    expect(spacecraft.orbitGroup.position.x).toBeGreaterThan(initialX)
  })

  it('should respect launch dates', () => {
    const mockData: SpacecraftData = {
      name: 'FutureCraft',
      distance: 10,
      period: 1,
      color: 0xffffff,
      description: 'Future',
      launchDate: '2050-01-01',
    }

    const spacecraft = new Spacecraft(mockData, parentGroup)

    // Before launch
    spacecraft.update(1, 0, new Date('2020-01-01'))
    expect(spacecraft.baseGroup.visible).toBe(false)

    // After launch
    spacecraft.update(1, 0, new Date('2051-01-01'))
    expect(spacecraft.baseGroup.visible).toBe(true)
  })

  it('should change color when inactive (past end date)', () => {
    const mockData: SpacecraftData = {
      name: 'PastCraft',
      distance: 10,
      period: 1,
      color: 0xffffff,
      description: 'Past',
      endDate: '2020-01-01',
    }

    const spacecraft = new Spacecraft(mockData, parentGroup)

    // Active
    spacecraft.update(1, 0, new Date('2019-01-01'))
    expect(spacecraft.isActive).toBe(true)
    expect(spacecraft.baseGroup.visible).toBe(true)

    // Past end date: retired craft is inactive and hidden by default (not orbiting today)
    spacecraft.update(1, 0, new Date('2021-01-01'))
    expect(spacecraft.isActive).toBe(false)
    expect(spacecraft.isOutsideMissionWindow).toBe(true)
    expect(spacecraft.baseGroup.visible).toBe(false)

    // Focused preview allows inspecting the retired craft without rendering an active orbit line
    spacecraft.setFocusedPreview(true)
    spacecraft.update(1, 0, new Date('2021-01-01'))
    expect(spacecraft.baseGroup.visible).toBe(true)
    expect(spacecraft.orbitLine?.visible).toBe(false)
  })

  it('should pulse beacon when active and update is called', () => {
    const mockData: SpacecraftData = {
      name: 'BeaconCraft',
      distance: 10,
      period: 1,
      color: 0xffffff,
      description: 'Beacon test',
    }

    const spacecraft = new Spacecraft(mockData, parentGroup)
    spacecraft.update(0.016, 0, new Date(), 0.016)
    const beacon = spacecraft.mesh.children.find(isTransparentMesh)
    expect(beacon).toBeDefined()
    expect(beacon?.visible).toBe(true)
  })

  it('keeps lazy-built spacecraft geometry centered at local origin even when parent planet is offset in world space', () => {
    parentGroup.position.set(130, 0, -95)
    parentGroup.updateMatrixWorld(true)

    const issData: SpacecraftData = {
      name: 'ISS (International Space Station)',
      targetBody: 'Earth',
      distance: 2.5,
      period: 0.05,
      color: 0xffffff,
    }

    const iss = new Spacecraft(issData, parentGroup, { lazyModel: true })
    iss.update(0, 12.5, new Date('2026-06-01T00:00:00Z'), 0)
    parentGroup.updateMatrixWorld(true)

    iss.ensureModelBuilt()

    const bodyMesh = iss.mesh.children.find(
      (c) =>
        (c as THREE.Mesh).isMesh &&
        ((c as THREE.Mesh).material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial,
    ) as THREE.Mesh | undefined
    expect(bodyMesh).toBeDefined()
    bodyMesh!.geometry.computeBoundingSphere()
    expect(bodyMesh!.geometry.boundingSphere!.center.length()).toBeLessThan(0.25)

    const bodyMat = bodyMesh!.material as THREE.MeshStandardMaterial
    expect(bodyMat.emissiveIntensity).toBeGreaterThan(0.2)
    expect(bodyMat.metalness).toBeLessThan(0.7)
  })

  it('shows distant markerSprite, Voyager escapeLine, and paused/inactive beacon while cross-fading marker up close', () => {
    const voyagerData: SpacecraftData = {
      name: 'Voyager 1',
      launchDate: '1977-09-05T12:56:00Z',
      distance: 2.0,
      period: 0,
      color: 0xaaaaaa,
      escaping: true,
      speed: 1.5,
    }

    const voyager = new Spacecraft(voyagerData, parentGroup, { lazyModel: true })
    voyager.update(0, 100, new Date('2026-06-01T00:00:00Z'), 0)
    parentGroup.updateMatrixWorld(true)

    expect(voyager.orbitLine).toBeNull()
    expect(voyager.escapeLine).not.toBeNull()

    // Overview camera far from Voyager: markerSprite & escapeLine visible, with depthTest enabled so Sun/planets occlude markers behind them
    voyager.updateLOD(new THREE.Vector3(0, 100, 400), false)
    expect(voyager.markerSprite?.visible).toBe(true)
    expect(voyager.markerSprite?.material.depthTest).toBe(true)
    expect(voyager.markerSprite?.material.depthWrite).toBe(false)
    expect(voyager.escapeLine?.visible).toBe(true)

    // Close-up focused camera: 3D model built & visible, markerSprite cross-fades out, beacon stays visible while paused
    const worldPos = new THREE.Vector3()
    voyager.orbitGroup.getWorldPosition(worldPos)
    const closeCam = worldPos.clone().add(new THREE.Vector3(0, 0, voyager.getVisualRadius() * 4.5))
    voyager.updateLOD(closeCam, true)
    voyager.update(0, 100, new Date('2026-06-01T00:00:00Z'), 0) // Paused (deltaTime = 0, rawDelta = 0)

    expect(voyager.mesh.visible).toBe(true)
    expect(voyager.markerSprite?.visible).toBe(false)
    const beacon = voyager.mesh.children.find(isTransparentMesh)
    expect(beacon?.visible).toBe(true)

    // Toggling spacecraft layer off hides mesh, marker, beacon, and escape trajectory cleanly
    voyager.setSpacecraftVisible(false)
    expect(voyager.mesh.visible).toBe(false)
    expect(voyager.markerSprite?.visible).toBe(false)
    expect(voyager.escapeLine?.visible).toBe(false)
    expect(beacon?.visible).toBe(false)
  })

  it('builds detailed multi-material Apollo 11 CSM + Lunar Module Eagle geometry with centered bounds', () => {
    const apolloData: SpacecraftData = {
      name: 'Apollo 11',
      targetBody: 'Moon',
      launchDate: '1969-07-16T13:32:00Z',
      endDate: '1969-07-24T16:50:35Z',
      distance: 1.1,
      period: 0.005,
      color: 0xffffff,
    }

    const apollo = new Spacecraft(apolloData, parentGroup)
    const pbrMeshes = apollo.mesh.children.filter(
      (c) =>
        (c as THREE.Mesh).isMesh &&
        ((c as THREE.Mesh).material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial,
    ) as THREE.Mesh[]

    // Batched into distinct PBR buckets (metal, gold Kapton foil, matte radiators, dark windows/nozzles)
    expect(pbrMeshes.length).toBe(4)
    const totalVerts = pbrMeshes.reduce(
      (acc, m) => acc + (m.geometry.getAttribute('position')?.count || 0),
      0,
    )
    expect(totalVerts).toBeGreaterThan(2000)

    // Full docked stack spans SPS engine (-X) through LM Descent landing legs (+X)
    const box = new THREE.Box3()
    for (const m of pbrMeshes) {
      m.geometry.computeBoundingBox()
      if (m.geometry.boundingBox) {
        box.union(m.geometry.boundingBox)
      }
    }
    expect(box.min.x).toBeLessThan(-0.34)
    expect(box.max.x).toBeGreaterThan(0.38)
  })

  it('builds high-detail mirror-polished Sputnik 1 sphere with 4 symmetric swept-back whip antennas', () => {
    const sputnikData: SpacecraftData = {
      name: 'Sputnik 1',
      targetBody: 'Earth',
      launchDate: '1957-10-04T19:28:34Z',
      endDate: '1958-01-04T00:00:00Z',
      distance: 2.38,
      period: 0.04,
      color: 0xcccccc,
    }

    const sputnik = new Spacecraft(sputnikData, parentGroup)
    const pbrMeshes = sputnik.mesh.children.filter(
      (c) =>
        (c as THREE.Mesh).isMesh &&
        ((c as THREE.Mesh).material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial,
    ) as THREE.Mesh[]

    // Uses polished chrome shell, brushed metal mounts/bolts, and dark Bakelite insulators
    expect(pbrMeshes.length).toBe(3)
    const box = new THREE.Box3()
    for (const m of pbrMeshes) {
      m.geometry.computeBoundingBox()
      if (m.geometry.boundingBox) {
        box.union(m.geometry.boundingBox)
      }
    }
    // Symmetric Y and Z antenna sweep cone trailing behind the forward (+X) sphere
    expect(Math.abs(box.max.y + box.min.y)).toBeLessThan(0.01)
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(0.01)
    expect(box.max.x).toBeGreaterThan(0.18)
    expect(box.min.x).toBeLessThan(-0.28)
  })

  it('builds detailed multi-material PBR models for ISS, Hubble, JWST, Cassini-Huygens, and Voyager', () => {
    const names = [
      'ISS (International Space Station)',
      'Hubble Space Telescope',
      'James Webb Space Telescope',
      'Cassini',
      'Voyager 1',
    ]
    for (const name of names) {
      const craft = new Spacecraft(
        { name, targetBody: 'Earth', distance: 3, period: 0.1, color: 0xffffff },
        parentGroup,
      )
      const pbrMeshes = craft.mesh.children.filter(
        (c) =>
          (c as THREE.Mesh).isMesh &&
          ((c as THREE.Mesh).material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial,
      ) as THREE.Mesh[]
      expect(pbrMeshes.length).toBeGreaterThanOrEqual(3)
      const totalVerts = pbrMeshes.reduce(
        (acc, m) => acc + (m.geometry.getAttribute('position')?.count || 0),
        0,
      )
      expect(totalVerts).toBeGreaterThan(1500)
    }
  })

  it('computes authentic Earth-departure transfer arcs for Apollo 11, Cassini, JWST, and Voyager 1', () => {
    const earthPos = new THREE.Vector3(130, 0, 0)
    const moonPos = new THREE.Vector3(141, 0, 0)
    const saturnPos = new THREE.Vector3(-400, 0, 0)

    // 1. Apollo 11: departs near Earth at launch (1969-07-16), mid-TLI in cislunar space, orbits Moon after LOI
    const moonGroup = new THREE.Group()
    moonGroup.position.copy(moonPos)
    parentGroup.add(moonGroup)
    moonGroup.updateMatrixWorld(true)

    const apollo = new Spacecraft(
      {
        name: 'Apollo 11',
        targetBody: 'Moon',
        launchDate: '1969-07-16T13:32:00Z',
        endDate: '1969-07-24T16:50:35Z',
        distance: 1.1,
        period: 0.005,
        color: 0xffffff,
      },
      moonGroup,
      {
        getEarthWorldPosition: (out) => {
          out.copy(earthPos)
          return true
        },
        getTargetBodyWorldPosition: (out) => {
          out.copy(moonPos)
          return true
        },
      },
    )

    const launchDate = new Date('1969-07-16T13:32:00Z')
    apollo.update(0, 0, launchDate, 0)
    expect(apollo.isInTransit).toBe(true)
    const apolloWorldLaunch = new THREE.Vector3()
    apollo.orbitGroup.updateWorldMatrix(true, false)
    apollo.orbitGroup.getWorldPosition(apolloWorldLaunch)
    expect(apolloWorldLaunch.distanceTo(earthPos)).toBeLessThan(3.0)
    expect(apolloWorldLaunch.distanceTo(moonPos)).toBeGreaterThan(7.0)

    const midTLI = new Date('1969-07-18T03:00:00Z')
    apollo.update(0, 0, midTLI, 0)
    expect(apollo.isInTransit).toBe(true)
    expect(apollo.transitLine?.visible).toBe(true)
    apollo.setJourneyHighlight(true)
    expect((apollo.transitLine?.material as THREE.LineBasicMaterial).opacity).toBeGreaterThan(0.85)

    const postLOI = new Date('1969-07-20T20:00:00Z')
    apollo.update(0, 0, postLOI, 0)
    expect(apollo.isInTransit).toBe(false)
    expect(apollo.isReturning).toBe(false)
    expect(apollo.orbitGroup.position.length()).toBeCloseTo(1.1, 2)

    // Return leg (Trans-Earth Injection) arcs back from Moon toward Earth before splashdown
    const midTEI = new Date('1969-07-23T12:00:00Z')
    apollo.update(0, 0, midTEI, 0)
    expect(apollo.isInTransit).toBe(true)
    expect(apollo.isReturning).toBe(true)
    expect(apollo.transitLine?.visible).toBe(true)

    // 2. Cassini: departs Earth on 1997-10-15, curves to Saturn by 2004-07-01
    const saturnGroup = new THREE.Group()
    saturnGroup.position.copy(saturnPos)
    parentGroup.add(saturnGroup)
    saturnGroup.updateMatrixWorld(true)

    const cassini = new Spacecraft(
      {
        name: 'Cassini',
        targetBody: 'Saturn',
        launchDate: '1997-10-15T08:43:00Z',
        endDate: '2017-09-15T11:55:46Z',
        distance: 25,
        period: 0.1,
        color: 0xdddddd,
      },
      saturnGroup,
      {
        getEarthPositionAtDate: (_ms, out) => {
          out.copy(earthPos)
          return true
        },
        getTargetPositionAtDate: (_ms, out) => {
          out.copy(saturnPos)
          return true
        },
        getTargetBodyWorldPosition: (out) => {
          out.copy(saturnPos)
          return true
        },
      },
    )

    cassini.update(0, 0, new Date('1997-10-15T08:43:00Z'), 0)
    expect(cassini.isInTransit).toBe(true)
    const cassiniLaunchWorld = new THREE.Vector3()
    cassini.orbitGroup.updateWorldMatrix(true, false)
    cassini.orbitGroup.getWorldPosition(cassiniLaunchWorld)
    expect(cassiniLaunchWorld.distanceTo(earthPos)).toBeLessThan(4.0)

    cassini.update(0, 0, new Date('2004-07-02T00:00:00Z'), 0)
    expect(cassini.isInTransit).toBe(false)
    expect(cassini.orbitGroup.position.length()).toBeCloseTo(25, 2)

    // 3. JWST: departs near Earth (r ~2.38) on 2021-12-25 and reaches L2 (r = 5.0) after 2022-01-24
    const jwst = new Spacecraft(
      {
        name: 'James Webb Space Telescope',
        targetBody: 'Earth',
        launchDate: '2021-12-25T12:20:00Z',
        baseLongitude: 1.6385,
        distance: 5.0,
        period: 1.00001742,
        color: 0xffd700,
      },
      parentGroup,
    )
    jwst.update(0, 0, new Date('2021-12-25T12:20:00Z'), 0)
    expect(jwst.isInTransit).toBe(true)
    expect(jwst.orbitGroup.position.length()).toBeCloseTo(2.38, 1)

    jwst.update(0, 0, new Date('2022-02-01T00:00:00Z'), 0)
    expect(jwst.isInTransit).toBe(false)
    expect(jwst.orbitGroup.position.length()).toBeCloseTo(5.0, 2)

    // 4. Voyager 1: departs Earth's sunlit flank at launch and climbs smoothly onto its +35 deg interstellar vector
    const voyager1 = new Spacecraft(
      {
        name: 'Voyager 1',
        targetBody: 'Earth',
        launchDate: '1977-09-05T12:56:00Z',
        escaping: true,
        distance: 2.0,
        period: 0,
        color: 0xaaaaaa,
        speed: 1.5,
      },
      parentGroup,
      {
        getEarthPositionAtDate: (_ms, out) => {
          out.copy(earthPos)
          return true
        },
      },
    )
    voyager1.update(0, 0, new Date('1977-09-05T12:56:00Z'), 0)
    expect(voyager1.isInTransit).toBe(true)
    expect(voyager1.orbitGroup.position.distanceTo(earthPos)).toBeLessThan(4.0)
    expect(voyager1.orbitGroup.position.y).toBeCloseTo(0, 4)

    voyager1.update(0, 0, new Date('2026-11-01T16:46:58Z'), 0)
    expect(voyager1.isInTransit).toBe(false)
    expect(voyager1.orbitGroup.position.y).toBeGreaterThan(400)

    // Concave HGA dish (-Z) must point back toward the inner Solar System / Sun (0,0,0),
    // with the decagonal bus (+Z) authentically behind the dish away from the Sun
    voyager1.mesh.updateWorldMatrix(true, false)
    const toSun = voyager1.orbitGroup.position.clone().negate().normalize()
    const dishAxisWorld = new THREE.Vector3(0, 0, -1).applyQuaternion(voyager1.mesh.quaternion)
    expect(dishAxisWorld.dot(toSun)).toBeGreaterThan(0.999)

    // Calibrated per-bucket envMapIntensity keeps matte/dark thermal surfaces non-glaring
    const dummyEnv = new THREE.Texture()
    voyager1.applyEnvironmentMap(dummyEnv)
    const matteMat = voyager1.materials.find(
      (m) => m.userData?.pbrBucket === 'matte',
    ) as THREE.MeshStandardMaterial
    const darkMat = voyager1.materials.find(
      (m) => m.userData?.pbrBucket === 'dark',
    ) as THREE.MeshStandardMaterial
    expect(matteMat).toBeDefined()
    expect(darkMat).toBeDefined()
    expect(matteMat.roughness).toBeGreaterThanOrEqual(0.8)
    expect(matteMat.envMapIntensity).toBeLessThanOrEqual(0.35)
    expect(darkMat.roughness).toBeGreaterThanOrEqual(0.55)
    expect(darkMat.envMapIntensity).toBeLessThanOrEqual(0.35)
    dummyEnv.dispose()
  })

  it('invokes onModelBuilt when a lazy spacecraft constructs its 3D model', () => {
    const onModelBuilt = vi.fn()
    const craft = new Spacecraft(
      {
        name: 'Hubble Space Telescope',
        targetBody: 'Earth',
        distance: 2.6,
        period: 0.06,
        color: 0xffffff,
      },
      parentGroup,
      { lazyModel: true, onModelBuilt },
    )

    expect(onModelBuilt).not.toHaveBeenCalled()
    craft.ensureModelBuilt()
    expect(onModelBuilt).toHaveBeenCalledTimes(1)
    craft.dispose()
  })

  it('supports orbit toggles, shadow casting, journey highlights, LOD, rebuildOrbit, and idempotent disposal', () => {
    const envMap = new THREE.Texture()
    const onModelBuilt = vi.fn()
    const craft = new Spacecraft(
      {
        name: 'Cassini',
        targetBody: 'Saturn',
        distance: 18,
        distanceAU: 0.008,
        eccentricity: 0.25,
        inclination: 15,
        period: 0.1,
        baseLongitude: 0.5,
        launchDate: '1997-10-15T08:43:00Z',
        endDate: '2017-09-15T11:55:00Z',
        color: 0xffffff,
      },
      parentGroup,
      {
        lazyModel: true,
        getEnvironmentMap: () => envMap,
        onModelBuilt,
      },
    )

    // Shadow casting triggers lazy build and applies envMap
    craft.setShadowCasting(true)
    expect(onModelBuilt).toHaveBeenCalledTimes(1)
    expect(craft.subMeshes.some((m) => m.castShadow)).toBe(true)

    // Orbit toggle & journey highlight
    craft.toggleOrbit(false)
    expect(craft.orbitLine?.visible).toBe(false)
    craft.toggleOrbit(true)
    expect(craft.orbitLine?.visible).toBe(true)
    craft.setJourneyHighlight(true)
    expect(craft.journeyHighlight).toBe(true)
    craft.setJourneyHighlight(false)
    expect(craft.journeyHighlight).toBe(false)

    // Angle & journey override helpers
    const angle = craft.computeAngleAtDate(Date.UTC(2005, 0, 1))
    expect(angle).toBeGreaterThanOrEqual(0)
    expect(angle).toBeLessThan(Math.PI * 2)
    craft.setJourneyOrbitalOverride(1.25, 0.5)
    expect(craft.journeyAngleOverride).toBe(1.25)
    expect(craft.journeyLaunchAscent).toBe(0.5)

    // Visibility & LOD toggles
    craft.setSpacecraftVisible(false)
    expect(craft.mesh.visible).toBe(false)
    craft.updateLOD(new THREE.Vector3(0, 0, 10), false)
    expect(craft.mesh.visible).toBe(false)
    craft.setSpacecraftVisible(true)
    craft.updateLOD(new THREE.Vector3(0, 0, 10), false)
    expect(craft.mesh.visible).toBe(true)

    // Rebuild orbit for realistic scale & idempotent disposal
    craft.rebuildOrbit(true, 1.2)
    expect(craft.realisticDistances).toBe(true)
    craft.dispose()
    expect(craft.orbitLine).toBeNull()
    expect(craft.transitLine).toBeNull()
    expect(() => craft.dispose()).not.toThrow()

    // Escaping Voyager rebuildOrbit updates escapeLine safely
    const voyager = new Spacecraft(
      {
        name: 'Voyager 1',
        distance: 150,
        period: 0,
        escaping: true,
        launchDate: '1977-09-05T12:56:00Z',
        color: 0xffffff,
      },
      parentGroup,
      { lazyModel: true },
    )
    voyager.orbitGroup.position.set(220, 40, -180)
    voyager.rebuildOrbit(true, 1.0)
    expect(voyager.escapeLine).not.toBeNull()
    voyager.dispose()
    envMap.dispose()
  })
})
