import * as THREE from 'three'

import type { SpacecraftData } from '../../../../types'
import { solveKepler } from '../../../../utils/astronomy/math-utils'
import { markLineBatchable } from '../../../../utils/rendering/line-batcher'

export const TAU = Math.PI * 2
export const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
export const AU_SCENE_UNITS = 130
export const ORBIT_SPEED_MULTIPLIER = 0.5
export const EARTH_YEAR_SIM_SECONDS = TAU / ORBIT_SPEED_MULTIPLIER
export const TRANSIT_LINE_SAMPLES = 64

export const SPACECRAFT_LINE_OPACITY = {
  orbit: 0.58,
  orbitHighlight: 0.85,
  escape: 0.56,
  escapeHighlight: 0.88,
  transit: 0.72,
  transitHighlight: 0.9,
} as const

export interface MissionMilestones {
  arrivalTimestamp: number | null
  returnStartTimestamp: number | null
}

export interface OrbitalAngleStepInput {
  currentAngle: number
  baseLongitude: number
  period: number
  deltaTime: number
  simTimePassed: number | undefined
  simDate: Date | undefined
  launchTimestamp: number | null
  endTimestamp: number | null
  journeyAngleOverride: number | null
  isOutsideMissionWindow: boolean
  isBeforeLaunch: boolean
  isAfterEnd: boolean
}

export interface OrbitalAngleStepResult {
  angle: number
  speed: number
}

export interface OrbitalLocalPositionInput {
  name: string
  semiMajorAxis: number
  eccentricity: number
  realisticDistances: boolean
  angle: number
  isOutsideMissionWindow: boolean
  arrivalTimestamp: number | null
  endTimestamp: number | null
  journeyLaunchAscent: number | null
  simMs: number
}

export interface OrbitalLocalPositionResult {
  a: number
  x: number
  z: number
}

/** Normalizes any radian angle into `[0, 2π)`. */
export function normalizeAngle(rad: number): number {
  return ((rad % TAU) + TAU) % TAU
}

/** Wraps an angular delta into `[-2π, 0]` for counter-clockwise prograde heliocentric sweeps. */
export function unwrapProgradeDelta(delta: number): number {
  let d = delta
  while (d > 0) {
    d -= TAU
  }
  while (d < -TAU) {
    d += TAU
  }
  return d
}

/** Cubic Hermite smoothstep on `[0, 1]`. */
export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

export function resolveMissionMilestones(name: string): MissionMilestones {
  // Historical transit arrival milestones for missions departing Earth to distant destinations
  if (name.includes('Apollo 11')) {
    return {
      arrivalTimestamp: Date.UTC(1969, 6, 19, 17, 21, 0), // Lunar Orbit Insertion
      returnStartTimestamp: Date.UTC(1969, 6, 22, 4, 55, 42), // Trans-Earth Injection (TEI)
    }
  }
  if (name.includes('Cassini')) {
    return {
      arrivalTimestamp: Date.UTC(2004, 6, 1, 2, 48, 0), // Saturn Orbit Insertion
      returnStartTimestamp: null,
    }
  }
  if (name.includes('James Webb')) {
    return {
      arrivalTimestamp: Date.UTC(2022, 0, 24, 19, 0, 0), // Sun-Earth L2 Halo Insertion
      returnStartTimestamp: null,
    }
  }
  return { arrivalTimestamp: null, returnStartTimestamp: null }
}

export function computeVisualOrbitSemiMajorAxis(
  data: SpacecraftData,
  realisticDistances: boolean,
  parentCelestialBody: { data: { radius: number; displayRadius?: number } } | undefined,
  currentSizeRatio: number,
  visualRadius: number,
): number {
  if (!realisticDistances || !data.distanceAU) {
    return data.distance
  }
  const rawA = data.distanceAU * AU_SCENE_UNITS
  if (!parentCelestialBody) {
    return rawA
  }
  const parentDisplayRadius =
    parentCelestialBody.data.displayRadius ?? parentCelestialBody.data.radius
  const parentRealisticRadius = parentDisplayRadius * 0.005536 * currentSizeRatio
  const ecc = data.eccentricity || 0
  const minPeriapsis = parentRealisticRadius * 1.06 + visualRadius * 2.2
  const minClearanceA = minPeriapsis / Math.max(0.2, 1 - ecc)
  return Math.max(rawA, minClearanceA)
}

export function createOrbitLine(
  semiMajorAxis: number,
  eccentricity: number,
  visible: boolean,
): THREE.LineLoop {
  const segments = 64
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array((segments + 1) * 3)
  const b = semiMajorAxis * Math.sqrt(1 - eccentricity * eccentricity)

  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * TAU
    positions[i * 3] = semiMajorAxis * (Math.cos(E) - eccentricity)
    positions[i * 3 + 1] = 0
    positions[i * 3 + 2] = -b * Math.sin(E)
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const material = new THREE.LineBasicMaterial({
    color: 0x5ea8d6,
    transparent: true,
    opacity: SPACECRAFT_LINE_OPACITY.orbit,
    depthWrite: false,
  })

  const orbitLine = new THREE.LineLoop(geometry, material)
  orbitLine.visible = visible
  orbitLine.matrixAutoUpdate = false
  orbitLine.updateMatrix?.()
  markLineBatchable(orbitLine)
  return orbitLine
}

export function createTransitLine(): THREE.Line {
  const count = TRANSIT_LINE_SAMPLES + 1
  const positions = new Float32Array(count * 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setDrawRange(0, 0)
  const material = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: SPACECRAFT_LINE_OPACITY.transit,
    depthWrite: false,
  })
  const transitLine = new THREE.Line(geometry, material)
  transitLine.visible = false
  transitLine.frustumCulled = false
  transitLine.matrixAutoUpdate = false
  transitLine.updateMatrix?.()
  markLineBatchable(transitLine)
  return transitLine
}

export function computeSpacecraftAngleAtDate(
  baseLongitude: number,
  period: number,
  launchTimestamp: number | null,
  dateMs: number,
): number {
  if (period === 0 || launchTimestamp === null) {
    return baseLongitude
  }
  const speed = (1 / period) * ORBIT_SPEED_MULTIPLIER
  const yearsSinceLaunch = (dateMs - launchTimestamp) / YEAR_MS
  return normalizeAngle(baseLongitude + speed * yearsSinceLaunch * EARTH_YEAR_SIM_SECONDS)
}

export function computeOrbitalAngleStep(
  input: OrbitalAngleStepInput,
  out: OrbitalAngleStepResult = { angle: 0, speed: 0 },
): OrbitalAngleStepResult {
  const speed = (1 / input.period) * ORBIT_SPEED_MULTIPLIER
  out.speed = speed

  if (input.journeyAngleOverride !== null && !input.isOutsideMissionWindow) {
    out.angle = input.journeyAngleOverride
    return out
  }
  if (input.simTimePassed !== undefined && input.simDate && input.launchTimestamp !== null) {
    // Freeze retired or pre-launch focused previews at their mission boundary epoch
    const effectiveMs =
      input.isAfterEnd && input.endTimestamp !== null
        ? input.endTimestamp
        : input.isBeforeLaunch
          ? input.launchTimestamp
          : input.simDate.getTime()
    const yearsSinceLaunch = (effectiveMs - input.launchTimestamp) / YEAR_MS
    out.angle = normalizeAngle(
      input.baseLongitude + speed * yearsSinceLaunch * EARTH_YEAR_SIM_SECONDS,
    )
    return out
  }
  if (input.simTimePassed !== undefined) {
    out.angle = normalizeAngle(input.baseLongitude + speed * input.simTimePassed)
    return out
  }
  out.angle = normalizeAngle(input.currentAngle + speed * input.deltaTime)
  return out
}

export function computeOrbitalLocalPosition(
  input: OrbitalLocalPositionInput,
  out: OrbitalLocalPositionResult = { a: 0, x: 0, z: 0 },
): OrbitalLocalPositionResult {
  let a = input.semiMajorAxis

  // Smooth low-Earth launch ascent ramp during initial phase of Earth-orbiter journeys
  if (
    input.journeyLaunchAscent !== null &&
    input.journeyLaunchAscent < 1 &&
    !input.isOutsideMissionWindow &&
    input.arrivalTimestamp === null
  ) {
    const tAsc = Math.max(0, Math.min(1, input.journeyLaunchAscent))
    const easeAsc = 1 - Math.pow(1 - tAsc, 2)
    const rLaunch = input.realisticDistances ? a * 0.96 : Math.min(a, 2.24)
    a = rLaunch + (a - rLaunch) * easeAsc
  }

  // Subtle atmospheric orbital decay for Sputnik 1 during its final 4 days before reentry
  if (
    !input.isOutsideMissionWindow &&
    !input.realisticDistances &&
    input.name.includes('Sputnik') &&
    input.endTimestamp !== null &&
    !Number.isNaN(input.simMs)
  ) {
    const decayWindowMs = 4 * 86_400_000
    const timeLeft = input.endTimestamp - input.simMs
    if (timeLeft >= 0 && timeLeft < decayWindowMs) {
      const decayT = 1 - timeLeft / decayWindowMs
      a = a - 0.14 * decayT * decayT
    }
  }

  const e = input.realisticDistances && input.eccentricity ? input.eccentricity : 0
  const b = a * Math.sqrt(1 - e * e)

  out.a = a
  if (e > 0) {
    const E = solveKepler(input.angle, e)
    out.x = a * (Math.cos(E) - e)
    out.z = -b * Math.sin(E)
  } else {
    out.x = Math.cos(input.angle) * a
    out.z = -Math.sin(input.angle) * a
  }

  return out
}
