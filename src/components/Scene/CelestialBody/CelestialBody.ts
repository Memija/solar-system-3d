import * as THREE from 'three'

import type { CelestialBodyData, KeplerianState, MoonData, OrbitalBasis } from '../../../types'
import { updateCelestialBodyLOD } from './CelestialLod'
import * as OrbitalMath from './CelestialOrbitalMath'
import * as Disposal from './effects/CelestialDisposal'
import * as Effects from './effects/CelestialEffects'
import * as Visuals from './effects/CelestialVisuals'
import * as Geometry from './geometry/CelestialGeometry'
import * as Materials from './materials/CelestialMaterials'

export class CelestialBody {
  /** When true during fast spacecraft journey replays, planets rotate smoothly instead of strobing at multi-day/frame rates. */
  public static journeySmoothSpin: boolean = false

  /** Advance the shared velocity-arrow pulse animation once per frame with real-time delta. */
  static advanceVelocityPulse(rawDelta: number): void {
    Visuals.advanceVelocityPulse(rawDelta)
  }

  data: CelestialBodyData | MoonData
  parent: THREE.Object3D
  mesh: THREE.Mesh | null = null
  orbitLine: THREE.LineLoop | null = null
  angle: number
  moons: CelestialBody[] = []
  orbitGroup!: THREE.Group
  tiltGroup!: THREE.Group
  cloudMesh?: THREE.Mesh
  atmosphereMesh?: THREE.Mesh
  coronaMesh?: THREE.Mesh
  shaderMaterial?: THREE.ShaderMaterial
  ringMeshes: THREE.Mesh[] = []
  lastUpdate?: number

  meteorParticles: THREE.LineSegments | null = null
  meteorVelocities: THREE.Vector3[] = []
  auroraMeshNorth: THREE.Mesh | null = null
  auroraMeshSouth: THREE.Mesh | null = null
  auroraMaterial: THREE.ShaderMaterial | null = null
  velocityVectorGroup: THREE.Group | null = null
  velocityArrowMesh: THREE.Mesh | null = null
  velocityPulseChevron: THREE.Mesh | null = null
  velocityLabelSprite: THREE.Sprite | null = null

  hasAttachedChildren: boolean = false
  hasShadowCastingChild: boolean = false
  isCulled: boolean = false
  showMeteors: boolean = false

  trailLine: THREE.Line | null = null
  trailPositions: THREE.Vector3[] = []
  showTrails: boolean = false

  axesHelper: THREE.AxesHelper | null = null
  showAxes: boolean = false
  labelSprite: THREE.Sprite | null = null
  showLabel: boolean = false
  realisticDistances: boolean = false
  isMoon: boolean = false

  /** @internal */
  cloudDriftOffset: number = 0
  /** @internal */
  hasInitializedVelocityTransform: boolean = false

  private velocityLabelRendered: boolean = false
  private labelRendered: boolean = false
  private highGeometry: THREE.BufferGeometry | null = null
  private lowGeometry: THREE.BufferGeometry | null = null
  private lastComputedAngle: number = NaN
  private lastComputedRealistic: boolean = false
  private lastSimTimePassed: number | undefined = undefined
  private cachedKeplerState: KeplerianState = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 }
  private orbitalBasis: OrbitalBasis
  private orbitEnabled: boolean = true
  private moonsEnabled: boolean = true

  constructor(data: CelestialBodyData | MoonData, parent: THREE.Object3D, isMoon: boolean = false) {
    this.data = data
    this.parent = parent
    this.isMoon = isMoon
    this.orbitalBasis = OrbitalMath.createOrbitalBasis(this.data)
    this.angle = OrbitalMath.computeInitialAngle(data)
    this.init()
  }

  init(): void {
    this.orbitGroup = new THREE.Group()
    this.parent.add(this.orbitGroup)

    this.tiltGroup = OrbitalMath.createTiltGroup(this.data.axialTilt)
    this.orbitGroup.add(this.tiltGroup)

    const { mesh, lowGeometry, shaderMaterial } = Materials.createPrimaryBodyMesh(
      this.data,
      this.isMoon,
    )
    this.lowGeometry = lowGeometry
    this.highGeometry = null
    if (shaderMaterial) {
      this.shaderMaterial = shaderMaterial
    }
    this.mesh = mesh
    this.tiltGroup.add(this.mesh)

    if (this.data.name === 'Sun') {
      this.createSolarCorona()
    }
    this.createAtmosphere()

    if (this.data.name === 'Earth') {
      this.cloudMesh = Materials.createEarthCloudMesh(this.data.radius)
      this.tiltGroup.add(this.cloudMesh)
      if (this.showMeteors) {
        this.createMeteors()
      }
      this.createEarthAuroras()
    }

    if (this.data.distance > 0 && this.data.name !== 'Sun') {
      this.createVelocityVector()
    }

    this.createOrbit()
    if (this.showTrails) {
      this.createTrail()
    }
    if ('rings' in this.data && this.data.rings) {
      this.createRings()
    }
    if (this.showAxes) {
      this.createAxis()
    }

    this.createLabel()

    if ('moons' in this.data && this.data.moons) {
      this.data.moons.forEach((moonData) => {
        this.moons.push(new CelestialBody(moonData, this.orbitGroup, true))
      })
    }
  }

  createSolarCorona(): void {
    this.coronaMesh = Materials.createSolarCoronaMesh(this.data.radius)
    this.tiltGroup.add(this.coronaMesh)
  }

  createLabel(): void {
    this.labelSprite = Visuals.createLabelSprite(this.data.radius, this.showLabel)
    if (this.showLabel) {
      this.ensureLabelRendered()
    }
    // Keep label attached to orbitGroup (not tiltGroup) so it remains upright
    this.orbitGroup.add(this.labelSprite)
  }

  ensureLabelRendered(): void {
    if (this.labelRendered || !this.labelSprite) {
      return
    }
    this.labelRendered = true
    Visuals.renderBodyLabelTexture(this.labelSprite, this.data)
  }

  refreshLabel(): void {
    if (this.labelRendered && this.labelSprite) {
      Visuals.refreshBodyLabelTexture(this.labelSprite, this.data)
    }
    this.moons.forEach((moon) => moon.refreshLabel())
  }

  createAtmosphere(): void {
    const atmosphereMesh = Materials.createAtmosphereMesh(this.data.name, this.data.radius)
    if (!atmosphereMesh) {
      return
    }
    this.atmosphereMesh = atmosphereMesh
    this.tiltGroup.add(this.atmosphereMesh)
  }

  createAxis(): void {
    const axesHelper = Visuals.createAxesHelper(this.data, this.showAxes)
    if (!axesHelper) {
      return
    }
    this.axesHelper = axesHelper
    this.tiltGroup.add(this.axesHelper)
  }

  createRings(): void {
    const ringMesh = Materials.createRingMesh(this.data)
    if (!ringMesh) {
      return
    }
    if (this.mesh) {
      this.tiltGroup.add(ringMesh)
    } else {
      this.orbitGroup.add(ringMesh)
    }
    this.ringMeshes.push(ringMesh)
  }

  createMeteors(): void {
    this.meteorParticles = Effects.createMeteorSystem(
      this.data.radius,
      this.meteorVelocities,
      this.showMeteors,
    )
    this.orbitGroup.add(this.meteorParticles)
  }

  resetMeteor(index: number, positions: Float32Array, colors: Float32Array): void {
    Effects.resetMeteorParticle(index, this.data.radius, positions, colors, this.meteorVelocities)
  }

  updateMeteors(deltaTime: number, rawDelta?: number): void {
    if (!this.meteorParticles || !this.showMeteors) {
      return
    }
    Effects.updateMeteorSystem(
      this.meteorParticles,
      this.meteorVelocities,
      this.data.radius,
      deltaTime,
      rawDelta,
    )
  }

  createEarthAuroras(): void {
    if (this.data.name !== 'Earth') {
      return
    }
    const rig = Materials.createEarthAuroraRig(this.data.radius)
    this.auroraMaterial = rig.material
    this.auroraMeshNorth = rig.north
    this.auroraMeshSouth = rig.south
    this.tiltGroup.add(this.auroraMeshNorth, this.auroraMeshSouth)
  }

  getOrbitalSpeed(): number {
    return Visuals.getOrbitalSpeed(this.data)
  }

  getVelocityBodyScale(): number {
    return Visuals.getVelocityBodyScale(this.data.radius)
  }

  createVelocityVector(): void {
    const rig = Visuals.createVelocityVectorRig(
      this.data,
      this.isMoon,
      this.orbitLine?.visible ?? true,
    )
    if (!rig) {
      return
    }
    this.velocityVectorGroup = rig.group
    this.velocityArrowMesh = rig.arrowMesh
    this.velocityPulseChevron = rig.pulseChevron
    this.velocityLabelSprite = rig.labelSprite
    this.orbitGroup.add(this.velocityVectorGroup)
  }

  /** @internal */
  ensureVelocityLabelRendered(): void {
    if (this.velocityLabelRendered || !this.velocityLabelSprite) {
      return
    }
    this.velocityLabelRendered = true
    Visuals.renderVelocityLabelTexture(this.velocityLabelSprite, this.getOrbitalSpeed())
  }

  createTrail(): void {
    const trailLine = Effects.createTrailLine(this.data, this.showTrails)
    if (!trailLine) {
      return
    }
    this.trailLine = trailLine
    this.parent.add(this.trailLine)
  }

  updateTrail(): void {
    if (!this.trailLine || !this.showTrails) {
      return
    }
    Effects.updateTrailLine(
      this.trailLine,
      this.trailPositions,
      this.orbitGroup.position,
      this.realisticDistances,
    )
  }

  clearTrail(): void {
    Effects.clearTrailLine(this.trailLine, this.trailPositions)
    this.moons.forEach((moon) => moon.clearTrail())
  }

  rebuildOrbit(realistic: boolean, sizeRatio: number = 1.0): void {
    this.realisticDistances = realistic
    this.lastComputedAngle = NaN
    this.hasInitializedVelocityTransform = false

    OrbitalMath.applyBodyOrbitScale(this, realistic, sizeRatio)
    if (this.orbitLine) {
      this.parent.remove(this.orbitLine)
      Disposal.disposeRenderable(this.orbitLine)
      this.orbitLine = null
    }
    if (this.data.distance !== 0) {
      this.createOrbit()
    }
    this.moons.forEach((moon) => moon.rebuildOrbit(realistic, sizeRatio))
  }

  createOrbit(): void {
    const orbitLine = Effects.createOrbitLine({
      data: this.data,
      realisticDistances: this.realisticDistances,
      isMoon: this.isMoon,
      orbitalBasis: this.orbitalBasis,
      visible: this.orbitEnabled && (!this.isMoon || this.moonsEnabled),
    })
    if (!orbitLine) {
      return
    }

    this.orbitLine = orbitLine
    this.parent.add(this.orbitLine)
    if (!this.isMoon) {
      this.orbitLine.updateMatrixWorld?.(true)
      this.orbitLine.matrixWorldAutoUpdate = false
    }
  }

  ensureTransformUpToDate(): void {
    if (!this.isCulled && !Number.isNaN(this.lastComputedAngle)) {
      return
    }
    const wasCulled = this.isCulled
    this.isCulled = false
    this.orbitGroup.matrixAutoUpdate = true
    if (this.mesh) {
      this.mesh.matrixAutoUpdate = true
    }
    if (wasCulled || Number.isNaN(this.lastComputedAngle)) {
      this.update(0, this.lastSimTimePassed, 0)
    }
    this.orbitGroup.updateMatrix?.()
    this.mesh?.updateMatrix?.()
  }

  update(
    deltaTime: number,
    simTimePassed?: number,
    rawDelta?: number,
    forceTransform: boolean = false,
  ): void {
    if (simTimePassed !== undefined) {
      this.lastSimTimePassed = simTimePassed
    } else if (this.lastSimTimePassed !== undefined && deltaTime !== 0) {
      this.lastSimTimePassed += deltaTime
    }

    const dir = OrbitalMath.getOrbitDirection(this.data)
    this.angle = OrbitalMath.computeOrbitalAngle(this.data, this.angle, deltaTime, simTimePassed)

    if (this.isCulled && !forceTransform) {
      this.lastComputedAngle = NaN
      this.moons.forEach((moon) => moon.update(deltaTime, simTimePassed, rawDelta, forceTransform))
      return
    }

    const st = this.cachedKeplerState
    const needsKeplerUpdate =
      this.realisticDistances !== this.lastComputedRealistic ||
      !(Math.abs(this.angle - this.lastComputedAngle) < 1e-7)

    if (needsKeplerUpdate) {
      this.lastComputedAngle = this.angle
      this.lastComputedRealistic = this.realisticDistances
      this.hasInitializedVelocityTransform = false
      OrbitalMath.computeBodyKeplerianState(
        this.data,
        this.angle,
        this.realisticDistances,
        dir,
        this.orbitalBasis,
        st,
      )
      this.orbitGroup.position.set(st.x, st.y, st.z)
    }

    if (this.mesh) {
      if ('tidallyLocked' in this.data && this.data.tidallyLocked && this.data.distance !== 0) {
        if (needsKeplerUpdate) {
          this.mesh.rotation.y = Math.atan2(st.z, -st.x)
        }
      } else {
        this.mesh.rotation.y = OrbitalMath.computeFreeSpinRotation(
          this.data,
          this.mesh.rotation.y,
          CelestialBody.journeySmoothSpin,
          deltaTime,
          simTimePassed,
          rawDelta,
        )
      }
    }

    OrbitalMath.stepBodyRuntimeEffects(
      this,
      st,
      needsKeplerUpdate,
      deltaTime,
      rawDelta,
      forceTransform,
    )
    this.updateMeteors(deltaTime, rawDelta)
    this.updateTrail()
    this.moons.forEach((moon) => moon.update(deltaTime, simTimePassed, rawDelta, forceTransform))
  }

  /** @internal */
  applyGeometryLOD(useHighGeom: boolean): void {
    if (!this.mesh || !this.lowGeometry) {
      return
    }
    if (useHighGeom && !this.highGeometry) {
      this.highGeometry = Geometry.createHighBodyGeometry(this.data, this.isMoon)
    }
    const targetGeom = useHighGeom && this.highGeometry ? this.highGeometry : this.lowGeometry
    if (this.mesh.geometry !== targetGeom) {
      this.mesh.geometry = targetGeom
    }
  }

  /** @internal */
  isOrbitEnabledForLod(): boolean {
    return this.orbitEnabled
  }

  /** @internal */
  isMoonsEnabledForLod(): boolean {
    return this.moonsEnabled
  }

  /** @internal */
  resyncAfterUncull(): void {
    this.lastComputedAngle = NaN
    this.update(0, this.lastSimTimePassed, 0)
  }

  updateLOD(cameraWorldPos: THREE.Vector3, isFocused: boolean = false): void {
    updateCelestialBodyLOD(this, cameraWorldPos, isFocused)
  }

  toggleTrails(visible: boolean): void {
    this.showTrails = visible
    if (visible && !this.trailLine && this.data.distance > 0) {
      this.createTrail()
    }
    if (this.trailLine) {
      this.trailLine.visible = visible
      if (!visible) {
        this.trailPositions = []
        this.trailLine.geometry.setDrawRange(0, 0)
      }
    }
    this.moons.forEach((moon) => moon.toggleTrails(visible))
  }

  toggleMeteors(visible: boolean): void {
    this.showMeteors = visible
    if (visible && !this.meteorParticles && this.data.name === 'Earth') {
      this.createMeteors()
    }
    if (this.meteorParticles) {
      this.meteorParticles.visible = visible
    }
    this.moons.forEach((moon) => moon.toggleMeteors(visible))
  }

  toggleOrbit(visible: boolean): void {
    this.orbitEnabled = visible
    if (this.orbitLine) {
      this.orbitLine.visible = visible && (!this.isMoon || this.moonsEnabled)
    }
    if (this.velocityVectorGroup) {
      this.velocityVectorGroup.visible = visible
    }
    this.moons.forEach((moon) => moon.toggleOrbit(visible))
  }

  toggleMoons(visible: boolean): void {
    this.moonsEnabled = visible
    this.moons.forEach((moon) => {
      moon.moonsEnabled = visible
      moon.tiltGroup.visible = visible
      if (moon.orbitLine) {
        moon.orbitLine.visible = visible && moon.orbitEnabled
      }
      moon.toggleMoons(visible)
    })
  }

  toggleAxes(visible: boolean): void {
    this.showAxes = visible
    if (visible && !this.axesHelper && this.data.name !== 'Sun') {
      this.createAxis()
    }
    if (this.axesHelper) {
      this.axesHelper.visible = visible
    }
    this.moons.forEach((moon) => moon.toggleAxes(visible))
  }

  dispose(): void {
    Disposal.disposeCelestialResources(this, this.highGeometry, this.lowGeometry)
    this.highGeometry = null
    this.lowGeometry = null
    this.labelRendered = false
    this.velocityLabelRendered = false
  }
}
