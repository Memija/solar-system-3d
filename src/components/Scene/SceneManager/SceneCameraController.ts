import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import { getSpacecraftFallbackName, isUnlaunchedSpacecraft } from './SceneBodyLookup'
import { applyJourneyCamera } from './SceneJourneyMath'
import { type SurfaceLookState, updateSurfaceViewCamera } from './SceneSurfaceView'
import type { CameraTransitionState, SceneTarget, SpacecraftJourneyState } from './SceneTypes'

const vPos = new THREE.Vector3()
const vDelta = new THREE.Vector3()
const vOffset = new THREE.Vector3()
const vOldFocusPos = new THREE.Vector3()
const vOldTransPos = new THREE.Vector3()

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
        if (host.previousBodyPosition) {
          host.previousBodyPosition.copy(vPos)
        } else {
          host.previousBodyPosition = vPos.clone()
        }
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
    if (host.previousBodyPosition) {
      host.previousBodyPosition.copy(host.cameraTransition.endTarget)
    } else {
      host.previousBodyPosition = host.cameraTransition.endTarget.clone()
    }
    if (host.camera && host.controls) {
      const p = Math.min(host.cameraTransition.progress, 1)
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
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
    if (host.previousBodyPosition) {
      host.previousBodyPosition.copy(vPos)
    } else {
      host.previousBodyPosition = vPos.clone()
    }
    if (host.controls) {
      host.controls.target.copy(vPos)
      host.controls.update()
    }
  }
}

export function stepSceneCamera(params: {
  host: CameraControllerHost
  lookState: SurfaceLookState
  lastFreeZoomTarget: THREE.Vector3
  rawDelta: number
  journeyPlaying: boolean
}): void {
  const { host, lookState, lastFreeZoomTarget, rawDelta, journeyPlaying } = params
  const journey = host.spacecraftJourney

  if (host.surfaceViewBody?.mesh) {
    host.controls.enabled = false
    updateSurfaceViewCamera({
      target: host.surfaceViewBody,
      camera: host.camera,
      controls: host.controls,
      realisticDistances: host.realisticDistances,
      lookState,
    })
    return
  }

  if (
    journeyPlaying &&
    journey &&
    !journey.userTookCamera &&
    host.focusedBody === journey.spacecraft
  ) {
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
      immediate: false,
    })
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
    const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2

    // Track moving celestial bodies live throughout the 1.2s camera flight so high-speed orbits never snap on arrival
    if (host.cameraTransition.targetBody?.mesh && host.cameraTransition.endOffset) {
      host.cameraTransition.targetBody.mesh.updateWorldMatrix?.(true, false)
      host.cameraTransition.targetBody.mesh.getWorldPosition(host.cameraTransition.endTarget)
      host.cameraTransition.endPos
        .copy(host.cameraTransition.endTarget)
        .add(host.cameraTransition.endOffset)
      if (host.previousBodyPosition) {
        host.previousBodyPosition.copy(host.cameraTransition.endTarget)
      } else {
        host.previousBodyPosition = host.cameraTransition.endTarget.clone()
      }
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

export function detachSceneCamera(host: CameraControllerHost, lookState: SurfaceLookState): void {
  if (host.spacecraftJourney) {
    host.stopSpacecraftJourney(true)
  }
  host.tourMode = false
  host.clearSpacecraftFocusedPreviews()
  host.focusedBody = null
  host.surfaceViewBody = null
  lookState.isSurfaceDragging = false
  host.previousBodyPosition = null
  host.focusedStar = null
  host.focusedConstellation = null
  host.camera.up.set(0, 1, 0)
  host.controls.enabled = true
  host.controls.autoRotate = false
  host.cameraTransition = null
  host.markRenderDirty()
  host.spacecrafts.forEach((sc) => sc.setShadowCasting?.(false))
  host.updateZoomLimits()
}

export interface ViewportFramingState {
  targetX: number
  targetY: number
  currentX: number
  currentY: number
  appliedWidth: number
  appliedHeight: number
}

export function createViewportFramingState(): ViewportFramingState {
  return {
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    appliedWidth: 0,
    appliedHeight: 0,
  }
}

/**
 * Smoothly shifts the Three.js PerspectiveCamera projection frustum via `setViewOffset`
 * so focused 3D objects sit centered inside the unobstructed viewport region (e.g. above
 * an open mobile portrait bottom sheet or left of a mobile landscape side sheet).
 *
 * Positive `offsetY` shifts the projected target UPWARD on screen; positive `offsetX`
 * shifts it LEFTWARD on screen. Automatically clears the offset when converged to (0, 0).
 */
export function applyCameraViewportFraming(
  camera: THREE.PerspectiveCamera,
  framing: ViewportFramingState,
  rawDelta: number,
  suppressOffset: boolean,
): boolean {
  if (
    !camera ||
    typeof camera.setViewOffset !== 'function' ||
    typeof camera.clearViewOffset !== 'function'
  ) {
    return false
  }

  const goalX = suppressOffset ? 0 : framing.targetX
  const goalY = suppressOffset ? 0 : framing.targetY

  const dx = goalX - framing.currentX
  const dy = goalY - framing.currentY
  const isConverging = Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25

  if (isConverging) {
    const alpha = rawDelta > 0 ? 1 - Math.exp(-rawDelta * 12) : 1
    framing.currentX += dx * alpha
    framing.currentY += dy * alpha
  } else {
    framing.currentX = goalX
    framing.currentY = goalY
  }

  const width = typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 0
  const height = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 0

  const hasOffset = Math.abs(framing.currentX) > 0.25 || Math.abs(framing.currentY) > 0.25
  if (!hasOffset || width <= 0 || height <= 0) {
    if (camera.view?.enabled) {
      camera.clearViewOffset()
      framing.appliedWidth = 0
      framing.appliedHeight = 0
      return true
    }
    return isConverging
  }

  const sizeChanged = framing.appliedWidth !== width || framing.appliedHeight !== height
  if (isConverging || sizeChanged || !camera.view?.enabled) {
    camera.setViewOffset(width, height, framing.currentX, framing.currentY, width, height)
    framing.appliedWidth = width
    framing.appliedHeight = height
    return true
  }
  return false
}
