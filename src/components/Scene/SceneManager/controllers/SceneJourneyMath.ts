import type { Spacecraft } from '../../Spacecraft'
import {
  VOYAGER1_SATURN_MS,
  VOYAGER2_NEPTUNE_MS,
} from '../../Spacecraft/trajectory/SpacecraftVoyagerMath'
import type { SpacecraftParentLike } from '../astronomy/SceneBodyLookup'
import {
  easeInOutQuad,
  type SpacecraftJourneyPhase,
  type SpacecraftJourneyState,
  YEAR_MS,
} from '../SceneTypes'

export { applyJourneyCamera, type JourneyCameraParams } from './SceneJourneyCamera'

const TWO_PI = Math.PI * 2

function computeOrbiterJourneyAngle(
  sc: Spacecraft,
  startMs: number,
  endMs: number,
  unitProgress: number,
): number {
  const thetaStart = sc.computeAngleAtDate(startMs)
  const thetaEnd = sc.computeAngleAtDate(endMs)
  const rawRevs = (endMs - startMs) / (sc.data.period * YEAR_MS)
  const revs = Math.min(Math.floor(Math.max(0, rawRevs)), 4)
  const deltaMod = (((thetaEnd - thetaStart) % TWO_PI) + TWO_PI) % TWO_PI
  const ease = easeInOutQuad(unitProgress)
  return (((thetaStart + (revs * TWO_PI + deltaMod) * ease) % TWO_PI) + TWO_PI) % TWO_PI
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
    return journey.splitMs + (journey.endMs - journey.splitMs) * easeInOutQuad(v)
  }

  // Single-phase smooth ease-in-out
  return journey.startMs + (journey.endMs - journey.startMs) * easeInOutQuad(p)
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
    return visualSplitMs + postSpan * easeInOutQuad(v)
  }

  // Long-duration Earth orbiters (ISS, Hubble): smoothly glide Earth through a single calm seasonal arc (< 1 year)
  // ending at exact journey.endMs, avoiding 28-36 revolutions/10s sunlight strobe.
  const seasonalDelta = (((journey.endMs - journey.startMs) % YEAR_MS) + YEAR_MS) % YEAR_MS
  const visualStartMs = journey.endMs - seasonalDelta
  return visualStartMs + seasonalDelta * easeInOutQuad(p)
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
    const angle = computeOrbiterJourneyAngle(sc, journey.splitMs, journey.endMs, v)
    sc.setJourneyOrbitalOverride?.(angle, null)
    return
  }

  // Earth orbiters (ISS, Hubble, Sputnik 1): smooth launch ascent + 4 calm readable inclined orbits landing on exact thetaEnd
  if (sc.arrivalTimestamp === null && sc.data.period > 0) {
    const angle = computeOrbiterJourneyAngle(sc, journey.startMs, journey.endMs, p)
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
    splitMs = VOYAGER1_SATURN_MS
    splitProgress = 0.58
    duration = 13.5
  } else if (spacecraftName.includes('Voyager 2')) {
    // Exact Neptune flyby (1989-08-25) separates 4-planet Grand Tour from -38.5 deg interstellar dive
    splitMs = VOYAGER2_NEPTUNE_MS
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
