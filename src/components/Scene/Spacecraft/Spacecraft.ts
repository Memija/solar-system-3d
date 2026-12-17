import * as THREE from 'three'

import type { SpacecraftData } from '../../../types'
import {
  applyEnvironmentMapToMaterials,
  createSpacecraftMarkerSprite,
  disposeLineObject,
  getDefaultModelScale,
  getRawModelRadius,
  stepSpacecraftBeacon,
} from './SpacecraftMaterials'
import {
  getCachedSpacecraftModelBuilder,
  loadSpacecraftModelFactory,
  preloadSpacecraftModelFactory,
} from './SpacecraftModelLoader'
import {
  applySpacecraftJourneyHighlight,
  applySpacecraftShadowCasting,
  disposeSpacecraftVisuals,
  hideSpacecraftVisuals,
  syncSpacecraftActiveAppearance,
  syncSpacecraftTrajectoryVisibility,
  updateSpacecraftLodState,
} from './SpacecraftVisuals'
import {
  computeSpacecraftAngleAtDate,
  computeVisualOrbitSemiMajorAxis,
  createOrbitLine,
  createTransitLine,
  resolveMissionMilestones,
} from './trajectory/SpacecraftOrbit'
import {
  type OrbitalStepParams,
  type SpacecraftTrajectoryCallbacks,
  stepOrbitalSpacecraft,
} from './trajectory/SpacecraftTransit'
import {
  createEscapeTrajectoryLine,
  stepEscapingSpacecraft,
  updateEscapeTrajectoryLine,
  type VoyagerTrajectoryState,
} from './trajectory/SpacecraftVoyagerTrajectory'

export interface SpacecraftOptions {
  lazyModel?: boolean
  getEnvironmentMap?: () => THREE.Texture | null
  onModelBuilt?: () => void
  getEarthWorldPosition?: (out: THREE.Vector3) => boolean
  getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
  getTargetBodyWorldPosition?: (out: THREE.Vector3) => boolean
  getTargetPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
  getBodyPositionAtDate?: (bodyName: string, dateMs: number, out: THREE.Vector3) => boolean
}

export class Spacecraft {
  data: SpacecraftData
  parent: THREE.Object3D
  mesh: THREE.Group
  orbitLine: THREE.LineLoop | null = null
  escapeLine: THREE.Line | null = null
  transitLine: THREE.Line | null = null
  markerSprite: THREE.Sprite | null = null
  orbitGroup: THREE.Group
  baseGroup: THREE.Group
  angle: number
  realisticDistances: boolean = false
  isActive: boolean = true
  spacecraftEnabled: boolean = true
  isFocusedPreview: boolean = false
  isOutsideMissionWindow: boolean = false
  isInTransit: boolean = false
  isReturning: boolean = false
  transitProgress: number = 1
  journeyHighlight: boolean = false
  journeyAngleOverride: number | null = null
  journeyLaunchAscent: number | null = null
  materials: THREE.Material[] = []
  parentCelestialBody?: { data: { radius: number; displayRadius?: number } }
  readonly launchTimestamp: number | null = null
  readonly arrivalTimestamp: number | null = null
  readonly returnStartTimestamp: number | null = null
  readonly endTimestamp: number | null = null
  readonly voyagerState: VoyagerTrajectoryState
  beaconMesh: THREE.Mesh | null = null
  subMeshes: THREE.Mesh[] = []

  private baseModelScale: number = 1.0
  private beaconMaterial: THREE.MeshBasicMaterial | null = null
  private beaconTimer: number = 0
  private beaconInLodRange: boolean = true
  private lazyModel: boolean = false
  private modelBuilt: boolean = false
  private modelLoading: boolean = false
  private disposed: boolean = false
  private getEnvironmentMap?: () => THREE.Texture | null
  private onModelBuilt?: () => void
  private readonly trajectoryCallbacks: SpacecraftTrajectoryCallbacks
  private currentScaleFactor: number = 1.0
  private shadowCastingEnabled: boolean = false
  private currentSizeRatio: number = 1.0
  private orbitEnabled: boolean = true

  private static readonly _orbitalStepParams: OrbitalStepParams = {
    deltaTime: 0,
    simTimePassed: undefined,
    simDate: undefined,
    simMs: NaN,
    isBeforeLaunch: false,
    isAfterEnd: false,
    semiMajorAxis: 0,
    orbitEnabled: true,
    callbacks: {},
  }

  constructor(data: SpacecraftData, parent: THREE.Object3D, options?: SpacecraftOptions) {
    this.data = data
    this.parent = parent
    this.lazyModel = Boolean(options?.lazyModel)
    this.getEnvironmentMap = options?.getEnvironmentMap
    this.onModelBuilt = options?.onModelBuilt
    this.trajectoryCallbacks = {
      getEarthWorldPosition: options?.getEarthWorldPosition,
      getEarthPositionAtDate: options?.getEarthPositionAtDate,
      getTargetBodyWorldPosition: options?.getTargetBodyWorldPosition,
      getTargetPositionAtDate: options?.getTargetPositionAtDate,
    }

    if (this.data.launchDate) {
      this.launchTimestamp = new Date(this.data.launchDate).getTime()
    }
    if (this.data.endDate) {
      this.endTimestamp = new Date(this.data.endDate).getTime()
    }
    const milestones = resolveMissionMilestones(this.data.name)
    this.arrivalTimestamp = milestones.arrivalTimestamp
    this.returnStartTimestamp = milestones.returnStartTimestamp

    this.voyagerState = {
      name: this.data.name,
      realisticDistances: this.realisticDistances,
      launchTimestamp: this.launchTimestamp,
      waypointsCache: null,
      getEarthPositionAtDate: options?.getEarthPositionAtDate,
      getBodyPositionAtDate: options?.getBodyPositionAtDate,
    }

    const randomArray = new Uint32Array(1)
    crypto.getRandomValues(randomArray)
    this.angle = (randomArray[0] / (0xffffffff + 1)) * Math.PI * 2

    this.baseGroup = new THREE.Group()
    this.orbitGroup = new THREE.Group()
    this.mesh = new THREE.Group()
    this.init()
  }

  init(): void {
    this.parent.add(this.baseGroup)
    if (this.data.inclination !== undefined) {
      this.baseGroup.rotation.x = THREE.MathUtils.degToRad(this.data.inclination)
    }
    this.baseGroup.add(this.orbitGroup)

    if (this.lazyModel) {
      this.baseModelScale = getDefaultModelScale(this.data.name)
      this.mesh.scale.setScalar(this.baseModelScale)
    } else {
      this.ensureModelBuilt()
    }
    this.orbitGroup.add(this.mesh)
    this.markerSprite = createSpacecraftMarkerSprite(this.isActive, this.spacecraftEnabled)
    this.orbitGroup.add(this.markerSprite)

    if (!this.data.escaping) {
      this.createOrbit()
      if (this.arrivalTimestamp !== null) {
        this.transitLine = createTransitLine()
        this.baseGroup.add(this.transitLine)
      }
      return
    }

    this.orbitGroup.position.set(this.data.distance, 0, 0)
    const escapeVisible =
      this.spacecraftEnabled &&
      this.orbitEnabled &&
      this.baseGroup.visible &&
      !this.isOutsideMissionWindow
    this.escapeLine = createEscapeTrajectoryLine(this.data.name, escapeVisible)
    if (this.escapeLine) {
      this.baseGroup.add(this.escapeLine)
    }
  }

  getVisualRadius(): number {
    return getRawModelRadius(this.data.name) * this.currentScaleFactor * this.baseModelScale
  }

  private getVisualOrbitSemiMajorAxis(): number {
    return computeVisualOrbitSemiMajorAxis(
      this.data,
      this.realisticDistances,
      this.parentCelestialBody,
      this.currentSizeRatio,
      this.getVisualRadius(),
    )
  }

  static preloadModelFactory(): Promise<void> {
    return preloadSpacecraftModelFactory()
  }

  ensureModelBuilt(): void {
    if (this.modelBuilt || this.disposed) {
      return
    }
    if (!getCachedSpacecraftModelBuilder()) {
      if (!this.modelLoading) {
        this.modelLoading = true
        void loadSpacecraftModelFactory()
          .then(() => {
            this.modelLoading = false
            if (!this.disposed && !this.modelBuilt) {
              this.ensureModelBuilt()
            }
          })
          .catch((err) => {
            this.modelLoading = false
            console.warn('Failed to load spacecraft model factory:', err)
          })
      }
      return
    }

    this.modelBuilt = true
    const { x: prevQx, y: prevQy, z: prevQz, w: prevQw } = this.mesh.quaternion
    const prevRotY = this.mesh.rotation.y
    this.mesh.rotation.set(0, 0, 0)
    this.mesh.scale.set(1, 1, 1)

    this.createModel()
    const envMap = this.getEnvironmentMap?.()
    if (envMap) {
      this.applyEnvironmentMap(envMap)
    }
    this.baseModelScale = this.mesh.scale.x || 1.0
    this.mesh.scale.setScalar(this.currentScaleFactor * this.baseModelScale)

    if (
      this.data.escaping &&
      (this.data.name.includes('Voyager 1') || this.data.name.includes('Voyager 2'))
    ) {
      this.mesh.quaternion.set(prevQx, prevQy, prevQz, prevQw)
    } else {
      this.mesh.rotation.y = prevRotY
    }

    if (!this.isActive) {
      syncSpacecraftActiveAppearance(this)
    }
    if (this.shadowCastingEnabled) {
      this.setShadowCasting(true)
    }
    this.onModelBuilt?.()
  }

  applyEnvironmentMap(envMap: THREE.Texture | null): void {
    applyEnvironmentMapToMaterials(this.materials, envMap)
  }

  createModel(): void {
    const buildModel = getCachedSpacecraftModelBuilder()
    if (!buildModel) {
      return
    }
    const built = buildModel(
      { mesh: this.mesh, materials: this.materials },
      this.data,
      this.isActive,
    )
    this.beaconMesh = built.beaconMesh
    this.beaconMaterial = built.beaconMaterial
    this.subMeshes = built.subMeshes
  }

  setShadowCasting(enabled: boolean): void {
    this.shadowCastingEnabled = enabled
    if (enabled && !this.modelBuilt) {
      this.ensureModelBuilt()
    }
    applySpacecraftShadowCasting(this, enabled)
  }

  rebuildOrbit(realistic: boolean, sizeRatio: number = 1.0): void {
    this.realisticDistances = realistic
    this.currentSizeRatio = sizeRatio
    this.voyagerState.realisticDistances = realistic
    this.voyagerState.waypointsCache = null

    const scaleFactor = realistic ? 0.0015 * sizeRatio : 1.0
    this.currentScaleFactor = scaleFactor
    this.mesh.scale.setScalar(scaleFactor * this.baseModelScale)

    if (this.orbitLine) {
      this.baseGroup.remove(this.orbitLine)
      disposeLineObject(this.orbitLine)
      this.orbitLine = null
    }

    if (!this.data.escaping) {
      this.createOrbit()
    } else if (this.escapeLine) {
      updateEscapeTrajectoryLine(this.voyagerState, this.escapeLine, this.orbitGroup.position)
    }
  }

  createOrbit(): void {
    const a = this.getVisualOrbitSemiMajorAxis()
    const e = this.realisticDistances && this.data.eccentricity ? this.data.eccentricity : 0
    const visible =
      this.spacecraftEnabled &&
      this.orbitEnabled &&
      this.baseGroup.visible &&
      !this.isOutsideMissionWindow
    this.orbitLine = createOrbitLine(a, e, visible)
    this.baseGroup.add(this.orbitLine)
  }

  setJourneyHighlight(active: boolean): void {
    this.journeyHighlight = active
    applySpacecraftJourneyHighlight(this, active)
  }

  setJourneyOrbitalOverride(angle: number | null, launchAscent: number | null = null): void {
    this.journeyAngleOverride = angle
    this.journeyLaunchAscent = launchAscent
  }

  computeAngleAtDate(dateMs: number): number {
    return computeSpacecraftAngleAtDate(
      this.data.baseLongitude || 0,
      this.data.period,
      this.launchTimestamp,
      dateMs,
    )
  }

  setSpacecraftVisible(visible: boolean): void {
    this.spacecraftEnabled = visible
    if (!visible || this.baseGroup.visible === false) {
      hideSpacecraftVisuals(this)
      return
    }
    this.mesh.visible = true
    if (this.markerSprite) {
      this.markerSprite.visible = true
    }
    if (this.beaconMesh) {
      this.beaconMesh.visible = this.beaconInLodRange
    }
    syncSpacecraftTrajectoryVisibility(this, this.orbitEnabled)
  }

  setFocusedPreview(enabled: boolean): void {
    this.isFocusedPreview = enabled
  }

  update(deltaTime: number, simTimePassed?: number, simDate?: Date, rawDelta?: number): void {
    const wasVisible = this.baseGroup.visible
    const simMs = simDate ? simDate.getTime() : NaN
    const isBeforeLaunch =
      this.launchTimestamp !== null && !Number.isNaN(simMs) && simMs < this.launchTimestamp
    const isAfterEnd =
      this.endTimestamp !== null && !Number.isNaN(simMs) && simMs > this.endTimestamp
    this.isOutsideMissionWindow = isBeforeLaunch || isAfterEnd

    if (this.endTimestamp !== null && !Number.isNaN(simMs)) {
      const currentlyActive = !isAfterEnd
      if (this.isActive !== currentlyActive) {
        this.isActive = currentlyActive
        syncSpacecraftActiveAppearance(this)
      }
    }

    if (this.isOutsideMissionWindow && !this.isFocusedPreview) {
      this.baseGroup.visible = false
      hideSpacecraftVisuals(this)
      this.isInTransit = false
      this.isReturning = false
      this.transitProgress = isAfterEnd ? 1 : 0
      this.orbitGroup.position.set(0, 0, 0)
      return
    }

    this.baseGroup.visible = true
    if (!wasVisible && this.spacecraftEnabled) {
      this.mesh.visible = true
      if (this.markerSprite) {
        this.markerSprite.visible = true
      }
      syncSpacecraftTrajectoryVisibility(this, this.orbitEnabled)
    }

    this.beaconTimer = stepSpacecraftBeacon(
      this.beaconMesh,
      this.beaconMaterial,
      this.spacecraftEnabled && this.beaconInLodRange && this.baseGroup.visible,
      this.isActive,
      this.beaconTimer,
      rawDelta !== undefined && rawDelta > 0 ? rawDelta : deltaTime,
    )

    if (this.data.escaping) {
      stepEscapingSpacecraft(this, deltaTime, simTimePassed, simDate)
      return
    }

    const p = Spacecraft._orbitalStepParams
    p.deltaTime = deltaTime
    p.simTimePassed = simTimePassed
    p.simDate = simDate
    p.simMs = simMs
    p.isBeforeLaunch = isBeforeLaunch
    p.isAfterEnd = isAfterEnd
    p.semiMajorAxis = this.getVisualOrbitSemiMajorAxis()
    p.orbitEnabled = this.orbitEnabled
    p.callbacks = this.trajectoryCallbacks
    stepOrbitalSpacecraft(this, p)
  }

  updateLOD(cameraWorldPos: THREE.Vector3, isFocused: boolean = false): void {
    this.beaconInLodRange = updateSpacecraftLodState(
      this,
      cameraWorldPos,
      isFocused,
      this.orbitEnabled,
      this.getVisualRadius(),
      () => {
        if (!this.modelBuilt) {
          this.ensureModelBuilt()
        }
      },
    )
  }

  toggleOrbit(visible: boolean): void {
    this.orbitEnabled = visible
    const canShow =
      visible && this.spacecraftEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow
    syncSpacecraftTrajectoryVisibility(this, canShow)
  }

  dispose(): void {
    this.disposed = true
    disposeSpacecraftVisuals(this)
    this.beaconMaterial = null
    this.voyagerState.waypointsCache = null
  }
}
