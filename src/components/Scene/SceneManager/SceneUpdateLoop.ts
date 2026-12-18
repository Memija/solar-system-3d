import * as THREE from 'three'

import { EventBus } from '../../../store'
import { CelestialBody } from '../CelestialBody'
import {
  type ShadowScheduleParams,
  updatePointLightShadowSchedule,
} from './astronomy/SceneEphemeris'
import {
  applyCameraViewportFraming,
  stepSceneCamera,
  type StepSceneCameraParams,
} from './camera/SceneCameraController'
import {
  finalizeJourneyStepInUpdate,
  type JourneyControllerHost,
} from './controllers/SceneJourneyController'
import {
  applyJourneySpacecraftPacing,
  computeJourneyDateMs,
  computeJourneyVisualDateMs,
} from './controllers/SceneJourneyMath'
import { syncLineBatcherWithCamera } from './rendering/SceneRendererSetup'
import { stepAdaptiveResolution } from './rendering/SceneViewportAdapter'
import type { SceneLifecycleHost, SceneRuntimeState } from './SceneLifecycle'
import { EARTH_YEAR_SIM_SECONDS, YEAR_MS } from './SceneTypes'

// Module-level scratch parameter objects reused each frame to avoid hot-loop GC churn
const scratchStepCameraParams: Partial<StepSceneCameraParams> = {}
const scratchShadowScheduleParams: Partial<ShadowScheduleParams> = {}

export interface SceneUpdateHost extends SceneLifecycleHost, JourneyControllerHost {
  clock: THREE.Clock
  tourMode: boolean
  tourTargets: string[]
  tourIndex: number
  tourTimer: number
  tourInterval: number
  adaptiveResolution: boolean
  isRenderDirty: () => boolean
  setRenderDirty: (dirty: boolean) => void
}

export function runSceneUpdateFrame(host: SceneUpdateHost, rt: SceneRuntimeState): void {
  const rawDelta = Math.min(host.clock.getDelta(), 0.1)
  const deltaTime = rawDelta * host.timeScale

  const journey = host.spacecraftJourney
  const journeyPlaying = Boolean(journey && !journey.isPaused && !journey.isComplete)
  let journeyJustCompleted = false

  if (journeyPlaying && journey) {
    journey.elapsed += rawDelta
    const p =
      journey.elapsed <= journey.holdDuration
        ? 0
        : Math.min(1, (journey.elapsed - journey.holdDuration) / Math.max(0.1, journey.duration))
    journey.progress = p
    host.simDate.setTime(computeJourneyDateMs(journey, p))
    if (p >= 1) {
      journey.isComplete = true
      journey.phase = journey.endsAtMissionEnd ? 'ended' : 'arrived'
      journeyJustCompleted = true
    }
  } else {
    const yearsPassed = deltaTime / EARTH_YEAR_SIM_SECONDS
    host.simDate.setTime(host.simDate.getTime() + yearsPassed * YEAR_MS)
  }

  const simTimePassed = host.getSimTimePassed()

  // During multi-year Earth-orbiter journeys (ISS, Hubble, JWST post-L2), drive planetary positions
  // along a calm seasonal arc ending at exact endMs so Earth doesn't whip 28-36x around the Sun.
  let ephemerisSimTimePassed = simTimePassed
  if (journeyPlaying && journey && !journeyJustCompleted) {
    const visualDateMs = computeJourneyVisualDateMs(journey, journey.progress)
    const visualYearsSince2000 = (visualDateMs - host.baseDate.getTime()) / YEAR_MS
    ephemerisSimTimePassed = visualYearsSince2000 * EARTH_YEAR_SIM_SECONDS
    applyJourneySpacecraftPacing(journey, journey.progress, visualDateMs)
  } else if (journeyJustCompleted && journey) {
    journey.spacecraft.setJourneyOrbitalOverride?.(null, null)
  }

  if (host.tourMode) {
    host.tourTimer += rawDelta
    if (host.tourTimer >= host.tourInterval) {
      host.tourTimer = 0
      host.tourIndex = (host.tourIndex + 1) % host.tourTargets.length
      const targetName = host.tourTargets[host.tourIndex]
      host.focusOnBody(targetName)
      EventBus.emit('tour-focus', targetName)
    }
  }

  const effectiveRawDelta = host.timeScale > 0 || journeyPlaying ? rawDelta : 0
  rt.starfieldHandle?.update(rawDelta)

  const shouldUpdateEphemeris =
    host.timeScale !== 0 ||
    journeyPlaying ||
    simTimePassed !== rt.lastUpdatedSimTime ||
    host.realisticDistances !== rt.lastUpdatedRealisticDistances

  if (shouldUpdateEphemeris) {
    rt.lastUpdatedSimTime = simTimePassed
    rt.lastUpdatedRealisticDistances = host.realisticDistances

    CelestialBody.advanceVelocityPulse?.(effectiveRawDelta)
    CelestialBody.journeySmoothSpin = Boolean(journeyPlaying && !journeyJustCompleted)
    try {
      host.planets.forEach((planet) => {
        planet.update(deltaTime, ephemerisSimTimePassed, effectiveRawDelta)
      })
    } finally {
      CelestialBody.journeySmoothSpin = false
    }

    if (
      host.habitableZoneMesh &&
      host.showHabitableZone &&
      host.habitableZoneMesh.material instanceof THREE.ShaderMaterial
    ) {
      host.habitableZoneMesh.material.uniforms.time.value += effectiveRawDelta * 0.3
    }
    if (host.showComets) {
      host.comets.forEach((comet) => {
        comet.update(deltaTime, ephemerisSimTimePassed, effectiveRawDelta)
      })
    }
    if (host.showSpacecrafts) {
      host.spacecrafts.forEach((sc) => {
        sc.update(deltaTime, ephemerisSimTimePassed, host.simDate, effectiveRawDelta)
      })
    }
    host.syncBelts(ephemerisSimTimePassed, false)
  }

  if (journeyPlaying && journey) {
    finalizeJourneyStepInUpdate(host, journey, journeyJustCompleted)
  }

  scratchStepCameraParams.host = host
  scratchStepCameraParams.lookState = rt.surfaceLookState
  scratchStepCameraParams.lastFreeZoomTarget = rt.lastFreeZoomTarget
  scratchStepCameraParams.rawDelta = rawDelta
  scratchStepCameraParams.journeyPlaying = journeyPlaying
  stepSceneCamera(scratchStepCameraParams as StepSceneCameraParams)

  const framingChanged = applyCameraViewportFraming(
    host.camera,
    rt.viewportFraming,
    rawDelta,
    Boolean(host.surfaceViewBody),
  )

  const cameraMoved =
    host.camera.position.distanceToSquared(rt.lastRenderedCamPos) > 1e-12 ||
    1 - Math.abs(host.camera.quaternion.dot(rt.lastRenderedCamQuat)) > 1e-12
  const isActiveOrDirty =
    host.timeScale !== 0 ||
    journeyPlaying ||
    host.cameraTransition !== null ||
    host.tourMode ||
    shouldUpdateEphemeris ||
    cameraMoved ||
    framingChanged ||
    host.isRenderDirty()

  if (!isActiveOrDirty) {
    // When paused with a stationary camera and no dirty scene state, throttle keep-alive
    // redraws (for subtle background starfield twinkle) to ~4 Hz instead of 60-240 Hz.
    rt.idleAccumulatedTime += rawDelta
    if (rt.idleAccumulatedTime < 0.25) {
      return
    }
    rt.idleAccumulatedTime = 0
  } else {
    rt.idleAccumulatedTime = 0
  }
  host.setRenderDirty(false)
  rt.lastRenderedCamPos.copy(host.camera.position)
  rt.lastRenderedCamQuat.copy(host.camera.quaternion)

  if (isActiveOrDirty && host.adaptiveResolution && rawDelta > 0) {
    if (
      stepAdaptiveResolution(
        rt.adaptiveState,
        host.renderer,
        host.composer,
        host.bloomPass,
        rawDelta * 1000,
      )
    ) {
      host.setRenderDirty(true)
    }
  }

  host.updateMeasurement()
  host.refreshAllLODs()

  scratchShadowScheduleParams.renderer = host.renderer
  scratchShadowScheduleParams.planets = host.planets
  scratchShadowScheduleParams.spacecrafts = host.spacecrafts
  scratchShadowScheduleParams.focusedBody = host.focusedBody
  scratchShadowScheduleParams.simTimePassed = simTimePassed
  scratchShadowScheduleParams.state = rt.shadowState
  updatePointLightShadowSchedule(scratchShadowScheduleParams as ShadowScheduleParams)

  // Reset renderer stats manually before render so PerformanceMonitor captures full scene calls & triangles
  host.renderer.info?.reset?.()
  // World matrices are updated once here (scene.matrixWorldAutoUpdate is off) so the line batcher
  // sees this frame's transforms before mirroring orbit paths & trails into merged draw calls.
  host.scene.updateMatrixWorld?.()
  syncLineBatcherWithCamera(host.lineBatcher, host.camera, host.controls)
  // Always render through the composer (a disabled bloom pass is simply skipped). Rendering
  // directly to the canvas would require a second set of shader program variants (tone mapping
  // + sRGB output baked in), causing a multi-second compile stall whenever bloom is toggled.
  host.composer.render()
}
