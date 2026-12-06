import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { PreferencesManager } from '../../../store'
import { createSpaceEnvironmentMap } from '../../../utils/rendering/environment-map-generator'
import type { LineBatcher } from '../../../utils/rendering/line-batcher'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import * as Astronomy from './SceneAstronomy'
import * as BodyLookup from './SceneBodyLookup'
import * as CameraCtrl from './SceneCameraController'
import * as CameraFocus from './SceneCameraFocus'
import * as Ephemeris from './SceneEphemeris'
import * as JourneyCtrl from './SceneJourneyController'
import * as Layers from './SceneLayerController'
import * as Lifecycle from './SceneLifecycle'
import * as MeasureCtrl from './SceneMeasureController'
import * as RendererSetup from './SceneRendererSetup'
import * as SurfaceView from './SceneSurfaceView'
import * as Types from './SceneTypes'
import { runSceneUpdateFrame } from './SceneUpdateLoop'

const DEFAULT_TOUR_TARGETS = [
  'Sun',
  'Mercury',
  'Venus',
  'Earth',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
]

export class SceneManager {
  public static readonly EARTH_YEAR_SIM_SECONDS = Types.EARTH_YEAR_SIM_SECONDS
  public static readonly DAYS_PER_YEAR = Types.DAYS_PER_YEAR
  public static readonly SPEED_PRESETS = Types.SPEED_PRESETS
  public static readonly REALISTIC_TIME_SCALE = Types.REALISTIC_TIME_SCALE
  public static readonly DEFAULT_TIME_SCALE = Types.DEFAULT_TIME_SCALE

  public static daysPerSecondToTimeScale(daysPerSec: number): number {
    return Types.daysPerSecondToTimeScale(daysPerSec)
  }

  public static timeScaleToDaysPerSecond(timeScale: number): number {
    return Types.timeScaleToDaysPerSecond(timeScale)
  }

  container: HTMLElement
  lineBatcher: LineBatcher | null = null
  scene: THREE.Scene = new THREE.Scene()
  camera!: THREE.PerspectiveCamera
  renderer!: THREE.WebGLRenderer
  composer!: EffectComposer
  bloomPass!: UnrealBloomPass
  private outputPass!: OutputPass
  controls!: OrbitControls
  clock: THREE.Clock = new THREE.Clock()
  planets: CelestialBody[] = []
  comets: Comet[] = []
  spacecrafts: Spacecraft[] = []
  timeScale: number = Types.DEFAULT_TIME_SCALE
  showOrbits: boolean = PreferencesManager.get('showOrbits')
  showMoons: boolean = PreferencesManager.get('showMoons')
  showComets: boolean = PreferencesManager.get('showComets')
  showSpacecrafts: boolean = PreferencesManager.get('showSpacecraft')
  showMeteors: boolean = PreferencesManager.get('showMeteors')
  showTrails: boolean = PreferencesManager.get('showTrails')
  focusedBody: Types.SceneTarget | null = null
  surfaceViewBody: CelestialBody | null = null
  focusedStar: THREE.Object3D | null = null
  focusedConstellation: string | null = null
  constellationDistance: number = 20000
  starMeshes: THREE.Object3D[] = []
  constellationManager: ConstellationManager
  previousBodyPosition: THREE.Vector3 | null = null
  asteroidBelt: THREE.InstancedMesh | null = null
  kuiperBelt: THREE.InstancedMesh | null = null
  showAsteroids: boolean = PreferencesManager.get('showAsteroids')
  showKuiperBelt: boolean = PreferencesManager.get('showKuiperBelt')
  showDwarfPlanets: boolean = PreferencesManager.get('showDwarfPlanets')
  showHabitableZone: boolean = PreferencesManager.get('showHabitableZone')
  showEclipticGrid: boolean = PreferencesManager.get('showEclipticGrid')
  showConstellations: boolean = PreferencesManager.get('showConstellations')
  realisticLighting: boolean = PreferencesManager.get('realisticLighting')
  showAxes: boolean = PreferencesManager.get('showAxes')
  realisticDistances: boolean = PreferencesManager.get('realisticDistances')
  realSizeRatio: number = 1.0

  ambientLight: THREE.AmbientLight = new THREE.AmbientLight()
  pointLight: THREE.PointLight = new THREE.PointLight()
  habitableZoneMesh: THREE.Mesh | null = null
  eclipticGridMesh: THREE.PolarGridHelper | null = null

  simDate: Date = new Date()
  baseDate: Date = new Date(Date.UTC(2000, 0, 1, 12, 0, 0)) // J2000 epoch
  tourMode: boolean = false
  tourTargets: string[] = [...DEFAULT_TOUR_TARGETS]
  tourIndex: number = 0
  tourTimer: number = 0
  tourInterval: number = 12

  measureMode: boolean = PreferencesManager.get('measureMode')
  measureTargetA: Types.SceneTarget | null = null
  measureTargetB: Types.SceneTarget | null = null
  measureLine: THREE.Line | null = null
  measureLabel: THREE.Sprite | null = null
  currentMeasureDistance: Types.MeasureDistanceInfo | null = null
  onTimeScaleChange?: (newScale: number) => void
  spacecraftJourney: Types.SpacecraftJourneyState | null = null
  onJourneyStateChange?: (state: Types.SpacecraftJourneyState | null) => void
  maxFps: number = Number(PreferencesManager.get('maxFps')) || 0
  adaptiveResolution: boolean = PreferencesManager.get('adaptiveResolution') ?? true
  cameraTransition: Types.CameraTransitionState | null = null
  private renderDirty: boolean = true
  private rt: Lifecycle.SceneRuntimeState

  public getFormattedTimeSpeed(scale: number = this.timeScale): string {
    return Types.formatTimeSpeed(scale)
  }

  constructor(container: HTMLElement, bootWebGL: Types.BootWebGLContext | null = null) {
    this.container = container
    this.constellationManager = new ConstellationManager(this.scene)
    this.rt = {
      bootWebGL,
      onResizeBound: () => {},
      onOrientationChangeBound: () => {},
      surfaceLookState: SurfaceView.createSurfaceLookState(),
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
      measureCache: MeasureCtrl.createMeasureCacheState(),
      adaptiveState: {
        basePixelRatio: 1,
        currentPixelRatio: 1,
        isMobileDevice: false,
        smoothedFrameMs: 16.67,
        adaptiveSampleCount: 0,
        adaptiveCooldownFrames: 0,
        adaptiveStepUpFrames: 0,
      },
      beltState: { lastAsteroidBeltRotY: 0, lastKuiperBeltRotY: 0 },
      idleAccumulatedTime: 0,
      lastRenderedCamPos: new THREE.Vector3(Infinity, Infinity, Infinity),
      lastRenderedCamQuat: new THREE.Quaternion(Infinity, Infinity, Infinity, Infinity),
      viewportFraming: CameraCtrl.createViewportFramingState(),
    }
    this.init()
  }

  /** @internal */
  isRenderDirty = (): boolean => this.renderDirty
  /** @internal */
  setRenderDirty = (dirty: boolean): void => {
    this.renderDirty = dirty
  }
  /** @internal */
  markRenderDirty = (): void => {
    this.renderDirty = true
  }
  /** @internal */
  setOutputPass = (pass: OutputPass): void => {
    this.outputPass = pass
  }
  /** @internal */
  getOutputPass = (): OutputPass => this.outputPass
  /** @internal */
  setInternalJourneySync = (active: boolean): void => {
    this.rt.isInternalJourneySync = active
  }
  /** @internal */
  getSimTimePassed = (): number => Types.getSimTimePassedForDate(this.simDate, this.baseDate)
  /** @internal */
  syncBelts = (simTimePassed: number, forceMatrix: boolean = false): void => {
    Ephemeris.syncBeltsState({
      beltState: this.rt.beltState,
      asteroidBelt: this.asteroidBelt,
      kuiperBelt: this.kuiperBelt,
      showAsteroids: this.showAsteroids,
      showKuiperBelt: this.showKuiperBelt,
      simTimePassed,
      forceMatrix,
    })
  }
  /** @internal */
  refreshAllLODs = (): void => {
    Ephemeris.refreshSceneLODs({
      camera: this.camera,
      planets: this.planets,
      comets: this.comets,
      spacecrafts: this.spacecrafts,
      focusedBody: this.focusedBody,
      surfaceViewBody: this.surfaceViewBody,
      showComets: this.showComets,
      showSpacecrafts: this.showSpacecrafts,
    })
  }
  /** @internal */
  finalizeEphemerisSync = (): void => Lifecycle.finalizeSceneEphemerisSync(this, this.rt)
  /** @internal */
  syncEphemerisAtVisualDate = (visualDateMs: number): void =>
    Lifecycle.syncSceneEphemerisAtVisualDate(this, this.rt, visualDateMs)
  /** @internal */
  applyTraceVisibility = (): void => JourneyCtrl.applySceneTraceVisibility(this)
  /** @internal */
  clearSpacecraftFocusedPreviews = (except?: Spacecraft): void => {
    BodyLookup.clearSpacecraftFocusedPreviews(
      this.spacecrafts,
      this.getSimTimePassed(),
      this.simDate,
      except,
    )
  }

  setMaxFps(fps: number): void {
    const clamped = Math.max(0, Math.floor(Number(fps) || 0))
    this.maxFps = clamped
    PreferencesManager.set('maxFps', clamped)
  }

  setAdaptiveResolution(enabled: boolean): void {
    this.adaptiveResolution = Boolean(enabled)
    PreferencesManager.set('adaptiveResolution', this.adaptiveResolution)
    const st = this.rt.adaptiveState
    if (!this.adaptiveResolution && st.currentPixelRatio !== st.basePixelRatio) {
      if (
        RendererSetup.applyAdaptivePixelRatio(
          st,
          this.renderer,
          this.composer,
          this.bloomPass,
          st.basePixelRatio,
        )
      ) {
        this.renderDirty = true
      }
    }
  }

  init(): void {
    Lifecycle.initializeSceneManager(this, this.rt)
  }

  setSimDate(newDate: Date): void {
    Lifecycle.setSceneSimDate(this, this.rt, newDate)
  }

  syncEphemeris(finalize: boolean = true): void {
    Lifecycle.syncSceneEphemeris(this, this.rt, finalize)
  }

  createMeasureTools(): void {
    const tools = MeasureCtrl.createMeasureToolsInScene(this.scene)
    this.measureLine = tools.measureLine
    this.measureLabel = tools.measureLabel
  }

  updateMeasureLabel(text: string): void {
    MeasureCtrl.updateMeasureLabelSprite(this.measureLabel, text)
  }

  createPlanets(): void {
    this.planets.push(...BodyLookup.createScenePlanets(this.scene))
  }

  createComets(): void {
    this.comets.push(...BodyLookup.createSceneComets(this.scene))
  }

  public getPlanetPositionAtDate(bodyName: string, dateMs: number, out: THREE.Vector3): boolean {
    return Astronomy.getPlanetPositionAtDate({
      planets: this.planets,
      baseDate: this.baseDate,
      realisticDistances: this.realisticDistances,
      bodyName,
      dateMs,
      out,
    })
  }

  createSpacecrafts(): void {
    this.spacecrafts.push(
      ...BodyLookup.createSceneSpacecrafts({
        scene: this.scene,
        planets: this.planets,
        getEnvironmentMap: () => {
          if (!this.rt.envMapHandle) {
            this.rt.envMapHandle = createSpaceEnvironmentMap(this.renderer)
          }
          return this.rt.envMapHandle.texture
        },
        getPlanetPositionAtDate: (bodyName, dateMs, out) =>
          this.getPlanetPositionAtDate(bodyName, dateMs, out),
        onModelBuilt: () => {
          if (this.renderer?.shadowMap) {
            this.renderer.shadowMap.needsUpdate = true
          }
          this.markRenderDirty()
        },
      }),
    )
  }

  async precompileShaders(): Promise<void> {
    await RendererSetup.precompileSceneShaders({
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      composer: this.composer,
      controls: this.controls,
      clock: this.clock,
      lineBatcher: this.lineBatcher,
      planets: this.planets,
      comets: this.comets,
      spacecrafts: this.spacecrafts,
      showComets: this.showComets,
      showSpacecrafts: this.showSpacecrafts,
    })
  }

  onWindowResize(): void {
    RendererSetup.resizeSceneViewport(
      this.rt.adaptiveState,
      this.camera,
      this.renderer,
      this.composer,
      this.bloomPass,
    )
    CameraCtrl.applyCameraViewportFraming(
      this.camera,
      this.rt.viewportFraming,
      0,
      Boolean(this.surfaceViewBody),
    )
    this.renderDirty = true
  }

  public setViewportFramingOffset(
    offsetX: number,
    offsetY: number,
    immediate: boolean = false,
  ): void {
    const nextX = Number.isFinite(offsetX) ? offsetX : 0
    const nextY = Number.isFinite(offsetY) ? offsetY : 0
    const framing = this.rt.viewportFraming
    framing.targetX = nextX
    framing.targetY = nextY
    if (immediate) {
      framing.currentX = nextX
      framing.currentY = nextY
      CameraCtrl.applyCameraViewportFraming(this.camera, framing, 0, Boolean(this.surfaceViewBody))
    }
    this.renderDirty = true
  }

  update(): void {
    runSceneUpdateFrame(this, this.rt)
  }

  public startSpacecraftJourney(
    spacecraftName: string,
    launchDate: Date,
    endDate: Date,
    restoreTimeScale?: number,
  ): boolean {
    return JourneyCtrl.startSceneSpacecraftJourney(
      this,
      spacecraftName,
      launchDate,
      endDate,
      restoreTimeScale,
    )
  }

  public setSpacecraftJourneyPaused(paused: boolean): void {
    JourneyCtrl.setSceneSpacecraftJourneyPaused(this, paused)
  }

  public seekSpacecraftJourney(progress: number): void {
    JourneyCtrl.seekSceneSpacecraftJourney(this, progress)
  }

  public replaySpacecraftJourney(): void {
    JourneyCtrl.replaySceneSpacecraftJourney(this)
  }

  public stopSpacecraftJourney(restoreClock: boolean = true): void {
    JourneyCtrl.stopSceneSpacecraftJourney(this, restoreClock)
  }

  public getSpacecraftJourneyState(): Types.SpacecraftJourneyState | null {
    return this.spacecraftJourney
  }

  toggleOrbits(visible: boolean): void {
    Layers.toggleSceneOrbits(this, visible)
  }

  toggleComets(visible: boolean): void {
    Layers.toggleSceneComets(this, visible)
  }

  toggleMoons(visible: boolean): void {
    Layers.toggleSceneMoons(this, visible)
  }

  toggleMeteors(visible: boolean): void {
    Layers.toggleSceneMeteors(this, visible)
  }

  toggleTrails(visible: boolean): void {
    Layers.toggleSceneTrails(this, visible)
  }

  toggleSpacecrafts(visible: boolean): void {
    Layers.toggleSceneSpacecrafts(this, visible)
  }

  toggleAsteroids(visible: boolean): void {
    Layers.toggleSceneAsteroids(this, visible)
  }

  toggleKuiperBelt(visible: boolean): void {
    Layers.toggleSceneKuiperBelt(this, visible)
  }

  toggleDwarfPlanets(visible: boolean): void {
    Layers.toggleSceneDwarfPlanets(this, visible)
  }

  toggleConstellations(visible?: boolean): boolean {
    return Layers.toggleSceneConstellations(this, visible)
  }

  toggleBloom(visible?: boolean): boolean {
    return Layers.toggleSceneBloom(this, visible)
  }

  toggleHabitableZone(visible: boolean): void {
    Layers.toggleSceneHabitableZone(this, visible)
  }

  toggleEclipticGrid(visible: boolean): void {
    Layers.toggleSceneEclipticGrid(this, visible)
  }

  toggleRealisticLighting(visible: boolean): void {
    Layers.toggleSceneRealisticLighting(this, visible)
  }

  toggleAxes(visible: boolean): void {
    Layers.toggleSceneAxes(this, visible)
  }

  toggleRealisticDistances(visible: boolean): void {
    Layers.toggleSceneRealisticDistances(this, visible)
  }

  setRealSizeRatio(ratio: number): void {
    this.realSizeRatio = ratio
    this.updateRealisticSizes()
  }

  updateRealisticSizes(): void {
    Layers.updateRealisticSceneSizes(this)
  }

  focusOnBody(name: string, smooth: boolean = true): void {
    CameraFocus.focusCameraOnBody(this, name, smooth)
  }

  focusOnStar(starMesh: THREE.Object3D, smooth: boolean = true): void {
    CameraFocus.focusCameraOnStar(this, starMesh, smooth)
  }

  focusOnConstellation(name: string, smooth: boolean = true): void {
    CameraFocus.focusCameraOnConstellation(this, name, smooth)
  }

  updateZoomLimits(): void {
    CameraFocus.updateCameraZoomLimits(this)
  }

  public getAstronomicalPositionAU(
    target: Types.AstronomicalPositionTarget,
    outVec: THREE.Vector3,
  ): THREE.Vector3 {
    return Astronomy.getAstronomicalPositionAU(this, target, outVec)
  }

  updateMeasurement(): void {
    MeasureCtrl.updateSceneMeasurement(this, this.rt.measureCache)
  }

  toggleMeasureMode(visible: boolean): void {
    MeasureCtrl.toggleSceneMeasureMode(this, visible)
  }

  clearMeasureTargets(): void {
    MeasureCtrl.clearSceneMeasureTargets(this)
  }

  setMeasureTarget(name: string): void {
    MeasureCtrl.selectSceneMeasureTarget(this, this.rt.measureCache, name)
  }

  detachCamera(): void {
    CameraCtrl.detachSceneCamera(this, this.rt.surfaceLookState)
  }

  setSurfaceView(name: string): boolean {
    return SurfaceView.activateSurfaceView(this, this.rt.surfaceLookState, name)
  }

  captureScreenshot(targetName?: string): void {
    const focusedName =
      this.focusedBody && 'data' in this.focusedBody ? this.focusedBody.data?.name : undefined
    const rawTarget = targetName || focusedName || 'Solar System'
    void import('../../../utils/ui/screenshot-exporter').then(({ exportObservatoryScreenshot }) => {
      exportObservatoryScreenshot(this.renderer, this.composer, rawTarget, this.simDate)
    })
  }

  dispose(): void {
    Lifecycle.disposeSceneManager(this, this.rt)
  }
}
