import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftParentLike } from '../astronomy/SceneBodyLookup'
import {
  type CameraTransitionState,
  DEFAULT_TIME_SCALE,
  type SceneTarget,
  type SpacecraftJourneyState,
} from '../SceneTypes'
import { applyJourneyCamera } from './SceneJourneyCamera'
import {
  applyJourneySpacecraftPacing,
  computeJourneyDateMs,
  computeJourneyPhase,
  computeJourneyVisualDateMs,
  createInitialJourneyState,
  getMissionRelevantBodies,
} from './SceneJourneyMath'

const vPos = new THREE.Vector3()

export interface JourneyControllerHost {
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  simDate: Date
  timeScale: number
  realisticDistances: boolean
  tourMode: boolean
  showOrbits: boolean
  showTrails: boolean
  showDwarfPlanets: boolean
  showComets: boolean
  showSpacecrafts: boolean
  showMoons: boolean
  focusedBody: SceneTarget | null
  surfaceViewBody: CelestialBody | null
  focusedStar: THREE.Object3D | null
  focusedConstellation: string | null
  cameraTransition: CameraTransitionState | null
  previousBodyPosition: THREE.Vector3 | null
  spacecraftJourney: SpacecraftJourneyState | null
  onTimeScaleChange?: (newScale: number) => void
  onJourneyStateChange?: (state: SpacecraftJourneyState | null) => void
  setInternalJourneySync: (active: boolean) => void
  markRenderDirty: () => void
  toggleSpacecrafts: (visible: boolean) => void
  toggleMoons: (visible: boolean) => void
  clearSpacecraftFocusedPreviews: (except?: Spacecraft) => void
  syncEphemeris: (finalize?: boolean) => void
  syncEphemerisAtVisualDate: (visualDateMs: number) => void
  finalizeEphemerisSync: () => void
  updateZoomLimits: () => void
  refreshAllLODs: () => void
  replaySpacecraftJourney: () => void
}

export function applySceneTraceVisibility(host: JourneyControllerHost): void {
  const journey = host.spacecraftJourney

  if (!journey) {
    host.planets.forEach((planet) => {
      const showOrbit = planet.data?.isDwarfPlanet
        ? host.showOrbits && host.showDwarfPlanets
        : host.showOrbits
      planet.toggleOrbit?.(showOrbit)
      planet.toggleTrails?.(host.showTrails)
    })
    host.comets.forEach((comet) => {
      comet.toggleOrbit?.(host.showOrbits && host.showComets)
    })
    host.spacecrafts.forEach((sc) => {
      sc.toggleOrbit?.(host.showOrbits)
    })
    return
  }

  const relevant = getMissionRelevantBodies(journey.spacecraft)

  // During spacecraft missions:
  // 1. Disable & clear all planetary/moon motion trails so fast multi-year playback never leaves jagged chords.
  // 2. Keep orbit lines only for the mission's participating planets/moons and the active spacecraft itself,
  //    hiding unrelated planets, dwarf planets, moons, comets, and other spacecraft trajectories.
  host.planets.forEach((planet) => {
    planet.toggleTrails?.(false)
    const isMissionPlanet = relevant.planets.has(planet.data?.name)
    const showPlanetOrbit =
      host.showOrbits && isMissionPlanet && (!planet.data?.isDwarfPlanet || host.showDwarfPlanets)
    planet.toggleOrbit?.(showPlanetOrbit)
    planet.moons?.forEach((moon) => {
      const showMoonOrbit = host.showOrbits && relevant.moons.has(moon.data?.name)
      moon.toggleOrbit?.(showMoonOrbit)
    })
  })

  host.comets.forEach((comet) => {
    comet.toggleOrbit?.(false)
  })

  host.spacecrafts.forEach((sc) => {
    const isMissionSc = sc === journey.spacecraft
    sc.toggleOrbit?.(isMissionSc ? host.showOrbits : false)
  })
}

function syncJourneyEphemerisAtProgress(
  host: JourneyControllerHost,
  journey: SpacecraftJourneyState,
  progress: number,
  clearTrails: boolean,
): void {
  host.setInternalJourneySync(true)
  if (clearTrails) {
    host.planets.forEach((planet) => planet.clearTrail?.())
  }
  host.simDate = new Date(computeJourneyDateMs(journey, progress))
  const visualMs = computeJourneyVisualDateMs(journey, progress)
  applyJourneySpacecraftPacing(journey, progress, visualMs)
  if (journey.calmSolarFrame && progress < 1) {
    host.syncEphemerisAtVisualDate(visualMs)
  } else {
    host.syncEphemeris(false)
  }
  host.setInternalJourneySync(false)
}

function applyHostJourneyCamera(
  host: JourneyControllerHost,
  journey: SpacecraftJourneyState,
  rawDelta: number,
  immediate: boolean,
): void {
  applyJourneyCamera({
    journey,
    planets: host.planets,
    camera: host.camera,
    controls: host.controls,
    realisticDistances: host.realisticDistances,
    previousBodyPosition: host.previousBodyPosition,
    setPreviousBodyPosition: (pos) => {
      host.previousBodyPosition = pos
    },
    rawDelta,
    immediate,
  })
}

export function startSceneSpacecraftJourney(
  host: JourneyControllerHost,
  spacecraftName: string,
  launchDate: Date,
  endDate: Date,
  restoreTimeScale?: number,
): boolean {
  const sc = host.spacecrafts.find((s) => s.data?.name === spacecraftName)
  if (!sc || Number.isNaN(launchDate.getTime())) {
    return false
  }

  if (host.spacecraftJourney) {
    host.spacecraftJourney.spacecraft.setJourneyHighlight?.(false)
    host.spacecraftJourney.spacecraft.setJourneyOrbitalOverride?.(null, null)
    host.spacecraftJourney = null
  }
  host.tourMode = false

  if (!host.showSpacecrafts) {
    host.toggleSpacecrafts(true)
  }
  const parentBody = sc.parentCelestialBody as SpacecraftParentLike | undefined
  if (parentBody?.isMoon && !host.showMoons) {
    host.toggleMoons(true)
  }
  host.clearSpacecraftFocusedPreviews(sc)
  sc.setFocusedPreview?.(false)
  sc.ensureModelBuilt?.()
  sc.setJourneyHighlight?.(true)

  const savedScale =
    restoreTimeScale !== undefined && restoreTimeScale > 0
      ? restoreTimeScale
      : host.timeScale > 0
        ? host.timeScale
        : DEFAULT_TIME_SCALE

  host.timeScale = 0
  host.onTimeScaleChange?.(0)

  const journey = createInitialJourneyState({
    sc,
    spacecraftName,
    launchDate,
    endDate,
    savedScale,
  })
  host.spacecraftJourney = journey
  applySceneTraceVisibility(host)

  syncJourneyEphemerisAtProgress(host, journey, 0, true)

  host.focusedBody = sc
  host.surfaceViewBody = null
  host.focusedStar = null
  host.focusedConstellation = null
  host.cameraTransition = null
  host.camera.up.set(0, 1, 0)
  host.spacecrafts.forEach((s) => s.setShadowCasting?.(s === sc))
  if (host.controls) {
    host.controls.autoRotate = false
    host.controls.enabled = true
  }

  applyHostJourneyCamera(host, journey, 0, true)
  host.updateZoomLimits()
  host.finalizeEphemerisSync()
  host.onJourneyStateChange?.(journey)
  return true
}

export function setSceneSpacecraftJourneyPaused(
  host: JourneyControllerHost,
  paused: boolean,
): void {
  const journey = host.spacecraftJourney
  if (!journey) {
    return
  }
  if (!paused && journey.isComplete) {
    host.replaySpacecraftJourney()
    return
  }
  journey.isPaused = paused
  host.markRenderDirty()
  host.onJourneyStateChange?.(journey)
}

export function seekSceneSpacecraftJourney(host: JourneyControllerHost, progress: number): void {
  const journey = host.spacecraftJourney
  if (!journey) {
    return
  }
  const p = Math.max(0, Math.min(1, progress))
  journey.progress = p
  journey.elapsed = p <= 0 ? 0 : journey.holdDuration + p * journey.duration
  journey.isComplete = p >= 1

  syncJourneyEphemerisAtProgress(host, journey, p, false)

  journey.phase = computeJourneyPhase(journey)
  if (!journey.userTookCamera && host.focusedBody === journey.spacecraft) {
    applyHostJourneyCamera(host, journey, 0, true)
  }
  host.finalizeEphemerisSync()
  host.onJourneyStateChange?.(journey)
}

export function replaySceneSpacecraftJourney(host: JourneyControllerHost): void {
  const journey = host.spacecraftJourney
  if (!journey) {
    return
  }
  journey.elapsed = 0
  journey.progress = 0
  journey.isPaused = false
  journey.isComplete = false
  journey.userTookCamera = false
  journey.phase = 'launch'
  journey.spacecraft.setJourneyHighlight?.(true)

  host.timeScale = 0
  host.onTimeScaleChange?.(0)
  if (host.controls) {
    host.controls.autoRotate = false
  }
  host.focusedBody = journey.spacecraft

  syncJourneyEphemerisAtProgress(host, journey, 0, true)

  applyHostJourneyCamera(host, journey, 0, true)
  host.updateZoomLimits()
  host.finalizeEphemerisSync()
  host.onJourneyStateChange?.(journey)
}

export function stopSceneSpacecraftJourney(
  host: JourneyControllerHost,
  restoreClock: boolean = true,
): void {
  const journey = host.spacecraftJourney
  if (!journey) {
    return
  }
  journey.spacecraft.setJourneyHighlight?.(false)
  journey.spacecraft.setJourneyOrbitalOverride?.(null, null)
  const savedScale = journey.restoreTimeScale
  const wasFocused = host.focusedBody === journey.spacecraft
  const atHistoricEnd = journey.endsAtMissionEnd && host.simDate.getTime() >= journey.endMs
  const wasCalmFrame = journey.calmSolarFrame && !journey.isComplete
  host.spacecraftJourney = null
  applySceneTraceVisibility(host)
  host.planets.forEach((planet) => planet.clearTrail?.())
  if (wasCalmFrame) {
    host.syncEphemeris(true)
    if (wasFocused && journey.spacecraft.mesh) {
      journey.spacecraft.mesh.updateWorldMatrix?.(true, false)
      journey.spacecraft.mesh.getWorldPosition(vPos)
      if (host.previousBodyPosition) {
        host.previousBodyPosition.copy(vPos)
      }
    }
  }
  if (restoreClock && !atHistoricEnd && host.timeScale === 0 && savedScale > 0) {
    host.timeScale = savedScale
    host.onTimeScaleChange?.(host.timeScale)
  }
  if (host.controls && wasFocused) {
    host.controls.autoRotate = true
  }
  host.updateZoomLimits()
  host.refreshAllLODs()
  host.markRenderDirty()
  host.onJourneyStateChange?.(null)
}

export function finalizeJourneyStepInUpdate(
  host: JourneyControllerHost,
  journey: SpacecraftJourneyState,
  journeyJustCompleted: boolean,
): void {
  const nextPhase = computeJourneyPhase(journey)
  const phaseChanged = nextPhase !== journey.phase
  journey.phase = nextPhase

  if (journeyJustCompleted) {
    if (!journey.endsAtMissionEnd) {
      host.timeScale = journey.restoreTimeScale
      host.onTimeScaleChange?.(host.timeScale)
    }
    if (host.controls) {
      host.controls.autoRotate = host.focusedBody === journey.spacecraft
    }
    host.updateZoomLimits()
    host.onJourneyStateChange?.(journey)
  } else if (phaseChanged) {
    host.onJourneyStateChange?.(journey)
  }
}
