import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../CelestialBody'
import type { Spacecraft } from '../Spacecraft'
import type { SpacecraftParentLike } from './SceneBodyLookup'
import { type SpacecraftJourneyPhase, type SpacecraftJourneyState, YEAR_MS } from './SceneTypes'

const vJourneyPos = new THREE.Vector3()
const vJourneyTarget = new THREE.Vector3()
const vJourneyOffset = new THREE.Vector3()
const vJourneyEarth = new THREE.Vector3()
const vJourneyDesiredCam = new THREE.Vector3()
const vDelta = new THREE.Vector3()

interface JourneyFraming {
  desiredDist: number
  elevRatio: number
  azOffset: number
}

export interface JourneyCameraParams {
  journey: SpacecraftJourneyState
  planets: CelestialBody[]
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  realisticDistances: boolean
  previousBodyPosition: THREE.Vector3 | null
  setPreviousBodyPosition: (pos: THREE.Vector3) => void
  rawDelta: number
  immediate: boolean
}

export function computeJourneyDateMs(journey: SpacecraftJourneyState, progress: number): number {
  const p = Math.max(0, Math.min(1, progress))
  if (p <= 0) {
    return journey.startMs
  }
  if (p >= 1) {
    return journey.endMs
  }

  if (journey.splitMs !== null && journey.splitProgress > 0 && journey.splitProgress < 1) {
    if (p <= journey.splitProgress) {
      const u = p / journey.splitProgress
      // Gentle ease-in out of Earth launch hold so Earth departure is unmistakable before accelerating into cruise
      const ease = u < 0.25 ? 0.25 * Math.pow(u / 0.25, 1.85) : u
      return journey.startMs + (journey.splitMs - journey.startMs) * ease
    }
    const v = (p - journey.splitProgress) / (1 - journey.splitProgress)
    const ease = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2
    return journey.splitMs + (journey.endMs - journey.splitMs) * ease
  }

  // Single-phase smooth ease-in-out
  const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
  return journey.startMs + (journey.endMs - journey.startMs) * ease
}

export function computeJourneyVisualDateMs(
  journey: SpacecraftJourneyState,
  progress: number,
): number {
  const p = Math.max(0, Math.min(1, progress))
  if (!journey.calmSolarFrame || p >= 1) {
    return computeJourneyDateMs(journey, p)
  }

  const name = journey.spacecraftName

  if (
    name.includes('James Webb') &&
    journey.splitMs !== null &&
    journey.splitProgress > 0 &&
    journey.splitProgress < 1
  ) {
    const deploySpan = journey.splitMs - journey.startMs
    const postSpan = (((journey.endMs - journey.splitMs) % YEAR_MS) + YEAR_MS) % YEAR_MS
    const visualSplitMs = journey.endMs - postSpan
    const visualStartMs = visualSplitMs - deploySpan
    if (p <= journey.splitProgress) {
      const u = p / journey.splitProgress
      const ease = u < 0.2 ? 0.2 * Math.pow(u / 0.2, 1.35) : u
      return visualStartMs + deploySpan * ease
    }
    const v = (p - journey.splitProgress) / (1 - journey.splitProgress)
    const easeV = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2
    return visualSplitMs + postSpan * easeV
  }

  // Long-duration Earth orbiters (ISS, Hubble): smoothly glide Earth through a single calm seasonal arc (< 1 year)
  // ending at exact journey.endMs, avoiding 28-36 revolutions/10s sunlight strobe.
  const seasonalDelta = (((journey.endMs - journey.startMs) % YEAR_MS) + YEAR_MS) % YEAR_MS
  const visualStartMs = journey.endMs - seasonalDelta
  const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
  return visualStartMs + seasonalDelta * ease
}

export function applyJourneySpacecraftPacing(
  journey: SpacecraftJourneyState,
  progress: number,
  visualDateMs: number,
): void {
  const sc = journey.spacecraft
  const p = Math.max(0, Math.min(1, progress))
  if (sc.data.escaping || p >= 1) {
    sc.setJourneyOrbitalOverride?.(null, null)
    return
  }

  const twoPi = Math.PI * 2
  const name = sc.data.name

  if (name.includes('James Webb')) {
    // Keep JWST locked anti-sunward to Earth's calm visual heliocentric longitude throughout L2 cruise
    sc.setJourneyOrbitalOverride?.(sc.computeAngleAtDate(visualDateMs), null)
    return
  }

  if (
    name.includes('Cassini') &&
    journey.splitMs !== null &&
    journey.splitProgress > 0 &&
    p > journey.splitProgress
  ) {
    const v = (p - journey.splitProgress) / Math.max(0.01, 1 - journey.splitProgress)
    const thetaStart = sc.computeAngleAtDate(journey.splitMs)
    const thetaEnd = sc.computeAngleAtDate(journey.endMs)
    const rawRevs = (journey.endMs - journey.splitMs) / (sc.data.period * YEAR_MS)
    const revs = Math.min(Math.floor(Math.max(0, rawRevs)), 4)
    const deltaMod = (((thetaEnd - thetaStart) % twoPi) + twoPi) % twoPi
    const easeV = v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2
    const angle = (((thetaStart + (revs * twoPi + deltaMod) * easeV) % twoPi) + twoPi) % twoPi
    sc.setJourneyOrbitalOverride?.(angle, null)
    return
  }

  // Earth orbiters (ISS, Hubble, Sputnik 1): smooth launch ascent + 4 calm readable inclined orbits landing on exact thetaEnd
  if (sc.arrivalTimestamp === null && sc.data.period > 0) {
    const thetaStart = sc.computeAngleAtDate(journey.startMs)
    const thetaEnd = sc.computeAngleAtDate(journey.endMs)
    const rawRevs = (journey.endMs - journey.startMs) / (sc.data.period * YEAR_MS)
    const revs = Math.min(Math.floor(Math.max(0, rawRevs)), 4)
    const deltaMod = (((thetaEnd - thetaStart) % twoPi) + twoPi) % twoPi
    const easeP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
    const angle = (((thetaStart + (revs * twoPi + deltaMod) * easeP) % twoPi) + twoPi) % twoPi
    const ascent = Math.min(1, p / 0.14)
    sc.setJourneyOrbitalOverride?.(angle, ascent)
    return
  }

  sc.setJourneyOrbitalOverride?.(null, null)
}

export function computeJourneyPhase(journey: SpacecraftJourneyState): SpacecraftJourneyPhase {
  if (journey.isComplete || journey.progress >= 0.999) {
    return journey.endsAtMissionEnd ? 'ended' : 'arrived'
  }
  if (journey.progress <= 0.015) {
    return 'launch'
  }
  const sc = journey.spacecraft
  if (sc.data.escaping) {
    return sc.isInTransit ? 'cruise' : 'interstellar'
  }
  if (sc.isReturning) {
    return 'return'
  }
  if (sc.isInTransit) {
    return sc.data.name.includes('Cassini') ? 'cruise' : 'transfer'
  }
  return 'orbit'
}

function blendTargetWithPlanet(
  planets: CelestialBody[],
  planetName: string,
  blendWeight: number,
  targetVec: THREE.Vector3,
): void {
  if (blendWeight <= 0.001) {
    return
  }
  const body = planets.find((pl) => pl.data.name === planetName)
  if (!body) {
    return
  }
  body.orbitGroup.updateWorldMatrix?.(true, false)
  body.orbitGroup.getWorldPosition(vJourneyEarth)
  targetVec.lerp(vJourneyEarth, blendWeight)
}

function computeJourneyFraming(
  journey: SpacecraftJourneyState,
  planets: CelestialBody[],
  realisticDistances: boolean,
  p: number,
  closeDist: number,
): JourneyFraming {
  const sc = journey.spacecraft
  const name = sc.data.name
  const bell = Math.sin(p * Math.PI)

  if (name.includes('Apollo 11')) {
    if (sc.isInTransit) {
      const tBell = Math.sin(sc.transitProgress * Math.PI)
      blendTargetWithPlanet(planets, 'Earth', 0.28 * tBell, vJourneyTarget)
      return {
        desiredDist: realisticDistances ? 0.045 + 0.24 * tBell : 6.2 + 8.0 * tBell,
        elevRatio: 0.44 + 0.16 * tBell,
        azOffset: 0.72,
      }
    }
    const parentBody = sc.parentCelestialBody as SpacecraftParentLike | undefined
    if (parentBody?.orbitGroup) {
      parentBody.orbitGroup.updateWorldMatrix?.(true, false)
      parentBody.orbitGroup.getWorldPosition(vJourneyEarth)
      vJourneyTarget.copy(vJourneyEarth)
    }
    return {
      desiredDist: realisticDistances ? 0.045 : 4.2,
      elevRatio: 0.4,
      azOffset: 0.72,
    }
  }

  if (name.includes('Cassini')) {
    if (sc.isInTransit) {
      const tBell = Math.sin(sc.transitProgress * Math.PI)
      return {
        desiredDist: realisticDistances
          ? 0.06 + 720 * Math.pow(tBell, 0.85)
          : 5.8 + 218 * Math.pow(tBell, 0.85),
        elevRatio: 0.36 + 0.34 * tBell,
        azOffset: 0.72 + 0.35 * tBell,
      }
    }
    const postU = Math.max(
      0,
      Math.min(1, (p - journey.splitProgress) / Math.max(0.05, 1 - journey.splitProgress)),
    )
    // Anchor camera calmly on Saturn while Cassini orbits, then swoop in for final close-up
    const hostBlend = postU < 0.72 ? 1.0 : Math.max(0, 1 - (postU - 0.72) / 0.28)
    const hostSmooth = hostBlend * hostBlend * (3 - 2 * hostBlend)
    blendTargetWithPlanet(planets, 'Saturn', hostSmooth, vJourneyTarget)
    const saturnFrame = realisticDistances ? 0.22 : 34
    return {
      desiredDist: closeDist + (saturnFrame - closeDist) * hostSmooth,
      elevRatio: 0.42,
      azOffset: 0.72,
    }
  }

  if (sc.data.escaping) {
    const radial = vJourneyPos.length()
    const wideSpan = realisticDistances
      ? Math.min(radial * 0.26, 3200)
      : Math.min(radial * 0.44, 460)
    const launchDist = realisticDistances ? 0.05 : 6.0
    const baseDist = launchDist * (1 - p) + closeDist * p
    return {
      desiredDist: Math.max(closeDist, baseDist + wideSpan * Math.pow(bell, 0.75)),
      elevRatio: 0.36 + 0.3 * bell,
      azOffset: 0.72 + 0.45 * bell,
    }
  }

  if (name.includes('James Webb')) {
    const hostBlend = p < 0.72 ? Math.sin(Math.min(1, p / 0.72) * Math.PI) : 0
    blendTargetWithPlanet(planets, 'Earth', 0.45 * hostBlend, vJourneyTarget)
    const wideDist = realisticDistances ? Math.max(0.16, closeDist * 6) : 8.2
    return {
      desiredDist: closeDist + (wideDist - closeDist) * Math.pow(bell, 0.65),
      elevRatio: 0.4 + 0.14 * bell,
      azOffset: 0.72,
    }
  }

  // Earth orbiters (ISS, Hubble, Sputnik 1): anchor look-at calmly on Earth during orbital cruise
  // so Earth stays rock-steady with zero dizzy camera wobble, then glide smoothly in to spacecraft close-up.
  let hostWeight = 1.0
  if (p < 0.12) {
    hostWeight = 0.35 + 0.65 * (p / 0.12)
  } else if (p > 0.78) {
    hostWeight = Math.max(0, 1 - (p - 0.78) / 0.22)
  }
  const hostSmooth = hostWeight * hostWeight * (3 - 2 * hostWeight)
  blendTargetWithPlanet(planets, 'Earth', hostSmooth, vJourneyTarget)
  const wideDist = realisticDistances ? Math.max(0.055, closeDist * 4.5) : 7.4
  return {
    desiredDist: closeDist + (wideDist - closeDist) * hostSmooth,
    elevRatio: 0.38 + 0.1 * hostSmooth,
    azOffset: 0.72 + 0.35 * p,
  }
}

export function applyJourneyCamera(params: JourneyCameraParams): void {
  const {
    journey,
    planets,
    camera,
    controls,
    realisticDistances,
    previousBodyPosition,
    setPreviousBodyPosition,
    rawDelta,
    immediate,
  } = params
  const sc = journey.spacecraft
  if (!sc?.mesh || !camera || !controls) {
    return
  }

  sc.mesh.updateWorldMatrix?.(true, false)
  sc.mesh.getWorldPosition(vJourneyPos)

  const p = Math.max(0, Math.min(1, journey.progress))
  const closeDist = Math.max(realisticDistances ? 0.015 : 1.8, sc.getVisualRadius() * 4.8)

  vJourneyTarget.copy(vJourneyPos)

  const { desiredDist, elevRatio, azOffset } = computeJourneyFraming(
    journey,
    planets,
    realisticDistances,
    p,
    closeDist,
  )

  const planarDistSq = vJourneyTarget.x * vJourneyTarget.x + vJourneyTarget.z * vJourneyTarget.z
  if (planarDistSq > 1e-4) {
    const invLen = 1 / Math.sqrt(planarDistSq)
    const toSunX = -vJourneyTarget.x * invLen
    const toSunZ = -vJourneyTarget.z * invLen
    const cosA = Math.cos(azOffset)
    const sinA = Math.sin(azOffset)
    const dirX = toSunX * cosA - toSunZ * sinA
    const dirZ = toSunX * sinA + toSunZ * cosA
    vJourneyOffset.set(dirX * desiredDist, desiredDist * elevRatio, dirZ * desiredDist)
  } else {
    vJourneyOffset.set(desiredDist * 0.85, desiredDist * elevRatio, desiredDist * 0.85)
  }

  vJourneyDesiredCam.copy(vJourneyTarget).add(vJourneyOffset)

  if (immediate) {
    camera.position.copy(vJourneyDesiredCam)
    controls.target.copy(vJourneyTarget)
  } else {
    const alpha = 1 - Math.exp(-Math.max(rawDelta, 0.001) * 4.2)
    // Translate with the stabilized camera target (e.g. Earth/Saturn during orbit cruise) so orbiter motion never shakes the camera
    if (previousBodyPosition) {
      vDelta.copy(vJourneyTarget).sub(previousBodyPosition)
      camera.position.add(vDelta)
      controls.target.add(vDelta)
    }
    camera.position.lerp(vJourneyDesiredCam, alpha)
    controls.target.lerp(vJourneyTarget, alpha)
  }

  if (previousBodyPosition) {
    previousBodyPosition.copy(vJourneyTarget)
  } else {
    setPreviousBodyPosition(vJourneyTarget.clone())
  }
}

export function getMissionRelevantBodies(sc: Spacecraft): {
  planets: Set<string>
  moons: Set<string>
} {
  const planets = new Set<string>(['Earth'])
  const moons = new Set<string>()
  const name = sc.data?.name || ''

  if (name.includes('Voyager 1')) {
    planets.add('Jupiter')
    planets.add('Saturn')
  } else if (name.includes('Voyager 2')) {
    planets.add('Jupiter')
    planets.add('Saturn')
    planets.add('Uranus')
    planets.add('Neptune')
  } else if (name.includes('Cassini')) {
    planets.add('Saturn')
  } else if (name.includes('Apollo 11')) {
    moons.add('Moon')
  } else {
    const target = sc.data?.targetBody
    if (target) {
      const parent = sc.parentCelestialBody as SpacecraftParentLike | undefined
      if (parent?.isMoon) {
        moons.add(target)
      } else {
        planets.add(target)
      }
    }
  }

  return { planets, moons }
}

export function createInitialJourneyState(params: {
  sc: Spacecraft
  spacecraftName: string
  launchDate: Date
  endDate: Date
  savedScale: number
}): SpacecraftJourneyState {
  const { sc, spacecraftName, launchDate, endDate, savedScale } = params

  const startMs = launchDate.getTime()
  const rawEndMs = Number.isNaN(endDate.getTime()) ? Date.now() : endDate.getTime()
  const requestedEndMs =
    rawEndMs > startMs + 60_000 ? rawEndMs : Math.max(startMs + 86_400_000, Date.now())
  // Completed historical missions (Sputnik 1, Apollo 11, Cassini) end at their historical mission endDate
  // rather than continuing to orbit after atmospheric reentry, splashdown, or Grand Finale.
  const endsAtMissionEnd = Boolean(
    sc.endTimestamp !== null &&
    sc.endTimestamp > startMs + 60_000 &&
    requestedEndMs >= sc.endTimestamp,
  )
  const endMs = endsAtMissionEnd && sc.endTimestamp !== null ? sc.endTimestamp : requestedEndMs

  let splitMs: number | null = null
  let splitProgress = 0
  let duration = 10.5

  if (spacecraftName.includes('Apollo 11')) {
    // Full 8.14-day mission naturally spans ~39% outbound TLI, ~30% lunar orbit, ~31% return TEI
    splitMs = null
    duration = 11.5
  } else if (spacecraftName.includes('Cassini')) {
    splitMs = sc.arrivalTimestamp
    splitProgress = 0.56
    duration = 12.5
  } else if (spacecraftName.includes('James Webb')) {
    splitMs = sc.arrivalTimestamp
    splitProgress = 0.48
    duration = 11.5
  } else if (spacecraftName.includes('Voyager 1')) {
    // Exact Saturn flyby (1980-11-12) separates planetary Grand Tour from +35 deg interstellar climb
    splitMs = Date.UTC(1980, 10, 12, 23, 46, 0)
    splitProgress = 0.58
    duration = 13.5
  } else if (spacecraftName.includes('Voyager 2')) {
    // Exact Neptune flyby (1989-08-25) separates 4-planet Grand Tour from -38.5 deg interstellar dive
    splitMs = Date.UTC(1989, 7, 25, 3, 56, 0)
    splitProgress = 0.62
    duration = 14.5
  } else if (spacecraftName.includes('Sputnik 1')) {
    splitMs = null
    duration = 10.5
  }

  if (splitMs !== null && !(splitMs > startMs + 60_000 && splitMs < endMs - 60_000)) {
    splitMs = null
    splitProgress = 0
  }

  const calmSolarFrame = Boolean(
    !sc.data.escaping && sc.data.targetBody === 'Earth' && endMs - startMs > YEAR_MS * 1.25,
  )

  return {
    spacecraftName: sc.data.name,
    spacecraft: sc,
    startMs,
    endMs,
    endsAtMissionEnd,
    calmSolarFrame,
    splitMs,
    splitProgress,
    holdDuration: 0.75,
    duration,
    elapsed: 0,
    progress: 0,
    isPaused: false,
    isComplete: false,
    restoreTimeScale: savedScale,
    userTookCamera: false,
    phase: 'launch',
  }
}
