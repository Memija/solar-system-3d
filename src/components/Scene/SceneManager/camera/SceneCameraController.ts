import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import { getSpacecraftFallbackName, isUnlaunchedSpacecraft } from '../astronomy/SceneBodyLookup'
import { applyJourneyCamera, type JourneyCameraParams } from '../controllers/SceneJourneyCamera'
import {
  type CameraTransitionState,
  easeInOutCubic,
  type SceneTarget,
  type SpacecraftJourneyState,
} from '../SceneTypes'
import {
  type SurfaceLookState,
  type SurfaceViewCameraParams,
  updateSurfaceViewCamera,
} from './SceneSurfaceView'

export {
  applyCameraViewportFraming,
  createViewportFramingState,
  detachSceneCamera,
  setCameraViewportFramingOffset,
  type ViewportFramingState,
} from './SceneCameraViewport'

const vPos = new THREE.Vector3()
const vDelta = new THREE.Vector3()
const vOffset = new THREE.Vector3()
const vOldFocusPos = new THREE.Vector3()
const vOldTransPos = new THREE.Vector3()

let activeJourneyHost: CameraControllerHost | null = null
function setActiveJourneyPrevPos(pos: THREE.Vector3): void {
  if (activeJourneyHost) {
    activeJourneyHost.previousBodyPosition = pos
  }
}

// Module-level scratch parameter objects reused inside hot per-frame stepSceneCamera()
const scratchSurfaceParams: Partial<SurfaceViewCameraParams> = {}
const scratchJourneyParams: Partial<JourneyCameraParams> = {
  setPreviousBodyPosition: setActiveJourneyPrevPos,
  immediate: false,
}

export interface StepSceneCameraParams {
  host: CameraControllerHost
  lookState: SurfaceLookState
  lastFreeZoomTarget: THREE.Vector3
  rawDelta: number
  journeyPlaying: boolean
}

export interface CameraControllerHost {
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  renderer: THREE.WebGLRenderer
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  constellationManager: ConstellationManager
  simDate: Date
  realisticDistances: boolean
  tourMode: boolean
  showSpacecrafts: boolean
  showMoons: boolean
  showDwarfPlanets: boolean
  showComets: boolean
  focusedBody: SceneTarget | null
  surfaceViewBody: CelestialBody | null
  focusedStar: THREE.Object3D | null
  focusedConstellation: string | null
  constellationDistance: number
  previousBodyPosition: THREE.Vector3 | null
  cameraTransition: CameraTransitionState | null
  spacecraftJourney: SpacecraftJourneyState | null
  markRenderDirty: () => void
  getSimTimePassed: () => number
  stopSpacecraftJourney: (restoreClock: boolean) => void
  clearSpacecraftFocusedPreviews: (except?: Spacecraft) => void
  toggleSpacecrafts: (visible: boolean) => void
  toggleMoons: (visible: boolean) => void
  toggleDwarfPlanets: (visible: boolean) => void
  toggleComets: (visible: boolean) => void
  toggleConstellations: (visible?: boolean) => boolean
  focusOnBody: (name: string, smooth?: boolean) => void
  updateZoomLimits: () => void
  refreshAllLODs: () => void
}

function updatePreviousBodyPosition(host: CameraControllerHost, nextPos: THREE.Vector3): void {
  if (host.previousBodyPosition) {
    host.previousBodyPosition.copy(nextPos)
  } else {
    host.previousBodyPosition = nextPos.clone()
  }
}

export function rotatePlanarOffsetForJump(
  oldPos: THREE.Vector3,
  newPos: THREE.Vector3,
  offset: THREE.Vector3,
): void {
  const oldPlanarSq = oldPos.x * oldPos.x + oldPos.z * oldPos.z
  const newPlanarSq = newPos.x * newPos.x + newPos.z * newPos.z
  if (oldPlanarSq <= 1e-4 || newPlanarSq <= 1e-4) {
    return
  }
  const dTheta = Math.atan2(newPos.z, newPos.x) - Math.atan2(oldPos.z, oldPos.x)
  if (Math.abs(dTheta) <= 1e-7) {
    return
  }
  const cosA = Math.cos(dTheta)
  const sinA = Math.sin(dTheta)
  const ox = offset.x
  const oz = offset.z
  offset.x = ox * cosA - oz * sinA
  offset.z = ox * sinA + oz * cosA
}

export function createSceneOrbitControls(host: CameraControllerHost): OrbitControls {
  const controls = new OrbitControls(host.camera, host.renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.autoRotate = false
  controls.enableZoom = true
  controls.enablePan = true
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN,
  }
  controls.addEventListener('start', () => {
    host.cameraTransition = null
    if (host.spacecraftJourney && !host.spacecraftJourney.userTookCamera) {
      host.spacecraftJourney.userTookCamera = true
      if (host.focusedBody?.mesh) {
        host.focusedBody.mesh.updateWorldMatrix?.(true, false)
        host.focusedBody.mesh.getWorldPosition(vPos)
        updatePreviousBodyPosition(host, vPos)
      }
    }
    host.markRenderDirty()
    host.updateZoomLimits()
  })
  controls.addEventListener?.('change', () => {
    host.markRenderDirty()
  })
  return controls
}

export function capturePreJumpPositions(host: CameraControllerHost): {
  hasOldFocusedPos: boolean
  hasOldTransitionPos: boolean
} {
  let hasOldFocusedPos = false
  if (host.focusedBody?.mesh) {
    if ('ensureTransformUpToDate' in host.focusedBody) {
      host.focusedBody.ensureTransformUpToDate?.()
    }
    host.focusedBody.mesh.updateWorldMatrix?.(true, false)
    host.focusedBody.mesh.getWorldPosition(vOldFocusPos)
    hasOldFocusedPos = true
  }
  let hasOldTransitionPos = false
  if (host.cameraTransition?.targetBody?.mesh) {
    if ('ensureTransformUpToDate' in host.cameraTransition.targetBody) {
      host.cameraTransition.targetBody.ensureTransformUpToDate?.()
    }
    host.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false)
    host.cameraTransition.targetBody.mesh.getWorldPosition(vOldTransPos)
    hasOldTransitionPos = true
  }
  return { hasOldFocusedPos, hasOldTransitionPos }
}

export function adjustCameraAfterDateJump(
  host: CameraControllerHost,
  lookState: SurfaceLookState,
  preJump: { hasOldFocusedPos: boolean; hasOldTransitionPos: boolean },
): void {
  if (isUnlaunchedSpacecraft(host.focusedBody, host.spacecrafts)) {
    host.focusOnBody(getSpacecraftFallbackName(host.focusedBody), false)
    return
  }
  if (
    host.cameraTransition?.targetBody &&
    isUnlaunchedSpacecraft(host.cameraTransition.targetBody, host.spacecrafts)
  ) {
    host.focusOnBody(getSpacecraftFallbackName(host.cameraTransition.targetBody), true)
    return
  }
  if (host.surfaceViewBody?.mesh) {
    updateSurfaceViewCamera({
      target: host.surfaceViewBody,
      camera: host.camera,
      controls: host.controls,
      realisticDistances: host.realisticDistances,
      lookState,
    })
    return
  }
  if (host.cameraTransition?.targetBody?.mesh && host.cameraTransition.endOffset) {
    host.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false)
    host.cameraTransition.targetBody.mesh.getWorldPosition(host.cameraTransition.endTarget)
    if (preJump.hasOldTransitionPos) {
      rotatePlanarOffsetForJump(
        vOldTransPos,
        host.cameraTransition.endTarget,
        host.cameraTransition.endOffset,
      )
    }
    host.cameraTransition.endPos
      .copy(host.cameraTransition.endTarget)
      .add(host.cameraTransition.endOffset)
    updatePreviousBodyPosition(host, host.cameraTransition.endTarget)
    if (host.camera && host.controls) {
      const ease = easeInOutCubic(Math.min(host.cameraTransition.progress, 1))
      host.camera.position.lerpVectors(
        host.cameraTransition.startPos,
        host.cameraTransition.endPos,
        ease,
      )
      host.controls.target.lerpVectors(
        host.cameraTransition.startTarget,
        host.cameraTransition.endTarget,
        ease,
      )
      host.controls.update()
    }
    return
  }
  if (host.focusedBody?.mesh) {
    host.focusedBody.mesh.updateWorldMatrix?.(true, false)
    host.focusedBody.mesh.getWorldPosition(vPos)
    const refOldPos = preJump.hasOldFocusedPos ? vOldFocusPos : host.previousBodyPosition
    if (refOldPos && host.camera) {
      vOffset.copy(host.camera.position).sub(refOldPos)
      rotatePlanarOffsetForJump(refOldPos, vPos, vOffset)
      host.camera.position.copy(vPos).add(vOffset)
    }
    updatePreviousBodyPosition(host, vPos)
    if (host.controls) {
      host.controls.target.copy(vPos)
      host.controls.update()
    }
  }
}

export function stepSceneCamera(params: StepSceneCameraParams): void {
  const { host, lookState, lastFreeZoomTarget, rawDelta, journeyPlaying } = params
  const journey = host.spacecraftJourney

  if (host.surfaceViewBody?.mesh) {
    host.controls.enabled = false
    scratchSurfaceParams.target = host.surfaceViewBody
    scratchSurfaceParams.camera = host.camera
    scratchSurfaceParams.controls = host.controls
    scratchSurfaceParams.realisticDistances = host.realisticDistances
    scratchSurfaceParams.lookState = lookState
    updateSurfaceViewCamera(scratchSurfaceParams as SurfaceViewCameraParams)
    return
  }

  if (
    journeyPlaying &&
    journey &&
    !journey.userTookCamera &&
    host.focusedBody === journey.spacecraft
  ) {
    activeJourneyHost = host
    scratchJourneyParams.journey = journey
    scratchJourneyParams.planets = host.planets
    scratchJourneyParams.camera = host.camera
    scratchJourneyParams.controls = host.controls
    scratchJourneyParams.realisticDistances = host.realisticDistances
    scratchJourneyParams.previousBodyPosition = host.previousBodyPosition
    scratchJourneyParams.rawDelta = rawDelta
    try {
      applyJourneyCamera(scratchJourneyParams as JourneyCameraParams)
    } finally {
      activeJourneyHost = null
    }
    host.controls.enabled = true
    host.controls.update()
    return
  }

  if (
    journey &&
    journey.isPaused &&
    !journey.isComplete &&
    !journey.userTookCamera &&
    host.focusedBody === journey.spacecraft
  ) {
    host.controls.enabled = true
    host.controls.update()
    return
  }

  if (host.cameraTransition) {
    host.cameraTransition.progress += rawDelta / host.cameraTransition.duration
    const p = Math.min(host.cameraTransition.progress, 1)
    const ease = easeInOutCubic(p)

    // Track moving celestial bodies live throughout the 1.2s camera flight so high-speed orbits never snap on arrival
    if (host.cameraTransition.targetBody?.mesh && host.cameraTransition.endOffset) {
      host.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false)
      host.cameraTransition.targetBody.mesh.getWorldPosition(host.cameraTransition.endTarget)
      host.cameraTransition.endPos
        .copy(host.cameraTransition.endTarget)
        .add(host.cameraTransition.endOffset)
      updatePreviousBodyPosition(host, host.cameraTransition.endTarget)
    }

    host.camera.position.lerpVectors(
      host.cameraTransition.startPos,
      host.cameraTransition.endPos,
      ease,
    )
    host.controls.target.lerpVectors(
      host.cameraTransition.startTarget,
      host.cameraTransition.endTarget,
      ease,
    )

    if (p >= 1) {
      host.cameraTransition = null
      host.updateZoomLimits()
    }
    host.controls.enabled = true
    host.controls.update()
    return
  }

  if (host.focusedBody?.mesh) {
    host.focusedBody.mesh.updateWorldMatrix?.(true, false)
    host.focusedBody.mesh.getWorldPosition(vPos)

    if (host.previousBodyPosition) {
      vDelta.copy(vPos).sub(host.previousBodyPosition)
      host.camera.position.add(vDelta)
      host.previousBodyPosition.copy(vPos)
    } else {
      host.previousBodyPosition = vPos.clone()
    }

    host.controls.target.copy(vPos)
    host.controls.enabled = true
    host.controls.update()
    return
  }

  host.controls.enabled = true
  host.previousBodyPosition = null
  if (host.controls.target.distanceToSquared(lastFreeZoomTarget) > 0.25) {
    lastFreeZoomTarget.copy(host.controls.target)
    host.updateZoomLimits()
  }
  host.controls.update()
}
