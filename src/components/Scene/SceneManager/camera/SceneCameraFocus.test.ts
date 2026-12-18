import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftJourneyState } from '../SceneTypes'
import type { CameraControllerHost } from './SceneCameraController'
import {
  focusCameraOnBody,
  focusCameraOnConstellation,
  focusCameraOnStar,
  updateCameraZoomLimits,
} from './SceneCameraFocus'
import { getClosestBodyRadiusAt } from './SceneZoomLimits'

function createFocusHost(): CameraControllerHost {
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

  const saturnMesh = new THREE.Mesh()
  saturnMesh.position.set(300, 0, 0)
  const saturn = {
    data: { name: 'Saturn', radius: 9, rings: { innerRadius: 11, outerRadius: 21 } },
    mesh: saturnMesh,
    tiltGroup: new THREE.Group(),
    moons: [],
  } as unknown as CelestialBody

  const earthMesh = new THREE.Mesh()
  earthMesh.position.set(130, 0, 0)
  const earth = {
    data: { name: 'Earth', radius: 2 },
    mesh: earthMesh,
    tiltGroup: new THREE.Group(),
    moons: [moon],
  } as unknown as CelestialBody

  const cometMesh = new THREE.Mesh()
  cometMesh.position.set(200, 10, 0)
  const comet = {
    data: { name: "Halley's Comet", radius: 0.2 },
    mesh: cometMesh,
    tailParticles: new THREE.Points(),
  } as unknown as Comet

  const scMesh = new THREE.Mesh()
  scMesh.position.set(135.5, 0, 0)
  const sc = {
    data: { name: 'Apollo 11', targetBody: 'Moon' },
    mesh: scMesh,
    parentCelestialBody: moon,
    launchTimestamp: Date.UTC(1969, 6, 16),
    endTimestamp: Date.UTC(1969, 6, 24),
    getVisualRadius: () => 0.08,
    ensureModelBuilt: vi.fn(),
    ensureTransformUpToDate: vi.fn(),
    setFocusedPreview: vi.fn(),
    setShadowCasting: vi.fn(),
    update: vi.fn(),
  } as unknown as Spacecraft

  const constellationGroup = new THREE.Group()
  constellationGroup.userData.name = 'Orion'
  const ptsGeom = new THREE.BufferGeometry()
  ptsGeom.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([10, 20, 30, 20, 30, 40]), 3),
  )
  constellationGroup.add(new THREE.Points(ptsGeom))

  return {
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.001, 100000),
    controls: {
      target: new THREE.Vector3(),
      enabled: true,
      autoRotate: false,
      autoRotateSpeed: 0.5,
      minDistance: 1,
      maxDistance: 5000,
    } as unknown as OrbitControls,
    renderer: { shadowMap: { needsUpdate: false } } as unknown as THREE.WebGLRenderer,
    planets: [sun, earth, saturn],
    comets: [comet],
    spacecrafts: [sc],
    constellationManager: {
      isVisible: false,
      constellationMeshes: [constellationGroup],
    } as unknown as ConstellationManager,
    simDate: new Date(Date.UTC(1969, 6, 20)),
    realisticDistances: false,
    tourMode: false,
    showSpacecrafts: false,
    showMoons: false,
    showDwarfPlanets: true,
    showComets: false,
    focusedBody: null,
    surfaceViewBody: null,
    focusedStar: null,
    focusedConstellation: null,
    constellationDistance: 20000,
    previousBodyPosition: null,
    cameraTransition: null,
    spacecraftJourney: null,
    markRenderDirty: vi.fn(),
    getSimTimePassed: vi.fn(() => 0),
    stopSpacecraftJourney: vi.fn(),
    clearSpacecraftFocusedPreviews: vi.fn(),
    toggleSpacecrafts: vi.fn(),
    toggleMoons: vi.fn(),
    toggleDwarfPlanets: vi.fn(),
    toggleComets: vi.fn(),
    toggleConstellations: vi.fn(() => true),
    focusOnBody: vi.fn(),
    updateZoomLimits: vi.fn(),
    refreshAllLODs: vi.fn(),
  }
}

describe('SceneCameraFocus & SceneZoomLimits', () => {
  it('focuses spacecraft within mission window and falls back to parent body outside mission window', () => {
    const host = createFocusHost()
    host.spacecraftJourney = { spacecraftName: 'Voyager 1' } as unknown as SpacecraftJourneyState

    // Inside mission window -> enables spacecraft & moon layers, builds model, starts transition
    focusCameraOnBody(host, 'Apollo 11', true)
    expect(host.stopSpacecraftJourney).toHaveBeenCalledWith(true)
    expect(host.toggleSpacecrafts).toHaveBeenCalledWith(true)
    expect(host.toggleMoons).toHaveBeenCalledWith(true)
    expect(host.spacecrafts[0].ensureModelBuilt).toHaveBeenCalled()
    expect(host.spacecrafts[0].setShadowCasting).toHaveBeenCalledWith(true)
    expect(host.cameraTransition).not.toBeNull()

    // Outside mission window -> redirects focus to parent body without materializing spacecraft
    host.simDate = new Date(Date.UTC(2026, 0, 1))
    focusCameraOnBody(host, 'Apollo 11', false)
    expect(host.spacecrafts[0].setFocusedPreview).toHaveBeenCalledWith(false)
    expect(host.focusOnBody).toHaveBeenCalledWith('Moon', false)

    // Unknown body is a safe no-op
    host.focusedBody = null
    focusCameraOnBody(host, 'DoesNotExist', true)
    expect(host.focusedBody).toBeNull()
  })

  it('applies wider framing for ringed planets, comets, and portrait aspect ratios, and focuses stars & constellations', () => {
    const host = createFocusHost()

    focusCameraOnBody(host, 'Saturn', false)
    const saturnDist = host.camera.position.distanceTo(host.planets[2].mesh!.position)
    expect(saturnDist).toBeGreaterThan(9 * 5.6)

    focusCameraOnBody(host, "Halley's Comet", false)
    const cometDist = host.camera.position.distanceTo(host.comets[0].mesh.position)
    expect(cometDist).toBeGreaterThanOrEqual(40)

    // Focus star immediately (smooth=false) and smoothly
    const star = new THREE.Mesh()
    star.position.set(0, 0, 50000)
    host.spacecraftJourney = { spacecraftName: 'ISS' } as unknown as SpacecraftJourneyState
    focusCameraOnStar(host, star, false)
    expect(host.stopSpacecraftJourney).toHaveBeenCalled()
    expect(host.cameraTransition).toBeNull()
    expect(host.focusedStar).toBe(star)

    // Focus constellation (missing -> no-op; found -> enables constellations and pushes off origin if close)
    focusCameraOnConstellation(host, 'MissingConstellation', false)
    expect(host.focusedConstellation).toBeNull()

    focusCameraOnConstellation(host, 'Orion', false)
    expect(host.toggleConstellations).toHaveBeenCalledWith(true)
    expect(host.focusedConstellation).toBe('Orion')
    expect(host.cameraTransition).toBeNull()
  })

  it('computes zoom limits across transitions, constellations, stars, targets, and free camera', () => {
    const host = createFocusHost()

    // Null controls guard
    updateCameraZoomLimits({ ...host, controls: null as unknown as OrbitControls })

    // Transition/journey wide limits
    host.cameraTransition = {
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      endTarget: new THREE.Vector3(),
      progress: 0.2,
      duration: 1,
    }
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(0.0005)
    expect(host.controls.maxDistance).toBe(100000)
    host.cameraTransition = null

    // Constellation & star
    host.focusedConstellation = 'Orion'
    host.constellationDistance = 5000
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(500)
    host.focusedConstellation = null

    host.focusedStar = new THREE.Mesh()
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBe(200)
    host.focusedStar = null

    // Focused body branches: comet, spacecraft, moon, planet (realistic & schematic)
    host.focusedBody = host.comets[0]
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(1000)

    host.focusedBody = host.spacecrafts[0]
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(600)

    host.focusedBody = host.planets[1].moons[0]
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(800)

    host.realisticDistances = true
    host.focusedBody = host.planets[1]
    updateCameraZoomLimits(host)
    expect(host.controls.maxDistance).toBe(8000)

    // Free camera near a planet far from the Sun uses getClosestBodyRadiusAt
    host.focusedBody = null
    host.controls.target.set(131, 0, 0)
    expect(getClosestBodyRadiusAt(host.planets, host.controls.target)).toBe(2)
    updateCameraZoomLimits(host)
    expect(host.controls.minDistance).toBeCloseTo(2.5, 5)
    expect(host.controls.maxDistance).toBe(25000)
  })
})
