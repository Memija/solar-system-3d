import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import {
  clearSpacecraftFocusedPreviews,
  createSceneSpacecrafts,
  findCelestialBodyByName,
  findSceneTargetByName,
  getSpacecraftFallbackName,
  getSpacecraftParentBody,
  getTargetVisualMetrics,
  isUnlaunchedSpacecraft,
  preloadTargetTextures,
  resolveTargetWorldPosition,
} from './SceneBodyLookup'

describe('SceneBodyLookup', () => {
  it('finds planets, nested moons, comets, and spacecraft by name', () => {
    const moon = { data: { name: 'Moon' }, moons: [] } as unknown as CelestialBody
    const earth = { data: { name: 'Earth' }, moons: [moon] } as unknown as CelestialBody
    const comet = { data: { name: "Halley's Comet" } } as unknown as Comet
    const sc = { data: { name: 'ISS' } } as unknown as Spacecraft

    expect(findCelestialBodyByName([earth], 'Earth')).toBe(earth)
    expect(findCelestialBodyByName([earth], 'Moon')).toBe(moon)
    expect(findCelestialBodyByName([earth], 'Unknown')).toBeUndefined()

    expect(findSceneTargetByName([earth], [comet], [sc], 'Moon')).toBe(moon)
    expect(findSceneTargetByName([earth], [comet], [sc], "Halley's Comet")).toBe(comet)
    expect(findSceneTargetByName([earth], [comet], [sc], 'ISS')).toBe(sc)
    expect(findSceneTargetByName([earth], [comet], [sc], 'Missing')).toBeUndefined()
  })

  it('preloads deferred textures for target, EarthClouds, and moons', () => {
    const loadSpy = vi
      .spyOn(TextureGenerator, 'ensureDeferredLoaded')
      .mockImplementation((name, cb) => cb?.(name))
    const markDirty = vi.fn()
    const moon = { data: { name: 'Moon' } } as unknown as CelestialBody
    const namelessMoon = { data: {} } as unknown as CelestialBody
    const earth = {
      data: { name: 'Earth' },
      moons: [moon, namelessMoon],
    } as unknown as CelestialBody

    preloadTargetTextures(earth, markDirty)

    expect(loadSpy).toHaveBeenCalledWith('Earth', markDirty)
    expect(loadSpy).toHaveBeenCalledWith('EarthClouds', markDirty)
    expect(loadSpy).toHaveBeenCalledWith('Moon', markDirty)
    expect(markDirty).toHaveBeenCalledTimes(3)
    loadSpy.mockRestore()
  })

  it('resolves spacecraft parent, fallback name, unlaunched status, and clears focused previews', () => {
    const earth = { data: { name: 'Earth' } } as unknown as CelestialBody
    const hiddenBase = new THREE.Group()
    hiddenBase.visible = false
    const visibleBase = new THREE.Group()
    visibleBase.visible = true

    const scA = {
      data: { name: 'Apollo 11', targetBody: 'Moon' },
      parentCelestialBody: earth,
      baseGroup: hiddenBase,
      isFocusedPreview: true,
      setFocusedPreview: vi.fn(),
      update: vi.fn(),
    } as unknown as Spacecraft
    const scB = {
      data: { name: 'Voyager 1' },
      baseGroup: visibleBase,
      isFocusedPreview: true,
      setFocusedPreview: vi.fn(),
      update: vi.fn(),
    } as unknown as Spacecraft

    expect(getSpacecraftParentBody(scA, [scA, scB])).toBe(earth)
    expect(getSpacecraftParentBody(earth, [scA, scB])).toBeNull()
    expect(getSpacecraftFallbackName(scA)).toBe('Earth')
    expect(getSpacecraftFallbackName(scB)).toBe('Earth')

    expect(isUnlaunchedSpacecraft(scA, [scA, scB])).toBe(true)
    expect(isUnlaunchedSpacecraft(scB, [scA, scB])).toBe(false)
    expect(isUnlaunchedSpacecraft(null, [scA, scB])).toBe(false)

    const date = new Date(Date.UTC(2026, 0, 1))
    clearSpacecraftFocusedPreviews([scA, scB], 50, date, scB)
    expect(scA.setFocusedPreview).toHaveBeenCalledWith(false)
    expect(scA.update).toHaveBeenCalledWith(0, 50, date, 0)
    expect(scB.setFocusedPreview).not.toHaveBeenCalled()
  })

  it('resolves world positions and target visual metrics across body types', () => {
    const out = new THREE.Vector3(9, 9, 9)
    resolveTargetWorldPosition(null, out)
    expect(out.length()).toBe(0)

    const mesh = new THREE.Mesh()
    mesh.position.set(10, 20, 30)
    const ensureTransform = vi.fn()
    resolveTargetWorldPosition(
      {
        mesh,
        ensureTransformUpToDate: ensureTransform,
      } as unknown as CelestialBody,
      out,
    )
    expect(ensureTransform).toHaveBeenCalled()
    expect(out).toEqual(new THREE.Vector3(10, 20, 30))

    const orbitGroup = new THREE.Group()
    orbitGroup.position.set(1, 2, 3)
    resolveTargetWorldPosition({ orbitGroup } as unknown as Comet, out)
    expect(out).toEqual(new THREE.Vector3(1, 2, 3))

    resolveTargetWorldPosition({} as unknown as Comet, out)
    expect(out.length()).toBe(0)

    // Visual metrics: spacecraft custom radius, planet with tiltGroup scale, fallback without radius
    const sc = {
      data: { name: 'ISS' },
      mesh: new THREE.Mesh(),
      getVisualRadius: () => 0.42,
    } as unknown as Spacecraft
    expect(getTargetVisualMetrics(sc, false)).toEqual({
      hasCustomVisualRadius: true,
      hasRadius: false,
      scale: 1,
      visualRadius: 0.42,
    })

    const tiltGroup = new THREE.Group()
    tiltGroup.scale.setScalar(2)
    const planet = {
      data: { name: 'Saturn', radius: 9 },
      tiltGroup,
      mesh: new THREE.Mesh(),
    } as unknown as CelestialBody
    expect(getTargetVisualMetrics(planet, false)).toEqual({
      hasCustomVisualRadius: false,
      hasRadius: true,
      scale: 2,
      visualRadius: 18,
    })

    const bareTarget = { data: { name: 'Marker' }, mesh: new THREE.Mesh() } as unknown as Comet
    expect(getTargetVisualMetrics(bareTarget, true).visualRadius).toBeCloseTo(0.0025, 6)
    expect(getTargetVisualMetrics(bareTarget, false).visualRadius).toBeCloseTo(0.5, 6)
  })

  it('creates scene spacecraft attached to host planet/moon orbitGroups and wires ephemeris position callbacks', () => {
    const scene = new THREE.Scene()
    const moonOrbitGroup = new THREE.Group()
    moonOrbitGroup.position.set(135, 0, 0)
    const moon = {
      data: { name: 'Moon', radius: 0.27 },
      isMoon: true,
      orbitGroup: moonOrbitGroup,
      moons: [],
      hasAttachedChildren: false,
      ensureTransformUpToDate: vi.fn(),
    } as unknown as CelestialBody

    const earthOrbitGroup = new THREE.Group()
    earthOrbitGroup.position.set(130, 0, 0)
    const earth = {
      data: { name: 'Earth', radius: 1 },
      isMoon: false,
      orbitGroup: earthOrbitGroup,
      moons: [moon],
      hasAttachedChildren: false,
      ensureTransformUpToDate: vi.fn(),
    } as unknown as CelestialBody

    const saturnOrbitGroup = new THREE.Group()
    saturnOrbitGroup.position.set(350, 0, 0)
    const saturn = {
      data: { name: 'Saturn', radius: 9 },
      isMoon: false,
      orbitGroup: saturnOrbitGroup,
      moons: [],
      hasAttachedChildren: false,
      ensureTransformUpToDate: vi.fn(),
    } as unknown as CelestialBody

    const getPlanetPositionAtDate = vi.fn(
      (bodyName: string, _dateMs: number, out: THREE.Vector3) => {
        if (bodyName === 'Earth') {
          out.set(130, 0, 0)
          return true
        }
        if (bodyName === 'Saturn') {
          out.set(350, 0, 0)
          return true
        }
        return false
      },
    )

    const spacecrafts = createSceneSpacecrafts({
      scene,
      planets: [earth, saturn],
      getEnvironmentMap: () => null,
      getPlanetPositionAtDate,
    })

    try {
      expect(spacecrafts.length).toBeGreaterThan(0)
      expect(earth.hasAttachedChildren).toBe(true)
      expect(moon.hasAttachedChildren).toBe(true)
      expect(saturn.hasAttachedChildren).toBe(true)

      const apollo = spacecrafts.find((s) => s.data.name.includes('Apollo 11'))!
      const cassini = spacecrafts.find((s) => s.data.name.includes('Cassini'))!
      const voyager1 = spacecrafts.find((s) => s.data.name.includes('Voyager 1'))!

      expect(apollo.parentCelestialBody).toBe(moon)
      expect(cassini.parentCelestialBody).toBe(saturn)
      expect(voyager1.parentCelestialBody).toBeUndefined()

      // Updating spacecraft exercises wired Earth/target world & date position callbacks
      apollo.update(0, 0, new Date('1969-07-18T00:00:00Z'), 0)
      cassini.update(0, 0, new Date('2000-01-01T00:00:00Z'), 0)
      voyager1.update(0, 0, new Date('2026-01-01T00:00:00Z'), 0)
      expect(earth.ensureTransformUpToDate).toHaveBeenCalled()
      expect(getPlanetPositionAtDate).toHaveBeenCalledWith(
        'Earth',
        expect.any(Number),
        expect.any(THREE.Vector3),
      )
      expect(getPlanetPositionAtDate).toHaveBeenCalledWith(
        'Saturn',
        expect.any(Number),
        expect.any(THREE.Vector3),
      )
    } finally {
      spacecrafts.forEach((sc) => sc.dispose())
    }
  })
})
