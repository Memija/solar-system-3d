import type * as THREE from 'three'

import type { CameraControllerHost } from './SceneCameraController'
import type { SurfaceLookState } from './SceneSurfaceView'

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

export function setCameraViewportFramingOffset(params: {
  camera: THREE.PerspectiveCamera
  framing: ViewportFramingState
  offsetX: number
  offsetY: number
  immediate: boolean
  suppressOffset: boolean
}): void {
  const { camera, framing, offsetX, offsetY, immediate, suppressOffset } = params
  const nextX = Number.isFinite(offsetX) ? offsetX : 0
  const nextY = Number.isFinite(offsetY) ? offsetY : 0
  framing.targetX = nextX
  framing.targetY = nextY
  if (immediate) {
    framing.currentX = nextX
    framing.currentY = nextY
    applyCameraViewportFraming(camera, framing, 0, suppressOffset)
  }
}
