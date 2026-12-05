import * as THREE from 'three'

import type { SpacecraftData } from '../../../types'
import {
  applyEnvironmentMapToMaterials,
  createSpacecraftMarkerSprite,
  disposeLineObject,
  disposeMeshHierarchy,
  disposeSpacecraftMarkerSprite,
  getDefaultModelScale,
  getRawModelRadius,
  getSharedMarkerTexture,
  stepSpacecraftBeacon,
  syncSpacecraftMaterialColors,
} from './SpacecraftMaterials'
import {
  getCachedSpacecraftModelBuilder,
  loadSpacecraftModelFactory,
  preloadSpacecraftModelFactory,
} from './SpacecraftModelLoader'
import {
  computeSpacecraftAngleAtDate,
  computeVisualOrbitSemiMajorAxis,
  createOrbitLine,
  createTransitLine,
  resolveMissionMilestones,
} from './SpacecraftOrbit'
import { type SpacecraftTrajectoryCallbacks, stepOrbitalSpacecraft } from './SpacecraftTrajectory'
import {
  createEscapeTrajectoryLine,
  stepEscapingSpacecraft,
  updateEscapeTrajectoryLine,
  type VoyagerTrajectoryState,
} from './SpacecraftVoyagerTrajectory'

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
  mesh: THREE.Group // Spacecraft usually composed of multiple parts
  orbitLine: THREE.LineLoop | null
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
  private baseModelScale: number = 1.0
  private beaconMesh: THREE.Mesh | null = null
  private beaconMaterial: THREE.MeshBasicMaterial | null = null
  private beaconTimer: number = 0
  private beaconInLodRange: boolean = true
  private subMeshes: THREE.Mesh[] = []
  private lazyModel: boolean = false
  private modelBuilt: boolean = false
  private modelLoading: boolean = false
  private disposed: boolean = false
  private getEnvironmentMap?: () => THREE.Texture | null
  private onModelBuilt?: () => void
  private readonly trajectoryCallbacks: SpacecraftTrajectoryCallbacks
  private readonly voyagerState: VoyagerTrajectoryState
  private currentScaleFactor: number = 1.0
  private shadowCastingEnabled: boolean = false
  private currentSizeRatio: number = 1.0
  private orbitEnabled: boolean = true
  private static readonly _tempWorldPos = new THREE.Vector3()

  constructor(data: SpacecraftData, parent: THREE.Object3D, options?: SpacecraftOptions) {
    this.data = data
    this.parent = parent
    this.orbitLine = null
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

    // Secure random angle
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
    } else {
      // For escaping spacecraft, set initial position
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
    const prevQuat = this.mesh.quaternion.clone()
    const prevRotY = this.mesh.rotation.y
    this.mesh.rotation.set(0, 0, 0)
    this.mesh.scale.set(1, 1, 1)

    this.createModel()
    if (this.getEnvironmentMap) {
      const envMap = this.getEnvironmentMap()
      if (envMap) {
        this.applyEnvironmentMap(envMap)
      }
    }
    this.baseModelScale = this.mesh.scale.x || 1.0
    this.mesh.scale.setScalar(this.currentScaleFactor * this.baseModelScale)

    if (
      this.data.escaping &&
      (this.data.name.includes('Voyager 1') || this.data.name.includes('Voyager 2'))
    ) {
      this.mesh.quaternion.copy(prevQuat)
    } else {
      this.mesh.rotation.y = prevRotY
    }

    if (!this.isActive) {
      this.syncMaterialActiveColors()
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
    for (let i = 0; i < this.subMeshes.length; i++) {
      const m = this.subMeshes[i]
      if (m !== this.beaconMesh) {
        m.castShadow = enabled
        m.receiveShadow = enabled
      }
    }
  }

  private syncMaterialActiveColors(): void {
    syncSpacecraftMaterialColors(this.materials, this.isActive)
    if (this.markerSprite) {
      const nextTex = getSharedMarkerTexture(this.isActive)
      if (this.markerSprite.material.map !== nextTex) {
        this.markerSprite.material.map = nextTex
        this.markerSprite.material.needsUpdate = true
      }
    }
  }

  rebuildOrbit(realistic: boolean, sizeRatio: number = 1.0): void {
    this.realisticDistances = realistic
    this.currentSizeRatio = sizeRatio
    this.voyagerState.realisticDistances = realistic
    this.voyagerState.waypointsCache = null

    // Preserve each spacecraft's bespoke relative model scale (ISS 0.5, Cassini/JWST 1.5, Voyager 2.0)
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
    if (this.orbitLine) {
      ;(this.orbitLine.material as THREE.LineBasicMaterial).opacity = active ? 0.85 : 0.58
    }
    if (this.escapeLine) {
      ;(this.escapeLine.material as THREE.LineBasicMaterial).opacity = active ? 0.88 : 0.56
    }
    if (this.transitLine) {
      ;(this.transitLine.material as THREE.LineBasicMaterial).opacity = active ? 0.9 : 0.72
    }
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

  private canShowOrbitLine(baseVisible: boolean): boolean {
    return (
      baseVisible &&
      !this.isOutsideMissionWindow &&
      (!this.isInTransit || (!this.isReturning && this.transitProgress > 0.88))
    )
  }

  private hideAllVisuals(): void {
    this.mesh.visible = false
    if (this.markerSprite) {
      this.markerSprite.visible = false
    }
    if (this.beaconMesh) {
      this.beaconMesh.visible = false
    }
    if (this.orbitLine) {
      this.orbitLine.visible = false
    }
    if (this.escapeLine) {
      this.escapeLine.visible = false
    }
    if (this.transitLine) {
      this.transitLine.visible = false
    }
  }

  private syncTrajectoryLineVisibility(baseVisible: boolean): void {
    if (this.orbitLine) {
      this.orbitLine.visible = this.canShowOrbitLine(baseVisible)
    }
    if (this.escapeLine) {
      this.escapeLine.visible = baseVisible && !this.isOutsideMissionWindow
    }
    if (this.transitLine) {
      this.transitLine.visible = baseVisible && !this.isOutsideMissionWindow && this.isInTransit
    }
  }

  setSpacecraftVisible(visible: boolean): void {
    this.spacecraftEnabled = visible
    if (!visible || this.baseGroup.visible === false) {
      this.hideAllVisuals()
      return
    }
    this.mesh.visible = true
    if (this.markerSprite) {
      this.markerSprite.visible = true
    }
    if (this.beaconMesh) {
      this.beaconMesh.visible = this.beaconInLodRange
    }
    this.syncTrajectoryLineVisibility(this.orbitEnabled)
  }

  setFocusedPreview(enabled: boolean): void {
    this.isFocusedPreview = enabled
  }

  private updateBeacon(deltaTime: number, rawDelta?: number): void {
    this.beaconTimer = stepSpacecraftBeacon({
      beaconMesh: this.beaconMesh,
      beaconMaterial: this.beaconMaterial,
      visible: this.spacecraftEnabled && this.beaconInLodRange && this.baseGroup.visible,
      isActive: this.isActive,
      beaconTimer: this.beaconTimer,
      step: rawDelta !== undefined && rawDelta > 0 ? rawDelta : deltaTime,
    })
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
        this.syncMaterialActiveColors()
      }
    }

    if (this.isOutsideMissionWindow && !this.isFocusedPreview) {
      this.baseGroup.visible = false
      this.hideAllVisuals()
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
      if (this.orbitLine) {
        this.orbitLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow
      }
      if (this.escapeLine) {
        this.escapeLine.visible = this.orbitEnabled && !this.isOutsideMissionWindow
      }
    }

    this.updateBeacon(deltaTime, rawDelta)

    if (this.data.escaping) {
      stepEscapingSpacecraft(
        {
          name: this.data.name,
          distance: this.data.distance,
          speed: this.data.speed,
          launchTimestamp: this.launchTimestamp,
          voyagerState: this.voyagerState,
          orbitGroup: this.orbitGroup,
          mesh: this.mesh,
          escapeLine: this.escapeLine,
          state: this,
        },
        deltaTime,
        simTimePassed,
        simDate,
      )
      return
    }

    stepOrbitalSpacecraft(this, {
      deltaTime,
      simTimePassed,
      simDate,
      simMs,
      isBeforeLaunch,
      isAfterEnd,
      semiMajorAxis: this.getVisualOrbitSemiMajorAxis(),
      orbitEnabled: this.orbitEnabled,
      callbacks: this.trajectoryCallbacks,
    })
  }

  updateLOD(cameraWorldPos: THREE.Vector3, isFocused: boolean = false): void {
    if (!this.spacecraftEnabled || !this.baseGroup.visible) {
      this.beaconInLodRange = false
      this.hideAllVisuals()
      return
    }
    this.orbitGroup.getWorldPosition(Spacecraft._tempWorldPos)
    const distSq = cameraWorldPos.distanceToSquared(Spacecraft._tempWorldPos)
    const showMesh = isFocused || distSq <= 650 * 650
    if (showMesh && !this.modelBuilt) {
      this.ensureModelBuilt()
    }
    this.mesh.visible = showMesh
    this.syncTrajectoryLineVisibility(this.orbitEnabled)
    const closeFadeDist = this.getVisualRadius() * 12
    if (this.markerSprite) {
      this.markerSprite.visible = distSq > closeFadeDist * closeFadeDist
    }
    this.beaconInLodRange = showMesh && (isFocused || distSq <= 160 * 160)
    if (this.beaconMesh) {
      this.beaconMesh.visible = this.beaconInLodRange
    }
  }

  toggleOrbit(visible: boolean): void {
    this.orbitEnabled = visible
    const canShow =
      visible && this.spacecraftEnabled && this.baseGroup.visible && !this.isOutsideMissionWindow
    this.syncTrajectoryLineVisibility(canShow)
  }

  dispose(): void {
    this.disposed = true
    disposeMeshHierarchy(this.mesh)
    disposeSpacecraftMarkerSprite(this.markerSprite)
    this.markerSprite = null

    disposeLineObject(this.orbitLine)
    disposeLineObject(this.escapeLine)
    this.escapeLine = null
    disposeLineObject(this.transitLine)
    this.transitLine = null

    this.materials.forEach((m) => m.dispose())
    this.materials = []

    this.orbitGroup.parent?.remove(this.orbitGroup)
    this.baseGroup.parent?.remove(this.baseGroup)
  }
}
