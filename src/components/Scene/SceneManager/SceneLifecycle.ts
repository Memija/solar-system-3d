import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { i18n } from '../../../i18n'
import { PreferencesManager } from '../../../store'
import {
  buildAsteroidBelt,
  buildEclipticGrid,
  buildHabitableZone,
  buildKuiperBelt,
  buildStarfield,
  type StarfieldHandle,
} from '../../../utils/rendering/belt-builder'
import type { EnvironmentMapHandle } from '../../../utils/rendering/environment-map-generator'
import { LineBatcher } from '../../../utils/rendering/line-batcher'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import {
  type BeltRotationState,
  type ShadowScheduleState,
  syncSceneEphemerisBodies,
} from './astronomy/SceneEphemeris'
import {
  adjustCameraAfterDateJump,
  type CameraControllerHost,
  capturePreJumpPositions,
  createSceneOrbitControls,
  createViewportFramingState,
  type ViewportFramingState,
} from './camera/SceneCameraController'
import {
  attachSurfaceLookControls,
  createSurfaceLookState,
  type SurfaceLookBindings,
  type SurfaceLookState,
} from './camera/SceneSurfaceView'
import {
  applyBootScenePreferences,
  type LayerControllerHost,
} from './controllers/SceneLayerController'
import {
  createMeasureCacheState,
  type MeasureCacheState,
} from './controllers/SceneMeasureController'
import { createPostProcessingPipeline } from './rendering/ScenePostProcessing'
import {
  createCameraAndRenderer,
  createSolarLights,
  detectDeviceRenderProfile,
  syncLineBatcherWithCamera,
} from './rendering/SceneRendererSetup'
import {
  type AdaptiveResolutionState,
  createAdaptiveResolutionState,
  disposeSceneResources,
} from './rendering/SceneViewportAdapter'
import {
  type BootWebGLContext,
  EARTH_YEAR_SIM_SECONDS,
  type SpacecraftJourneyState,
  YEAR_MS,
} from './SceneTypes'

export interface SceneRuntimeState {
  bootWebGL: BootWebGLContext | null
  disposed: boolean
  onResizeBound: () => void
  onOrientationChangeBound: () => void
  orientationResizeTimer: ReturnType<typeof setTimeout> | null
  surfaceLookState: SurfaceLookState
  surfaceLookBindings: SurfaceLookBindings
  starfieldHandle: StarfieldHandle | null
  envMapHandle: EnvironmentMapHandle | null
  lastFreeZoomTarget: THREE.Vector3
  isInternalJourneySync: boolean
  unregisterI18n?: () => void
  shadowState: ShadowScheduleState
  lastUpdatedSimTime: number
  lastUpdatedRealisticDistances: boolean
  measureCache: MeasureCacheState
  adaptiveState: AdaptiveResolutionState
  beltState: BeltRotationState
  idleAccumulatedTime: number
  lastRenderedCamPos: THREE.Vector3
  lastRenderedCamQuat: THREE.Quaternion
  viewportFraming: ViewportFramingState
}

export interface SceneLifecycleHost extends CameraControllerHost, LayerControllerHost {
  container: HTMLElement
  scene: THREE.Scene
  composer: EffectComposer
  bloomPass: UnrealBloomPass
  setOutputPass: (pass: OutputPass) => void
  getOutputPass: () => OutputPass
  lineBatcher: LineBatcher | null
  starMeshes: THREE.Object3D[]
  constellationManager: ConstellationManager
  asteroidBelt: THREE.InstancedMesh | null
  kuiperBelt: THREE.InstancedMesh | null
  habitableZoneMesh: THREE.Mesh | null
  eclipticGridMesh: THREE.PolarGridHelper | null
  measureMode: boolean
  measureLine: THREE.Line | null
  measureLabel: THREE.Sprite | null
  currentMeasureDistance: unknown
  baseDate: Date
  spacecraftJourney: SpacecraftJourneyState | null
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  controls: OrbitControls
  createPlanets: () => void
  createComets: () => void
  createSpacecrafts: () => void
  createMeasureTools: () => void
  updateMeasurement: () => void
  onWindowResize: () => void
  finalizeEphemerisSync: () => void
}

export function createInitialRuntimeState(bootWebGL: BootWebGLContext | null): SceneRuntimeState {
  return {
    bootWebGL,
    disposed: false,
    onResizeBound: () => {},
    onOrientationChangeBound: () => {},
    orientationResizeTimer: null,
    surfaceLookState: createSurfaceLookState(),
    surfaceLookBindings: {
      onPointerDown: () => {},
      onPointerMove: () => {},
      onPointerUp: () => {},
    },
    starfieldHandle: null,
    envMapHandle: null,
    lastFreeZoomTarget: new THREE.Vector3(Infinity, Infinity, Infinity),
    isInternalJourneySync: false,
    shadowState: { shadowFrameCounter: 0, lastShadowSimTime: NaN, lastShadowCasterMask: -1 },
    lastUpdatedSimTime: NaN,
    lastUpdatedRealisticDistances: false,
    measureCache: createMeasureCacheState(),
    adaptiveState: createAdaptiveResolutionState(),
    beltState: { lastAsteroidBeltRotY: 0, lastKuiperBeltRotY: 0 },
    idleAccumulatedTime: 0,
    lastRenderedCamPos: new THREE.Vector3(Infinity, Infinity, Infinity),
    lastRenderedCamQuat: new THREE.Quaternion(Infinity, Infinity, Infinity, Infinity),
    viewportFraming: createViewportFramingState(),
  }
}

export function initializeSceneManager(host: SceneLifecycleHost, rt: SceneRuntimeState): void {
  host.scene.background = new THREE.Color(0x02050d)

  const profile = detectDeviceRenderProfile(rt.bootWebGL)
  rt.adaptiveState.isMobileDevice = profile.isMobile
  rt.adaptiveState.basePixelRatio = profile.dpr
  rt.adaptiveState.currentPixelRatio = profile.dpr

  const { camera, renderer } = createCameraAndRenderer(host.container, rt.bootWebGL, profile)
  host.camera = camera
  host.renderer = renderer
  rt.bootWebGL = null

  const pipeline = createPostProcessingPipeline({
    scene: host.scene,
    camera: host.camera,
    renderer: host.renderer,
    dpr: profile.dpr,
    isMobile: profile.isMobile,
    isIntelD3D11: profile.isIntelD3D11,
    enableBloom: !profile.isDataSaver && PreferencesManager.get('enableBloom'),
  })
  host.composer = pipeline.composer
  host.bloomPass = pipeline.bloomPass
  host.setOutputPass(pipeline.outputPass)

  host.controls = createSceneOrbitControls(host)
  rt.surfaceLookBindings = attachSurfaceLookControls({
    domElement: host.renderer?.domElement,
    lookState: rt.surfaceLookState,
    hasSurfaceView: () => Boolean(host.surfaceViewBody),
    markRenderDirty: host.markRenderDirty,
  })

  const lights = createSolarLights(host.scene, host.renderer, host.realisticLighting, profile)
  host.ambientLight = lights.ambientLight
  host.pointLight = lights.pointLight

  // Starfield & Major Catalog Stars
  rt.starfieldHandle = buildStarfield(host.scene, host.renderer, profile.isMobile)
  host.starMeshes = rt.starfieldHandle.starMeshes

  // Constellations
  host.constellationManager.createConstellations()
  host.constellationManager.toggleVisibility(host.showConstellations)

  // Solar System Bodies & Belts
  host.createPlanets()
  host.createComets()
  host.asteroidBelt = buildAsteroidBelt(host.scene, host.showAsteroids, profile.isMobile)
  host.kuiperBelt = buildKuiperBelt(host.scene, host.showKuiperBelt, profile.isMobile)
  host.createSpacecrafts()
  host.habitableZoneMesh = buildHabitableZone(host.scene, host.showHabitableZone)
  host.eclipticGridMesh = buildEclipticGrid(host.scene, host.showEclipticGrid)

  // Merge orbit paths and motion trails into a handful of draw calls; world matrices are
  // refreshed manually once per frame in update() so the batcher sees current transforms.
  host.lineBatcher = new LineBatcher(host.scene)
  host.scene.matrixWorldAutoUpdate = false

  // Resize and orientation handling
  rt.onResizeBound = () => host.onWindowResize()
  rt.onOrientationChangeBound = () => {
    if (rt.orientationResizeTimer !== null) {
      clearTimeout(rt.orientationResizeTimer)
    }
    rt.orientationResizeTimer = setTimeout(() => {
      rt.orientationResizeTimer = null
      if (!rt.disposed) {
        host.onWindowResize()
      }
    }, 150)
  }
  window.addEventListener('resize', rt.onResizeBound)
  window.addEventListener('orientationchange', rt.onOrientationChangeBound)

  if (host.measureMode) {
    host.createMeasureTools()
  }
  host.updateZoomLimits()

  rt.unregisterI18n = i18n.onLanguageChange(() => {
    rt.measureCache.lastMeasureRoundedAU = NaN
    host.currentMeasureDistance = null
    if (host.measureLabel) {
      host.measureLabel.userData.lastText = null
    }
    if (host.measureMode) {
      host.updateMeasurement()
    }
    host.planets.forEach((p) => p.refreshLabel?.())
  })

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready
      .then(() => {
        if (!rt.disposed) {
          host.planets.forEach((p) => p.refreshLabel?.())
        }
      })
      .catch(() => {})
  }

  // Apply all persisted layer & rendering preferences on boot so 3D scene matches UI toggles
  applyBootScenePreferences(host)
  host.syncEphemeris()
}

export function finalizeSceneEphemerisSync(host: SceneLifecycleHost, rt: SceneRuntimeState): void {
  host.refreshAllLODs()
  host.scene.updateMatrixWorld?.(true)
  if (host.lineBatcher) {
    host.lineBatcher.invalidateDynamic?.()
    syncLineBatcherWithCamera(host.lineBatcher, host.camera, host.controls)
  }
  rt.shadowState.lastShadowSimTime = NaN
  host.markRenderDirty()
  if (host.renderer?.shadowMap) {
    host.renderer.shadowMap.needsUpdate = true
  }
  if (host.measureMode) {
    host.updateMeasurement()
  }
}

export function setSceneSimDate(
  host: SceneLifecycleHost,
  rt: SceneRuntimeState,
  newDate: Date,
): void {
  if (!rt.isInternalJourneySync && host.spacecraftJourney) {
    host.stopSpacecraftJourney(false)
  }
  const preJump = capturePreJumpPositions(host)

  // Clear motion trails across all planets, dwarf planets, and moons before jumping epochs
  // so pre-jump orbital trail arcs and cross-system chord lines are never left behind.
  host.planets.forEach((planet) => {
    planet.clearTrail?.()
  })

  host.simDate = new Date(newDate.getTime())
  host.spacecrafts.forEach((sc) => sc.setFocusedPreview?.(false))
  host.syncEphemeris(false)

  adjustCameraAfterDateJump(host, rt.surfaceLookState, preJump)
  host.finalizeEphemerisSync()
}

function syncBodiesAtSimTime(
  host: SceneLifecycleHost,
  rt: SceneRuntimeState,
  simTimePassed: number,
): void {
  syncSceneEphemerisBodies({
    scene: host.scene,
    planets: host.planets,
    comets: host.comets,
    spacecrafts: host.spacecrafts,
    showComets: host.showComets,
    showSpacecrafts: host.showSpacecrafts,
    simDate: host.simDate,
    simTimePassed,
    beltState: rt.beltState,
    asteroidBelt: host.asteroidBelt,
    kuiperBelt: host.kuiperBelt,
    showAsteroids: host.showAsteroids,
    showKuiperBelt: host.showKuiperBelt,
  })
}

export function syncSceneEphemeris(
  host: SceneLifecycleHost,
  rt: SceneRuntimeState,
  finalize: boolean = true,
): void {
  const simTimePassed = host.getSimTimePassed()
  rt.lastUpdatedSimTime = simTimePassed
  rt.lastUpdatedRealisticDistances = host.realisticDistances

  syncBodiesAtSimTime(host, rt, simTimePassed)

  if (finalize) {
    host.finalizeEphemerisSync()
  }
}

export function syncSceneEphemerisAtVisualDate(
  host: SceneLifecycleHost,
  rt: SceneRuntimeState,
  visualDateMs: number,
): void {
  const yearsSince2000 = (visualDateMs - host.baseDate.getTime()) / YEAR_MS
  const visualSimTime = yearsSince2000 * EARTH_YEAR_SIM_SECONDS
  rt.lastUpdatedSimTime = host.getSimTimePassed()
  rt.lastUpdatedRealisticDistances = host.realisticDistances

  syncBodiesAtSimTime(host, rt, visualSimTime)
}

export function disposeSceneManager(host: SceneLifecycleHost, rt: SceneRuntimeState): void {
  rt.disposed = true
  if (rt.orientationResizeTimer !== null) {
    clearTimeout(rt.orientationResizeTimer)
    rt.orientationResizeTimer = null
  }
  if (host.spacecraftJourney) {
    host.spacecraftJourney.spacecraft.setJourneyHighlight?.(false)
    host.spacecraftJourney.spacecraft.setJourneyOrbitalOverride?.(null, null)
    host.spacecraftJourney = null
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', rt.onResizeBound)
    window.removeEventListener('orientationchange', rt.onOrientationChangeBound)
    window.removeEventListener('pointermove', rt.surfaceLookBindings.onPointerMove)
    window.removeEventListener('pointerup', rt.surfaceLookBindings.onPointerUp)
    window.removeEventListener('pointercancel', rt.surfaceLookBindings.onPointerUp)
  }
  host.renderer?.domElement?.removeEventListener?.(
    'pointerdown',
    rt.surfaceLookBindings.onPointerDown,
  )

  disposeSceneResources({
    scene: host.scene,
    planets: host.planets,
    comets: host.comets,
    spacecrafts: host.spacecrafts,
    constellationManager: host.constellationManager,
    starfieldHandle: rt.starfieldHandle,
    envMapHandle: rt.envMapHandle,
    lineBatcher: host.lineBatcher,
    asteroidBelt: host.asteroidBelt,
    kuiperBelt: host.kuiperBelt,
    habitableZoneMesh: host.habitableZoneMesh,
    eclipticGridMesh: host.eclipticGridMesh,
    measureLine: host.measureLine,
    measureLabel: host.measureLabel,
    pointLight: host.pointLight,
    outputPass: host.getOutputPass(),
    bloomPass: host.bloomPass,
    controls: host.controls,
    composer: host.composer,
    renderer: host.renderer,
  })

  host.comets = []
  host.spacecrafts = []
  host.planets = []
  rt.starfieldHandle = null
  host.starMeshes = []
  rt.envMapHandle = null
  host.lineBatcher = null
  host.asteroidBelt = null
  host.kuiperBelt = null
  host.habitableZoneMesh = null
  host.eclipticGridMesh = null
  host.measureLine = null
  host.measureLabel = null

  if (rt.unregisterI18n) {
    rt.unregisterI18n()
    rt.unregisterI18n = undefined
  }
}
