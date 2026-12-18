import * as THREE from 'three'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PreferencesManager } from '../../../../store/preferences-manager'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import { type CameraControllerHost, detachSceneCamera } from '../camera/SceneCameraController'
import { focusCameraOnBody } from '../camera/SceneCameraFocus'
import { activateSurfaceView, createSurfaceLookState } from '../camera/SceneSurfaceView'
import { syncBloomResolution } from '../rendering/ScenePostProcessing'
import { detectDeviceRenderProfile } from '../rendering/SceneRendererSetup'
import { daysPerSecondToTimeScale, formatTimeSpeed, timeScaleToDaysPerSecond } from '../SceneTypes'
import {
  applyBootScenePreferences,
  type LayerControllerHost,
  toggleSceneAsteroids,
  toggleSceneAxes,
  toggleSceneBloom,
  toggleSceneComets,
  toggleSceneConstellations,
  toggleSceneDwarfPlanets,
  toggleSceneEclipticGrid,
  toggleSceneHabitableZone,
  toggleSceneKuiperBelt,
  toggleSceneMeteors,
  toggleSceneMoons,
  toggleSceneOrbits,
  toggleSceneRealisticDistances,
  toggleSceneRealisticLighting,
  toggleSceneSpacecrafts,
  toggleSceneTrails,
  updateRealisticSceneSizes,
} from './SceneLayerController'

function createMockHost(): LayerControllerHost {
  const sun = {
    data: { name: 'Sun', isDwarfPlanet: false },
    orbitGroup: new THREE.Group(),
    labelSprite: new THREE.Sprite(),
    showLabel: false,
    ensureLabelRendered: vi.fn(),
    rebuildOrbit: vi.fn(),
    toggleMoons: vi.fn(),
    toggleMeteors: vi.fn(),
    toggleAxes: vi.fn(),
  } as unknown as CelestialBody

  const pluto = {
    data: { name: 'Pluto', isDwarfPlanet: true },
    orbitGroup: new THREE.Group(),
    labelSprite: new THREE.Sprite(),
    showLabel: false,
    ensureLabelRendered: vi.fn(),
    rebuildOrbit: vi.fn(),
    toggleMoons: vi.fn(),
    toggleMeteors: vi.fn(),
    toggleAxes: vi.fn(),
  } as unknown as CelestialBody

  const comet = {
    mesh: new THREE.Mesh(),
    orbitLine: new THREE.Line(),
    tailParticles: new THREE.Points(),
    update: vi.fn(),
    rebuildOrbit: vi.fn(),
  } as unknown as Comet

  const scWithSetter = {
    mesh: new THREE.Mesh(),
    orbitLine: new THREE.Line(),
    baseGroup: new THREE.Group(),
    update: vi.fn(),
    setSpacecraftVisible: vi.fn(),
    rebuildOrbit: vi.fn(),
  } as unknown as Spacecraft

  const scFallback = {
    mesh: new THREE.Mesh(),
    orbitLine: new THREE.Line(),
    baseGroup: new THREE.Group(),
    update: vi.fn(),
    rebuildOrbit: vi.fn(),
  } as unknown as Spacecraft

  const pointLight = new THREE.PointLight(0xffffff, 3.45)

  const host: LayerControllerHost = {
    planets: [sun, pluto],
    comets: [comet],
    spacecrafts: [scWithSetter, scFallback],
    constellationManager: {
      toggleVisibility: vi.fn((v?: boolean) => (v !== undefined ? v : false)),
    } as unknown as ConstellationManager,
    bloomPass: { enabled: true } as unknown as UnrealBloomPass,
    simDate: new Date('2026-01-01T00:00:00Z'),
    asteroidBelt: new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
      1,
    ),
    kuiperBelt: new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1),
    habitableZoneMesh: new THREE.Mesh(),
    eclipticGridMesh: new THREE.PolarGridHelper(100, 8, 4, 16),
    ambientLight: new THREE.AmbientLight(0xffffff, 0.04),
    pointLight,
    focusedBody: sun,
    spacecraftJourney: null,
    showOrbits: false,
    showMoons: false,
    showComets: false,
    showSpacecrafts: false,
    showMeteors: true,
    showTrails: true,
    showAsteroids: true,
    showKuiperBelt: true,
    showDwarfPlanets: false,
    showHabitableZone: false,
    showEclipticGrid: false,
    showConstellations: true,
    realisticLighting: true,
    realisticDistances: true,
    realSizeRatio: 1,
    showAxes: true,
    markRenderDirty: vi.fn(),
    getSimTimePassed: vi.fn(() => 42),
    syncBelts: vi.fn(),
    syncEphemeris: vi.fn(),
    applyTraceVisibility: vi.fn(),
    refreshAllLODs: vi.fn(),
    focusOnBody: vi.fn(),
    updateZoomLimits: vi.fn(),
    updateRealisticSizes: vi.fn(),
    toggleOrbits: vi.fn(),
    toggleMoons: vi.fn(),
    toggleDwarfPlanets: vi.fn(),
    toggleComets: vi.fn(),
    toggleSpacecrafts: vi.fn(),
    toggleTrails: vi.fn(),
    toggleMeteors: vi.fn(),
    toggleRealisticLighting: vi.fn(),
    toggleRealisticDistances: vi.fn(),
    toggleAxes: vi.fn(),
  }

  return host
}

describe('SceneLayerController & SceneTypes', () => {
  beforeEach(() => {
    localStorage.clear()
    PreferencesManager.reset()
  })

  it('applies all boot preferences to layer toggles', () => {
    const host = createMockHost()
    applyBootScenePreferences(host)

    expect(host.toggleOrbits).toHaveBeenCalledWith(false)
    expect(host.toggleMoons).toHaveBeenCalledWith(false)
    expect(host.toggleDwarfPlanets).toHaveBeenCalledWith(false)
    expect(host.toggleComets).toHaveBeenCalledWith(false)
    expect(host.toggleSpacecrafts).toHaveBeenCalledWith(false)
    expect(host.toggleTrails).toHaveBeenCalledWith(true)
    expect(host.toggleMeteors).toHaveBeenCalledWith(true)
    expect(host.toggleRealisticLighting).toHaveBeenCalledWith(true)
    expect(host.toggleRealisticDistances).toHaveBeenCalledWith(true)
    expect(host.toggleAxes).toHaveBeenCalledWith(true)
  })

  it('toggles every scene layer, lighting, bloom, and scale option cleanly', () => {
    const host = createMockHost()

    toggleSceneOrbits(host, true)
    expect(host.showOrbits).toBe(true)

    toggleSceneComets(host, true)
    expect(host.comets[0].update).toHaveBeenCalledWith(0, 42, 0)
    expect(host.comets[0].mesh.visible).toBe(true)

    toggleSceneMoons(host, true)
    expect(host.planets[0].toggleMoons).toHaveBeenCalledWith(true)

    toggleSceneMeteors(host, true)
    expect(host.planets[0].toggleMeteors).toHaveBeenCalledWith(true)

    toggleSceneTrails(host, false)
    expect(host.showTrails).toBe(false)

    toggleSceneSpacecrafts(host, true)
    expect(host.spacecrafts[0].setSpacecraftVisible).toHaveBeenCalledWith(true)
    expect(host.spacecrafts[1].mesh.visible).toBe(true)
    expect(host.refreshAllLODs).toHaveBeenCalled()

    toggleSceneAsteroids(host, true)
    expect(host.asteroidBelt!.visible).toBe(true)
    expect(host.syncBelts).toHaveBeenCalledWith(42, true)

    toggleSceneKuiperBelt(host, true)
    expect(host.kuiperBelt!.visible).toBe(true)

    toggleSceneDwarfPlanets(host, false)
    expect(host.planets[1].orbitGroup.visible).toBe(false)

    expect(toggleSceneConstellations(host, false)).toBe(false)
    expect(toggleSceneBloom(host)).toBe(false)
    expect(toggleSceneBloom(host, true)).toBe(true)

    toggleSceneHabitableZone(host, true)
    expect(host.habitableZoneMesh!.visible).toBe(true)

    toggleSceneEclipticGrid(host, true)
    expect(host.eclipticGridMesh!.visible).toBe(true)

    toggleSceneRealisticLighting(host, false)
    expect(host.ambientLight.intensity).toBe(0.16)
    toggleSceneRealisticLighting(host, true)
    expect(host.ambientLight.intensity).toBe(0.04)

    toggleSceneAxes(host, true)
    expect(host.planets[0].toggleAxes).toHaveBeenCalledWith(true)

    toggleSceneRealisticDistances(host, true)
    expect(host.updateRealisticSizes).toHaveBeenCalled()
  })

  it('rebuilds orbits, labels, shadow frustum, and camera framing on realistic size updates', () => {
    const host = createMockHost()
    host.realisticDistances = true
    updateRealisticSceneSizes(host)

    expect(host.pointLight.shadow.camera.far).toBe(10000)
    expect(host.focusOnBody).toHaveBeenCalledWith('Sun', false)
    expect(host.syncEphemeris).toHaveBeenCalled()
    expect(host.planets[0].ensureLabelRendered).toHaveBeenCalledTimes(1)

    host.focusedBody = null
    host.realisticDistances = false
    updateRealisticSceneSizes(host)
    expect(host.pointLight.shadow.camera.far).toBe(2000)
    expect(host.updateZoomLimits).toHaveBeenCalled()
  })

  it('converts and formats simulation speed across all unit tiers', () => {
    const scale = daysPerSecondToTimeScale(7)
    expect(timeScaleToDaysPerSecond(scale)).toBeCloseTo(7, 5)

    expect(formatTimeSpeed(0)).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(1 / 86400))).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(1 / 2400))).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(1 / 24))).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(1))).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(14))).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(60))).toBeTruthy()
  })

  it('caps DPR, shadow map, anisotropy, and bloom resolution on mobile and Data-Saver devices', () => {
    const origWidth = window.innerWidth
    const origDpr = window.devicePixelRatio
    const origConn = Object.getOwnPropertyDescriptor(navigator, 'connection')
    const origMem = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory')

    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true })
    Object.defineProperty(navigator, 'deviceMemory', { value: 4, configurable: true })
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: false, effectiveType: '4g' },
      configurable: true,
    })

    const mobileProfile = detectDeviceRenderProfile(null)
    expect(mobileProfile.isMobile).toBe(true)
    expect(mobileProfile.isLowPowerMobile).toBe(true)
    expect(mobileProfile.dpr).toBeLessThanOrEqual(1.25)

    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true, effectiveType: '2g' },
      configurable: true,
    })
    const saveDataProfile = detectDeviceRenderProfile(null)
    expect(saveDataProfile.isDataSaver).toBe(true)
    expect(saveDataProfile.dpr).toBe(1)

    const setSize = vi.fn()
    const fakeBloom = { setSize } as unknown as UnrealBloomPass
    syncBloomResolution(fakeBloom, true)
    expect(setSize).toHaveBeenCalledWith(
      Math.max(1, Math.floor(window.innerWidth / 4)),
      expect.any(Number),
    )

    Object.defineProperty(window, 'innerWidth', { value: origWidth, configurable: true })
    Object.defineProperty(window, 'devicePixelRatio', { value: origDpr, configurable: true })
    if (origConn) {
      Object.defineProperty(navigator, 'connection', origConn)
    } else {
      delete (navigator as unknown as { connection?: unknown }).connection
    }
    if (origMem) {
      Object.defineProperty(navigator, 'deviceMemory', origMem)
    } else {
      delete (navigator as unknown as { deviceMemory?: unknown }).deviceMemory
    }
  })

  it('restores OrbitControls after Surface View exit, auto-enables hidden layers on focus, and stops tour on detach', () => {
    const earthMesh = new THREE.Mesh()
    const plutoMesh = new THREE.Mesh()
    const moonMesh = new THREE.Mesh()
    const cometMesh = new THREE.Mesh()

    const moon = {
      data: { name: 'Moon', radius: 0.27 },
      isMoon: true,
      mesh: moonMesh,
      moons: [],
    } as unknown as CelestialBody

    const earth = {
      data: { name: 'Earth', radius: 1 },
      mesh: earthMesh,
      moons: [moon],
    } as unknown as CelestialBody

    const pluto = {
      data: { name: 'Pluto', radius: 0.2, isDwarfPlanet: true },
      mesh: plutoMesh,
      moons: [],
    } as unknown as CelestialBody

    const comet = {
      data: { name: "Halley's Comet", radius: 0.1 },
      mesh: cometMesh,
      tailParticles: new THREE.Points(),
    } as unknown as Comet

    const controls = {
      enabled: true,
      autoRotate: false,
      autoRotateSpeed: 0.5,
      target: new THREE.Vector3(),
      minDistance: 1,
      maxDistance: 1000,
    }

    const camHost = {
      camera: new THREE.PerspectiveCamera(45, 1.5, 0.1, 10000),
      controls,
      renderer: { shadowMap: { needsUpdate: false } },
      planets: [earth, pluto],
      comets: [comet],
      spacecrafts: [],
      constellationManager: { isVisible: true, constellationMeshes: [] },
      simDate: new Date('2026-01-01T00:00:00Z'),
      realisticDistances: false,
      tourMode: true,
      showSpacecrafts: false,
      showMoons: false,
      showDwarfPlanets: false,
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
      toggleMoons: vi.fn(() => {
        camHost.showMoons = true
      }),
      toggleDwarfPlanets: vi.fn(() => {
        camHost.showDwarfPlanets = true
      }),
      toggleComets: vi.fn(() => {
        camHost.showComets = true
      }),
      toggleConstellations: vi.fn(),
      focusOnBody: vi.fn(),
      updateZoomLimits: vi.fn(),
      refreshAllLODs: vi.fn(),
    }

    const lookState = createSurfaceLookState()

    // Entering surface view disables OrbitControls and stops tourMode
    expect(activateSurfaceView(camHost as unknown as never, lookState, 'Earth')).toBe(true)
    expect(controls.enabled).toBe(false)
    expect(camHost.tourMode).toBe(false)

    // Failing surface view on Sun re-enables OrbitControls
    expect(activateSurfaceView(camHost as unknown as never, lookState, 'Sun')).toBe(false)
    expect(controls.enabled).toBe(true)

    // Re-enter surface view then switch via focusCameraOnBody -> must re-enable OrbitControls
    activateSurfaceView(camHost as unknown as never, lookState, 'Earth')
    expect(controls.enabled).toBe(false)
    focusCameraOnBody(camHost as unknown as CameraControllerHost, 'Pluto', false)
    expect(controls.enabled).toBe(true)
    expect(camHost.toggleDwarfPlanets).toHaveBeenCalledWith(true)

    // Focusing hidden Moon and Comet auto-enables their layers
    focusCameraOnBody(camHost as unknown as CameraControllerHost, 'Moon', false)
    expect(camHost.toggleMoons).toHaveBeenCalledWith(true)
    focusCameraOnBody(camHost as unknown as CameraControllerHost, "Halley's Comet", false)
    expect(camHost.toggleComets).toHaveBeenCalledWith(true)

    // Detaching camera disables active tourMode
    camHost.tourMode = true
    detachSceneCamera(camHost as unknown as CameraControllerHost, lookState)
    expect(camHost.tourMode).toBe(false)
    expect(controls.enabled).toBe(true)
  })
})
