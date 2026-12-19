import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../../CelestialBody'
import type { Spacecraft } from '../../Spacecraft'
import { findCelestialBodyByName, preloadTargetTextures } from '../astronomy/SceneBodyLookup'
import type { CameraTransitionState, SceneTarget, SpacecraftJourneyState } from '../SceneTypes'

const vLocalPos = new THREE.Vector3()
const vCamPos = new THREE.Vector3()
const vPlanetPos = new THREE.Vector3()
const vLookTarget = new THREE.Vector3()
const vLocalUp = new THREE.Vector3()
const vZenith = new THREE.Vector3()
const vEast = new THREE.Vector3()
const vNorthTangent = new THREE.Vector3()

const DEFAULT_SURFACE_PITCH = 0.22 // ~12.6 deg above local horizon
const MIN_SURFACE_PITCH = -0.35
const MAX_SURFACE_PITCH = 1.35

export interface SurfaceLookState {
  isSurfaceDragging: boolean
  surfaceLastX: number
  surfaceLastY: number
  surfaceYaw: number
  surfacePitch: number
}

export interface SurfaceLookBindings {
  onPointerDown: (e: PointerEvent) => void
  onPointerMove: (e: PointerEvent) => void
  onPointerUp: (e?: PointerEvent) => void
}

export interface SurfaceViewCameraParams {
  target: CelestialBody
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  realisticDistances: boolean
  lookState: SurfaceLookState
}

export interface SurfaceViewHost {
  planets: CelestialBody[]
  spacecrafts?: Spacecraft[]
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  realisticDistances: boolean
  tourMode: boolean
  showDwarfPlanets: boolean
  showMoons: boolean
  surfaceViewBody: CelestialBody | null
  focusedBody: SceneTarget | null
  previousBodyPosition: THREE.Vector3 | null
  focusedStar: THREE.Object3D | null
  focusedConstellation: string | null
  cameraTransition: CameraTransitionState | null
  spacecraftJourney: SpacecraftJourneyState | null
  markRenderDirty: () => void
  stopSpacecraftJourney: (restoreClock: boolean) => void
  clearSpacecraftFocusedPreviews: () => void
  toggleDwarfPlanets: (visible: boolean) => void
  toggleMoons: (visible: boolean) => void
}

export function createSurfaceLookState(): SurfaceLookState {
  return {
    isSurfaceDragging: false,
    surfaceLastX: 0,
    surfaceLastY: 0,
    surfaceYaw: 0,
    surfacePitch: DEFAULT_SURFACE_PITCH,
  }
}

export function attachSurfaceLookControls(params: {
  domElement: HTMLElement | undefined
  lookState: SurfaceLookState
  hasSurfaceView: () => boolean
  markRenderDirty: () => void
}): SurfaceLookBindings {
  const { domElement, lookState, hasSurfaceView, markRenderDirty } = params

  if (!domElement || typeof domElement.addEventListener !== 'function') {
    return {
      onPointerDown: () => {},
      onPointerMove: () => {},
      onPointerUp: () => {},
    }
  }

  let activePointerId: number | null = null

  const onPointerDown = (e: PointerEvent) => {
    if (!hasSurfaceView() || e.isPrimary === false) {
      return
    }
    activePointerId = e.pointerId
    lookState.isSurfaceDragging = true
    lookState.surfaceLastX = e.clientX
    lookState.surfaceLastY = e.clientY
  }

  const onPointerMove = (e: PointerEvent) => {
    if (
      !hasSurfaceView() ||
      !lookState.isSurfaceDragging ||
      (activePointerId !== null && e.pointerId !== activePointerId)
    ) {
      return
    }
    const dx = e.clientX - lookState.surfaceLastX
    const dy = e.clientY - lookState.surfaceLastY
    lookState.surfaceLastX = e.clientX
    lookState.surfaceLastY = e.clientY
    lookState.surfaceYaw -= dx * 0.004
    const nextPitch = lookState.surfacePitch + dy * 0.003
    lookState.surfacePitch = Math.max(MIN_SURFACE_PITCH, Math.min(MAX_SURFACE_PITCH, nextPitch))
    markRenderDirty()
  }

  const onPointerUp = (e?: PointerEvent) => {
    if (
      e &&
      activePointerId !== null &&
      typeof e.pointerId === 'number' &&
      e.pointerId !== activePointerId
    ) {
      return
    }
    activePointerId = null
    lookState.isSurfaceDragging = false
  }

  domElement.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)

  return { onPointerDown, onPointerMove, onPointerUp }
}

export function updateSurfaceViewCamera(params: SurfaceViewCameraParams): void {
  const { target, camera, controls, realisticDistances, lookState } = params
  if (!target.mesh) {
    return
  }

  if (typeof target.mesh.updateWorldMatrix === 'function') {
    target.mesh.updateWorldMatrix(true, false)
  } else if (typeof target.mesh.updateMatrixWorld === 'function') {
    target.mesh.updateMatrixWorld(true)
  }

  const scale = target.tiltGroup?.scale ? target.tiltGroup.scale.x : 1
  const baseRadius = target.data?.radius || 1
  const actualRadius = baseRadius * scale
  // Scale margin proportionally in realistic mode so observer stands right above the surface/cloud deck
  const worldMargin = realisticDistances ? actualRadius * 0.08 : Math.max(actualRadius * 0.08, 0.35)
  const localDistance = baseRadius + worldMargin / Math.max(1e-6, scale)

  vLocalPos.set(localDistance, 0, 0)
  vCamPos.copy(vLocalPos).applyMatrix4(target.mesh.matrixWorld)
  target.mesh.getWorldPosition(vPlanetPos)

  camera.position.copy(vCamPos)

  // Local surface coordinate frame: Zenith (surface normal), North, and East horizon tangents
  vZenith.copy(vCamPos).sub(vPlanetPos)
  if (vZenith.lengthSq() > 1e-10) {
    vZenith.normalize()
  } else {
    vZenith.set(1, 0, 0)
  }

  vLocalUp.set(0, 1, 0).transformDirection(target.mesh.matrixWorld).normalize()
  vEast.crossVectors(vLocalUp, vZenith)
  if (vEast.lengthSq() < 1e-8) {
    vEast.set(0, 0, 1)
  } else {
    vEast.normalize()
  }
  vNorthTangent.crossVectors(vZenith, vEast).normalize()

  // Look across the curved planetary horizon (interactive yaw + pitch) with Zenith as camera.up
  const cosPitch = Math.cos(lookState.surfacePitch)
  const sinPitch = Math.sin(lookState.surfacePitch)
  vLookTarget
    .set(0, 0, 0)
    .addScaledVector(vEast, Math.cos(lookState.surfaceYaw) * cosPitch)
    .addScaledVector(vNorthTangent, Math.sin(lookState.surfaceYaw) * cosPitch)
    .addScaledVector(vZenith, sinPitch)
    .multiplyScalar(Math.max(10, actualRadius * 20))
    .add(vCamPos)

  camera.up.copy(vZenith)
  camera.lookAt(vLookTarget)
  controls.target.copy(vPlanetPos)
}

function resetSurfaceViewState(host: SurfaceViewHost, lookState: SurfaceLookState): void {
  host.surfaceViewBody = null
  lookState.isSurfaceDragging = false
  host.camera.up.set(0, 1, 0)
  if (host.controls) {
    host.controls.enabled = true
  }
}

export function activateSurfaceView(
  host: SurfaceViewHost,
  lookState: SurfaceLookState,
  name: string,
): boolean {
  host.markRenderDirty()
  // Disallow surface landing on the Sun's gaseous photosphere
  if (!name || name === 'Sun') {
    resetSurfaceViewState(host, lookState)
    return false
  }

  const target = findCelestialBodyByName(host.planets, name)
  if (!target || !target.mesh) {
    resetSurfaceViewState(host, lookState)
    return false
  }

  if (host.spacecraftJourney) {
    host.stopSpacecraftJourney(true)
  }
  host.tourMode = false
  if (target.data?.isDwarfPlanet && !host.showDwarfPlanets) {
    host.toggleDwarfPlanets?.(true)
  }
  if (target.isMoon && !host.showMoons) {
    host.toggleMoons?.(true)
  }
  preloadTargetTextures(target, host.markRenderDirty)
  host.clearSpacecraftFocusedPreviews()
  host.spacecrafts?.forEach((sc) => sc.setShadowCasting?.(false))
  host.surfaceViewBody = target
  lookState.isSurfaceDragging = false
  lookState.surfaceYaw = 0
  lookState.surfacePitch = DEFAULT_SURFACE_PITCH
  host.focusedBody = null
  host.previousBodyPosition = null
  host.focusedStar = null
  host.focusedConstellation = null
  host.cameraTransition = null
  host.controls.enabled = false
  host.controls.autoRotate = false

  updateSurfaceViewCamera({
    target,
    camera: host.camera,
    controls: host.controls,
    realisticDistances: host.realisticDistances,
    lookState,
  })
  return true
}
