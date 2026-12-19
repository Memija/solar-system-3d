import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftJourneyState } from '../SceneTypes'
import type { CameraControllerHost } from './SceneCameraController'
import {
  getClosestBodyRadiusAt,
  getConstellationZoomLimits,
  STAR_ZOOM_LIMITS,
  updateCameraZoomLimits,
} from './SceneZoomLimits'

function createZoomHost(): CameraControllerHost {
  const sunMesh = new THREE.Mesh()
  const sun = {
    data: { name: 'Sun', radius: 25 },
    mesh: sunMesh,
    tiltGroup: new THREE.Group(),
    moons: [],
  } as unknown as CelestialBody

  const moonMesh = new THREE.Mesh()
  moonMesh.position.set(135, 0, 0)
  const moon = {
    data: { name: 'Moon', radius: 0.27 },
    isMoon: true,
    mesh: moonMesh,
    tiltGroup: new THREE.Group(),
    moons: [],
  } as unknown as CelestialBody

  const earthMesh = new THREE.Mesh()
  earthMesh.position.set(130, 0, 0)
  const earthTilt = new THREE.Group()
  earthTilt.scale.setScalar(2)
  const earth = {
    data: { name: 'Earth', radius: 2 },
    mesh: earthMesh,
    tiltGroup: earthTilt,
    moons: [moon],
  } as unknown as CelestialBody

  const comet = {
    data: { name: "Halley's Comet", radius: 0.2 },
    mesh: new THREE.Mesh(),
    tailParticles: new THREE.Points(),
  } as unknown as Comet

  const sc = {
    data: { name: 'ISS', targetBody: 'Earth' },
    mesh: new THREE.Mesh(),
    getVisualRadius: () => 0.08,
  } as unknown as Spacecraft

  return {
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.001, 100000),
    controls: {
      target: new THREE.Vector3(),
      minDistance: 1,
      maxDistance: 5000,
    } as unknown as OrbitControls,
    planets: [sun, earth],
    comets: [comet],
    spacecrafts: [sc],
    realisticDistances: false,
    focusedBody: null,
    focusedStar: null,
    focusedConstellation: null,
    constellationDistance: 5000,
    cameraTransition: null,
    spacecraftJourney: null,
  } as unknown as CameraControllerHost
}

describe('SceneZoomLimits', () => {
  it('computes closest body radius across planets, scaled tiltGroups, nested moons, and distant fallbacks', () => {
    const host = createZoomHost()

    // Near Earth (radius 2 * scale 2 = 4)
    expect(getClosestBodyRadiusAt(host.planets, new THREE.Vector3(130.5, 0, 0))).toBe(4)

    // Near Moon (radius 0.27 * scale 1 = 0.27)
    expect(getClosestBodyRadiusAt(host.planets, new THREE.Vector3(135.1, 0, 0))).toBeCloseTo(
      0.27,
      5,
    )

    // Far from all bodies (distance^2 >= 10000) returns 0
    expect(getClosestBodyRadiusAt(host.planets, new THREE.Vector3(5000, 0, 0))).toBe(0)

    // Safely handles bodies without mesh, tiltGroup, radius, or moons array
    const bareBody = { data: {}, mesh: new THREE.Mesh() } as unknown as CelestialBody
    const noMeshBody = { data: { radius: 5 } } as unknown as CelestialBody
    expect(getClosestBodyRadiusAt([bareBody, noMeshBody], new THREE.Vector3(0, 0, 0))).toBe(0)
  })

  it('sets limits for null controls, active transitions/journeys, constellations, and stars', () => {
    const host = createZoomHost()

    // Null controls guard
    expect(() =>
      updateCameraZoomLimits({ ...host, controls: null as unknown as OrbitControls }),
    ).not.toThrow()

    // Active transition
    host.cameraTransition = {
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      endTarget: new THREE.Vector3(),
      progress: 0.2,
      duration: 1.2,
    }
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(0.0005)
    expect(host.controls.maxDistance).toBe(100000)
    host.cameraTransition = null

    // Incomplete spacecraft journey uses wide limits, completed journey falls through to focused body
    host.spacecraftJourney = { isComplete: false } as unknown as SpacecraftJourneyState
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(100000)
    host.spacecraftJourney = null

    // Constellation limits (both floor clamp and scaled)
    expect(getConstellationZoomLimits(500)).toEqual({ min: 100, max: 100000 })
    expect(getConstellationZoomLimits(50000)).toEqual({ min: 5000, max: 150000 })
    host.focusedConstellation = 'Orion'
    host.constellationDistance = 5000
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(500)
    expect(host.controls.maxDistance).toBe(100000)
    host.focusedConstellation = null

    // Star limits
    host.focusedStar = new THREE.Mesh()
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(STAR_ZOOM_LIMITS.min)
    expect(host.controls.maxDistance).toBe(STAR_ZOOM_LIMITS.max)
  })

  it('sets target-specific limits for Sun, comet, spacecraft, moon, and planet in both schematic and realistic modes', () => {
    const host = createZoomHost()
    const [sun, earth] = host.planets
    const moon = earth.moons[0]
    const comet = host.comets[0]
    const sc = host.spacecrafts[0]

    // Schematic mode
    host.focusedBody = sun
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(5000)

    host.focusedBody = comet
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(1000)

    host.focusedBody = sc
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(600)

    host.focusedBody = moon
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(800)

    host.focusedBody = earth
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(1800)

    // Realistic distances mode (including fallback nearPlane when camera is undefined)
    host.realisticDistances = true
    host.camera = undefined as unknown as THREE.PerspectiveCamera

    host.focusedBody = sun
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(25000)

    host.focusedBody = comet
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(4000)

    host.focusedBody = sc
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(2500)

    host.focusedBody = moon
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(3000)

    host.focusedBody = earth
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(8000)
  })

  it('sets free-camera overview limits near the Sun, near outer planets, and when Sun is absent', () => {
    const host = createZoomHost()

    // Near Sun in schematic vs realistic
    host.controls.target.set(0, 0, 0)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBeCloseTo(25 * 1.25, 5)
    expect(host.controls.maxDistance).toBe(5000)

    host.realisticDistances = true
    host.planets[0].tiltGroup.scale.setScalar(0.1)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBeCloseTo(2.5 * 1.25, 5)
    expect(host.controls.maxDistance).toBe(25000)

    // Far from Sun near Earth
    host.controls.target.set(130.5, 0, 0)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBeCloseTo(4 * 1.25, 5)

    // Far in deep space (no nearby body) -> uses freeFloor
    host.realisticDistances = false
    host.controls.target.set(5000, 0, 0)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(1.0)

    // Fallback when Sun is missing from planets array
    host.planets = []
    host.controls.target.set(0, 0, 0)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBeCloseTo(25 * 1.25, 5)
  })
})
