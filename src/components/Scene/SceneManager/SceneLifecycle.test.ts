import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { PreferencesManager } from '../../../store'
import type { LineBatcher } from '../../../utils/rendering/line-batcher'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import {
  createInitialRuntimeState,
  disposeSceneManager,
  finalizeSceneEphemerisSync,
  initializeSceneManager,
  type SceneLifecycleHost,
  setSceneSimDate,
  syncSceneEphemeris,
  syncSceneEphemerisAtVisualDate,
} from './SceneLifecycle'
import type { SpacecraftJourneyState } from './SceneTypes'

function createMockLifecycleHost(): SceneLifecycleHost {
  const planet = {
    data: { name: 'Earth', radius: 1, distance: 130 },
    mesh: new THREE.Mesh(),
    orbitGroup: new THREE.Group(),
    moons: [],
    update: vi.fn(),
    clearTrail: vi.fn(),
    refreshLabel: vi.fn(),
    dispose: vi.fn(),
  } as unknown as CelestialBody

  const sc = {
    data: { name: 'Voyager 1', targetBody: 'Earth' },
    mesh: new THREE.Mesh(),
    baseGroup: new THREE.Group(),
    update: vi.fn(),
    setFocusedPreview: vi.fn(),
    setSpacecraftVisible: vi.fn(),
    setJourneyHighlight: vi.fn(),
    setJourneyOrbitalOverride: vi.fn(),
    dispose: vi.fn(),
  } as unknown as Spacecraft

  let outputPass = { dispose: vi.fn() } as unknown as OutputPass

  const host = {
    container: document.createElement('div'),
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, 1.5, 0.01, 10000),
    renderer: {
      domElement: document.createElement('canvas'),
      shadowMap: { enabled: true, needsUpdate: false },
      dispose: vi.fn(),
    } as unknown as THREE.WebGLRenderer,
    composer: { dispose: vi.fn() } as unknown as EffectComposer,
    bloomPass: { enabled: true, dispose: vi.fn() } as unknown as UnrealBloomPass,
    controls: {
      target: new THREE.Vector3(),
      enabled: true,
      update: vi.fn(),
      dispose: vi.fn(),
    } as unknown as OrbitControls,
    lineBatcher: {
      invalidateDynamic: vi.fn(),
      sync: vi.fn(),
      dispose: vi.fn(),
    } as unknown as LineBatcher,
    starMeshes: [],
    constellationManager: {
      createConstellations: vi.fn(),
      toggleVisibility: vi.fn(() => true),
      dispose: vi.fn(),
      isVisible: true,
      constellationMeshes: [],
    } as unknown as ConstellationManager,
    asteroidBelt: null,
    kuiperBelt: null,
    habitableZoneMesh: null,
    eclipticGridMesh: null,
    ambientLight: new THREE.AmbientLight(),
    pointLight: new THREE.PointLight(),
    measureMode: false,
    measureLine: null,
    measureLabel: null,
    currentMeasureDistance: null,
    simDate: new Date(Date.UTC(2026, 0, 1)),
    baseDate: new Date(Date.UTC(2000, 0, 1, 12, 0, 0)),
    realisticDistances: false,
    realisticLighting: false,
    realSizeRatio: 1,
    tourMode: false,
    showOrbits: true,
    showMoons: true,
    showComets: true,
    showSpacecrafts: true,
    showMeteors: false,
    showTrails: false,
    showAsteroids: true,
    showKuiperBelt: true,
    showDwarfPlanets: true,
    showHabitableZone: false,
    showEclipticGrid: false,
    showConstellations: false,
    showAxes: false,
    focusedBody: null,
    surfaceViewBody: null,
    focusedStar: null,
    focusedConstellation: null,
    constellationDistance: 20000,
    previousBodyPosition: null,
    cameraTransition: null,
    spacecraftJourney: null,
    planets: [planet],
    comets: [] as Comet[],
    spacecrafts: [sc],
    setOutputPass: vi.fn((pass: OutputPass) => {
      outputPass = pass
    }),
    getOutputPass: vi.fn(() => outputPass),
    markRenderDirty: vi.fn(),
    getSimTimePassed: vi.fn(() => 100),
    stopSpacecraftJourney: vi.fn(),
    clearSpacecraftFocusedPreviews: vi.fn(),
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
    toggleConstellations: vi.fn(() => true),
    focusOnBody: vi.fn(),
    updateZoomLimits: vi.fn(),
    updateRealisticSizes: vi.fn(),
    refreshAllLODs: vi.fn(),
    syncBelts: vi.fn(),
    syncEphemeris: vi.fn(),
    applyTraceVisibility: vi.fn(),
    createPlanets: vi.fn(),
    createComets: vi.fn(),
    createSpacecrafts: vi.fn(),
    createMeasureTools: vi.fn(),
    updateMeasurement: vi.fn(),
    onWindowResize: vi.fn(),
    finalizeEphemerisSync: vi.fn(),
  } as unknown as SceneLifecycleHost

  return host
}

describe('SceneLifecycle', () => {
  beforeEach(() => {
    PreferencesManager.reset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    i18n.setLanguage('en')
  })

  it('creates clean initial runtime state with expected defaults', () => {
    const rt = createInitialRuntimeState(null)
    expect(rt.disposed).toBe(false)
    expect(rt.orientationResizeTimer).toBeNull()
    expect(rt.isInternalJourneySync).toBe(false)
    expect(Number.isNaN(rt.lastUpdatedSimTime)).toBe(true)
    expect(rt.adaptiveState.basePixelRatio).toBe(1)
    expect(rt.surfaceLookState.surfacePitch).toBeCloseTo(0.22, 5)
  })

  it('initializes scene, debounces orientationchange resize, and cancels pending timer on dispose', async () => {
    const host = createMockLifecycleHost()
    host.measureMode = true
    host.measureLabel = new THREE.Sprite()
    host.measureLabel.userData.lastText = 'cached'
    const rt = createInitialRuntimeState(null)

    let resolveFonts!: () => void
    const fontsReady = new Promise<void>((res) => {
      resolveFonts = res
    })
    const origFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
    Object.defineProperty(document, 'fonts', {
      value: { ready: fontsReady },
      configurable: true,
    })

    try {
      initializeSceneManager(host, rt)
      expect(host.createPlanets).toHaveBeenCalled()
      expect(host.createComets).toHaveBeenCalled()
      expect(host.createSpacecrafts).toHaveBeenCalled()
      expect(host.createMeasureTools).toHaveBeenCalled()
      expect(host.syncEphemeris).toHaveBeenCalled()

      // Debounced orientationchange coalesces rapid events
      window.dispatchEvent(new Event('orientationchange'))
      vi.advanceTimersByTime(100)
      window.dispatchEvent(new Event('orientationchange'))
      vi.advanceTimersByTime(100)
      expect(host.onWindowResize).not.toHaveBeenCalled()
      vi.advanceTimersByTime(60)
      expect(host.onWindowResize).toHaveBeenCalledTimes(1)

      // Language change clears measurement cache and refreshes labels
      rt.measureCache.lastMeasureRoundedAU = 1.5
      i18n.setLanguage('de')
      expect(Number.isNaN(rt.measureCache.lastMeasureRoundedAU)).toBe(true)
      expect(host.measureLabel!.userData.lastText).toBeNull()
      expect(host.updateMeasurement).toHaveBeenCalled()
      expect(host.planets[0].refreshLabel).toHaveBeenCalledTimes(1)

      // Schedule another orientationchange then dispose before timer fires
      window.dispatchEvent(new Event('orientationchange'))
      expect(rt.orientationResizeTimer).not.toBeNull()

      const journeySc = host.spacecrafts[0]
      host.spacecraftJourney = { spacecraft: journeySc } as unknown as SpacecraftJourneyState
      disposeSceneManager(host, rt)
      expect(rt.disposed).toBe(true)
      expect(rt.orientationResizeTimer).toBeNull()
      expect(journeySc.setJourneyHighlight).toHaveBeenCalledWith(false)
      expect(journeySc.setJourneyOrbitalOverride).toHaveBeenCalledWith(null, null)

      vi.advanceTimersByTime(300)
      expect(host.onWindowResize).toHaveBeenCalledTimes(1)

      // Resolving document.fonts.ready after dispose must not refresh disposed planets
      resolveFonts()
      await Promise.resolve()
      expect(host.planets.length).toBe(0)
    } finally {
      if (origFonts) {
        Object.defineProperty(document, 'fonts', origFonts)
      } else {
        delete (document as unknown as { fonts?: unknown }).fonts
      }
    }
  })

  it('refreshes planet labels when document.fonts.ready resolves while active', async () => {
    const host = createMockLifecycleHost()
    const rt = createInitialRuntimeState(null)
    const origFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
    Object.defineProperty(document, 'fonts', {
      value: { ready: Promise.resolve() },
      configurable: true,
    })

    try {
      initializeSceneManager(host, rt)
      await Promise.resolve()
      expect(host.planets[0].refreshLabel).toHaveBeenCalled()
      disposeSceneManager(host, rt)
    } finally {
      if (origFonts) {
        Object.defineProperty(document, 'fonts', origFonts)
      } else {
        delete (document as unknown as { fonts?: unknown }).fonts
      }
    }
  })

  it('finalizes ephemeris sync, updates date while clearing trails, and syncs at visual date', () => {
    const host = createMockLifecycleHost()
    const rt = createInitialRuntimeState(null)
    host.measureMode = true
    rt.shadowState.lastShadowSimTime = 50

    finalizeSceneEphemerisSync(host, rt)
    expect(host.refreshAllLODs).toHaveBeenCalled()
    expect(host.lineBatcher!.invalidateDynamic).toHaveBeenCalled()
    expect(host.lineBatcher!.sync).toHaveBeenCalled()
    expect(Number.isNaN(rt.shadowState.lastShadowSimTime)).toBe(true)
    expect(host.renderer.shadowMap.needsUpdate).toBe(true)
    expect(host.updateMeasurement).toHaveBeenCalled()

    // setSceneSimDate stops active journey if not internal sync, clears trails, and updates date
    host.spacecraftJourney = {
      spacecraft: host.spacecrafts[0],
    } as unknown as SpacecraftJourneyState
    const targetDate = new Date(Date.UTC(2030, 5, 15))
    setSceneSimDate(host, rt, targetDate)
    expect(host.stopSpacecraftJourney).toHaveBeenCalledWith(false)
    expect(host.planets[0].clearTrail).toHaveBeenCalled()
    expect(host.spacecrafts[0].setFocusedPreview).toHaveBeenCalledWith(false)
    expect(host.simDate.getTime()).toBe(targetDate.getTime())
    expect(host.syncEphemeris).toHaveBeenCalledWith(false)
    expect(host.finalizeEphemerisSync).toHaveBeenCalled()

    // syncSceneEphemeris updates bodies and finalizes when requested
    syncSceneEphemeris(host, rt, true)
    expect(host.planets[0].update).toHaveBeenCalledWith(0, 100, 0, true)
    expect(host.finalizeEphemerisSync).toHaveBeenCalledTimes(2)

    // syncSceneEphemerisAtVisualDate passes computed visual simTime
    const visualMs = host.baseDate.getTime() + 365.25 * 86_400_000
    syncSceneEphemerisAtVisualDate(host, rt, visualMs)
    expect(host.planets[0].update).toHaveBeenLastCalledWith(
      0,
      expect.closeTo(4 * Math.PI, 4),
      0,
      true,
    )
  })
})
