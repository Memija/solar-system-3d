import * as THREE from 'three'

import type { CelestialBodyData, KeplerianState, MoonData, OrbitalBasis } from '../../../types'
import {
  computeGMSTRadians,
  computeKeplerianState,
  getOrbitalBasis,
  type KeplerianStateParams,
} from '../../../utils/astronomy/math-utils'
import { updateVelocityVectorRig } from './effects/CelestialVisuals'

export const AU_SCENE_SCALE = 130
export const REALISTIC_RADIUS_FACTOR = 0.005536
export const ORBIT_SPEED_MULTIPLIER = 0.5

const TWO_PI = Math.PI * 2
const DEG_TO_RAD = Math.PI / 180
const DAYS_PER_SIM_CYCLE = 365.25 / (Math.PI * 4)
const HAUMEA_ROTATION_DAYS = 0.16314

const scratchKeplerParams: KeplerianStateParams = {
  meanLongitudeRad: 0,
  semiMajorAxis: 0,
}

export function createOrbitalBasis(data: CelestialBodyData | MoonData): OrbitalBasis {
  return getOrbitalBasis(
    data.inclination ?? 0,
    data.longitudeOfPerihelion ?? 0,
    data.longitudeOfAscendingNode ?? 0,
    { px: 1, py: 0, pz: 0, qx: 0, qy: 0, qz: -1 },
  )
}

export function computeInitialAngle(data: CelestialBodyData | MoonData): number {
  if ('baseLongitude' in data && typeof data.baseLongitude === 'number') {
    return data.baseLongitude
  }
  // Deterministic phase spread from body name when baseLongitude is omitted
  let hash = 2166136261
  for (let i = 0; i < data.name.length; i++) {
    hash ^= data.name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (((hash >>> 0) % 10000) / 10000) * TWO_PI
}

export function getOrbitDirection(data: CelestialBodyData | MoonData): number {
  return 'retrograde' in data && Boolean(data.retrograde) ? -1 : 1
}

export function computeOrbitalAngle(
  data: CelestialBodyData | MoonData,
  currentAngle: number,
  deltaTime: number,
  simTimePassed?: number,
): number {
  const dir = getOrbitDirection(data)
  const speed = data.period === 0 ? 0 : (dir / data.period) * ORBIT_SPEED_MULTIPLIER

  if (simTimePassed !== undefined) {
    const baseAngle =
      'baseLongitude' in data && typeof data.baseLongitude === 'number' ? data.baseLongitude : 0
    return (((baseAngle + speed * simTimePassed) % TWO_PI) + TWO_PI) % TWO_PI
  }
  return (((currentAngle + speed * deltaTime) % TWO_PI) + TWO_PI) % TWO_PI
}

export function computeBodyKeplerianState(
  data: CelestialBodyData | MoonData,
  angle: number,
  realisticDistances: boolean,
  dir: number,
  basis: OrbitalBasis,
  out: KeplerianState,
): void {
  if (data.distance !== 0) {
    const a =
      realisticDistances && data.distanceAU ? data.distanceAU * AU_SCENE_SCALE : data.distance
    scratchKeplerParams.meanLongitudeRad = angle
    scratchKeplerParams.semiMajorAxis = a
    scratchKeplerParams.trueEccentricity = data.eccentricity ?? 0
    scratchKeplerParams.useCircularRadius = !realisticDistances
    scratchKeplerParams.inclinationDeg = data.inclination ?? 0
    scratchKeplerParams.longitudeOfPerihelionDeg = data.longitudeOfPerihelion ?? 0
    scratchKeplerParams.longitudeOfAscendingNodeDeg = data.longitudeOfAscendingNode ?? 0
    scratchKeplerParams.dir = dir
    scratchKeplerParams.out = out
    scratchKeplerParams.precomputedBasis = basis
    computeKeplerianState(scratchKeplerParams)
    return
  }

  out.x = 0
  out.y = 0
  out.z = 0
  out.tx = 0
  out.ty = 0
  out.tz = -1
}

export function computeFreeSpinRotation(
  data: CelestialBodyData | MoonData,
  currentRotationY: number,
  journeySmoothSpin: boolean,
  deltaTime: number,
  simTimePassed?: number,
  rawDelta?: number,
): number {
  if (journeySmoothSpin && rawDelta !== undefined && rawDelta > 0) {
    return (currentRotationY + rawDelta * 0.28) % TWO_PI
  }

  const rotationDays =
    'rotationPeriodDays' in data && data.rotationPeriodDays
      ? data.rotationPeriodDays
      : data.name === 'Haumea'
        ? HAUMEA_ROTATION_DAYS
        : 1.0

  if (simTimePassed !== undefined) {
    const daysSinceJ2000 = simTimePassed * DAYS_PER_SIM_CYCLE
    if (data.name === 'Earth') {
      return computeGMSTRadians(daysSinceJ2000)
    }
    const baseRot =
      'baseRotation' in data && typeof data.baseRotation === 'number' ? data.baseRotation : 0
    const turns = (((daysSinceJ2000 / rotationDays) % 1) + 1) % 1
    return (baseRot + turns * TWO_PI) % TWO_PI
  }

  const daysDelta = deltaTime * DAYS_PER_SIM_CYCLE
  return (currentRotationY + (daysDelta / rotationDays) * TWO_PI) % TWO_PI
}

export interface UpdatableCelestialVisuals {
  readonly data: CelestialBodyData | MoonData
  readonly mesh: THREE.Mesh | null
  readonly cloudMesh?: THREE.Mesh
  readonly shaderMaterial?: THREE.ShaderMaterial
  readonly auroraMaterial: THREE.ShaderMaterial | null
  readonly velocityVectorGroup: THREE.Group | null
  readonly velocityPulseChevron: THREE.Mesh | null
  readonly orbitGroup: THREE.Group
  readonly tiltGroup: THREE.Group
  cloudDriftOffset: number
  hasInitializedVelocityTransform: boolean
}

export function stepBodyRuntimeEffects(
  body: UpdatableCelestialVisuals,
  keplerState: KeplerianState,
  needsKeplerUpdate: boolean,
  deltaTime: number,
  rawDelta: number | undefined,
  forceTransform: boolean,
): void {
  if (body.cloudMesh) {
    const atmosphericDrift = rawDelta !== undefined && rawDelta > 0 ? rawDelta * 0.004 : 0
    body.cloudDriftOffset = (body.cloudDriftOffset + atmosphericDrift + deltaTime * 0.6) % TWO_PI
    body.cloudMesh.rotation.y = (body.mesh ? body.mesh.rotation.y : 0) + body.cloudDriftOffset
  }

  if (body.shaderMaterial) {
    const plasmaDelta = rawDelta !== undefined && rawDelta > 0 ? rawDelta * 0.45 : deltaTime
    body.shaderMaterial.uniforms.time.value += plasmaDelta
  }

  if (body.auroraMaterial && rawDelta !== undefined && rawDelta > 0) {
    body.auroraMaterial.uniforms.time.value += rawDelta * 1.8
  }

  if (body.velocityVectorGroup && body.velocityVectorGroup.visible && body.data.distance !== 0) {
    const needsTransformUpdate = needsKeplerUpdate || !body.hasInitializedVelocityTransform
    if (needsTransformUpdate) {
      body.hasInitializedVelocityTransform = true
    }
    updateVelocityVectorRig(
      body.velocityVectorGroup,
      body.velocityPulseChevron,
      body.data,
      keplerState,
      body.tiltGroup ? body.tiltGroup.scale.x : 1.0,
      needsTransformUpdate,
    )
  }

  if (forceTransform) {
    if (!body.orbitGroup.matrixAutoUpdate) {
      body.orbitGroup.updateMatrix?.()
    }
    if (body.mesh && !body.mesh.matrixAutoUpdate) {
      body.mesh.updateMatrix?.()
    }
  }
}

export function createTiltGroup(axialTilt: number | undefined): THREE.Group {
  // Group to handle axial tilt in J2000 Ecliptic frame (+X = Vernal Equinox, -Z = June Solstice direction)
  const tiltGroup = new THREE.Group()
  if (axialTilt !== undefined) {
    tiltGroup.rotation.x = -axialTilt * DEG_TO_RAD
  }
  tiltGroup.matrixAutoUpdate = false
  tiltGroup.updateMatrix?.()
  return tiltGroup
}

export interface ScalableCelestialBody {
  readonly data: CelestialBodyData | MoonData
  readonly tiltGroup: THREE.Group
  readonly velocityVectorGroup: THREE.Group | null
  readonly trailLine: THREE.Line | null
  readonly trailPositions: THREE.Vector3[]
  readonly labelSprite: THREE.Sprite | null
}

export function applyBodyOrbitScale(
  body: ScalableCelestialBody,
  realistic: boolean,
  sizeRatio: number,
): void {
  const { scale, currentRadius } = computeRealisticScale(body.data, realistic, sizeRatio)
  body.tiltGroup.scale.setScalar(scale)
  body.tiltGroup.updateMatrix?.()

  if (body.velocityVectorGroup) {
    body.velocityVectorGroup.scale.setScalar(scale)
  }
  // Clear stale trail vertices when switching between schematic and true 1:1 scale
  if (body.trailLine) {
    body.trailPositions.length = 0
    body.trailLine.geometry.setDrawRange(0, 0)
  }
  if (body.labelSprite) {
    body.labelSprite.position.set(0, currentRadius * 1.35, 0)
    body.labelSprite.updateMatrix?.()
  }
}

export function computeRealisticScale(
  data: CelestialBodyData | MoonData,
  realistic: boolean,
  sizeRatio: number,
): { scale: number; currentRadius: number } {
  const displayRadius = data.displayRadius ?? data.radius
  // 1 displayRadius (Earth) = 6371 km. 1 AU = 149597870 km. 1 AU in scene = 130 units.
  const realisticRadius = displayRadius * REALISTIC_RADIUS_FACTOR * sizeRatio
  const safeRadius = Math.max(data.radius, 1e-6)
  const scale = realistic ? realisticRadius / safeRadius : 1.0
  const currentRadius = realistic ? realisticRadius : data.radius
  return { scale, currentRadius }
}
