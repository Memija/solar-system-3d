import * as THREE from 'three'

import type { Spacecraft } from '../../Spacecraft'
import {
  findSceneTargetByName,
  getSpacecraftFallbackName,
  getTargetVisualMetrics,
  preloadTargetTextures,
  type SpacecraftParentLike,
} from '../astronomy/SceneBodyLookup'
import type { CameraControllerHost } from './SceneCameraController'
import { getConstellationZoomLimits, STAR_ZOOM_LIMITS } from './SceneZoomLimits'

export { updateCameraZoomLimits } from './SceneZoomLimits'

const vPos = new THREE.Vector3()
const CAMERA_TRANSITION_DURATION = 1.2

function clearNonBodyFocusState(host: CameraControllerHost): void {
  host.clearSpacecraftFocusedPreviews()
  host.spacecrafts.forEach((sc) => sc.setShadowCasting?.(false))
  host.focusedBody = null
  host.surfaceViewBody = null
  host.previousBodyPosition = null
  host.controls.autoRotate = false
  host.camera.up.set(0, 1, 0)
}

function applyCameraPose(
  host: CameraControllerHost,
  targetCamPos: THREE.Vector3,
  targetLookAt: THREE.Vector3,
  smooth: boolean,
): void {
  if (smooth) {
    host.cameraTransition = {
      startPos: host.camera.position.clone(),
      endPos: targetCamPos,
      startTarget: host.controls.target.clone(),
      endTarget: targetLookAt.clone(),
      progress: 0,
      duration: CAMERA_TRANSITION_DURATION,
    }
  } else {
    host.camera.position.copy(targetCamPos)
    host.controls.target.copy(targetLookAt)
    host.cameraTransition = null
  }
}

export function focusCameraOnBody(
  host: CameraControllerHost,
  name: string,
  smooth: boolean = true,
): void {
  if (host.spacecraftJourney && host.spacecraftJourney.spacecraftName !== name) {
    host.stopSpacecraftJourney(true)
  }
  host.markRenderDirty()

  const target = findSceneTargetByName(host.planets, host.comets, host.spacecrafts, name)
  if (!target || !target.mesh) {
    return
  }

  if (host.spacecrafts.includes(target as Spacecraft)) {
    const sc = target as Spacecraft
    host.clearSpacecraftFocusedPreviews()
    if (!host.showSpacecrafts) {
      host.toggleSpacecrafts(true)
    }
    const parentBody = sc.parentCelestialBody as SpacecraftParentLike | undefined
    if (parentBody?.isMoon && !host.showMoons) {
      host.toggleMoons(true)
    }
    // Never materialize a spacecraft in 3D space before its launch date or after its mission end date.
    // Instead, smoothly focus its host celestial body while keeping simDate unchanged so the dossier's
    // "Jump to Launch Date" button can replay the historical mission on demand.
    const simMs = host.simDate.getTime()
    const isOutsideMissionWindow =
      (typeof sc.launchTimestamp === 'number' && simMs < sc.launchTimestamp) ||
      (typeof sc.endTimestamp === 'number' && simMs > sc.endTimestamp)
    if (isOutsideMissionWindow) {
      sc.setFocusedPreview?.(false)
      sc.update(0, host.getSimTimePassed(), host.simDate, 0)
      host.focusOnBody(getSpacecraftFallbackName(sc), smooth)
      return
    }
  } else {
    host.clearSpacecraftFocusedPreviews()
    if ('data' in target && 'isDwarfPlanet' in target.data && target.data.isDwarfPlanet) {
      if (!host.showDwarfPlanets) {
        host.toggleDwarfPlanets?.(true)
      }
    }
    if ('isMoon' in target && target.isMoon && !host.showMoons) {
      host.toggleMoons?.(true)
    }
    if ('tailParticles' in target && !host.showComets) {
      host.toggleComets?.(true)
    }
  }

  if ('ensureModelBuilt' in target) {
    target.ensureModelBuilt?.()
  }
  preloadTargetTextures(target, host.markRenderDirty)
  if ('ensureTransformUpToDate' in target) {
    target.ensureTransformUpToDate?.()
  }
  target.mesh.updateWorldMatrix?.(true, false)
  target.mesh.getWorldPosition(vPos)

  const { hasCustomVisualRadius, hasRadius, scale, visualRadius } = getTargetVisualMetrics(
    target,
    host.realisticDistances,
  )

  let distance =
    hasRadius || hasCustomVisualRadius
      ? visualRadius * 4.5
      : host.realisticDistances
        ? Math.max(0.012, scale * 2.5)
        : 2.5

  // Ringed worlds get slightly wider framing so entire ring plane fits inside viewport
  if ('rings' in target.data && target.data.rings) {
    distance = visualRadius * 5.6
  }

  // Comets need wider framing to showcase ion & dust tails
  if ('tailParticles' in target) {
    distance = Math.max(distance, host.realisticDistances ? 16 : 40)
  }

  // Compensate for narrow horizontal FOV on portrait phones/tablets so planets and
  // wide ring planes (e.g. Saturn) fit cleanly inside the viewport without side cropping
  const viewportAspect = host.camera?.aspect
  if (typeof viewportAspect === 'number' && viewportAspect > 0 && viewportAspect < 0.85) {
    const portraitScale = Math.min(1.9, 0.85 / Math.max(viewportAspect, 0.42))
    distance *= portraitScale
  }

  // Frame the sunlit 3/4 hemisphere rather than landing on the pitch-black night side!
  const endOffset = new THREE.Vector3()
  const isSun = target.data.name === 'Sun'
  const planarDistSq = vPos.x * vPos.x + vPos.z * vPos.z

  if (!isSun && planarDistSq > 1e-4) {
    const invLen = 1 / Math.sqrt(planarDistSq)
    const toSunX = -vPos.x * invLen
    const toSunZ = -vPos.z * invLen
    // Rotate 41 deg in azimuth from sub-solar line so sunlit day side, golden terminator, and city-lit night crescent are all clearly visible
    const angle = 0.72
    const cosA = Math.cos(angle)
    const sinA = Math.sin(angle)
    const dirX = toSunX * cosA - toSunZ * sinA
    const dirZ = toSunX * sinA + toSunZ * cosA
    endOffset.set(dirX * distance, distance * 0.38, dirZ * distance)
  } else {
    endOffset.set(distance * 0.85, distance * 0.42, distance * 0.85)
  }

  const targetCamPos = vPos.clone().add(endOffset)

  if (smooth && host.focusedBody !== target) {
    host.cameraTransition = {
      startPos: host.camera.position.clone(),
      endPos: targetCamPos,
      startTarget: host.controls.target.clone(),
      endTarget: vPos.clone(),
      targetBody: target,
      endOffset,
      progress: 0,
      duration: CAMERA_TRANSITION_DURATION,
    }
  } else {
    host.camera.position.copy(targetCamPos)
    host.controls.target.copy(vPos)
    host.cameraTransition = null
  }

  host.focusedBody = target
  host.surfaceViewBody = null
  host.focusedStar = null
  host.focusedConstellation = null
  host.camera.up.set(0, 1, 0)

  host.spacecrafts.forEach((sc) => sc.setShadowCasting?.(sc === target))
  if (host.renderer?.shadowMap) {
    host.renderer.shadowMap.needsUpdate = true
  }

  host.previousBodyPosition = vPos.clone()

  host.controls.enabled = true
  host.controls.autoRotate = true
  host.controls.autoRotateSpeed = 0.5

  host.updateZoomLimits()
  if (!smooth) {
    host.refreshAllLODs()
  }
}

export function focusCameraOnStar(
  host: CameraControllerHost,
  starMesh: THREE.Object3D,
  smooth: boolean = true,
): void {
  if (host.spacecraftJourney) {
    host.stopSpacecraftJourney(true)
  }
  host.markRenderDirty()
  clearNonBodyFocusState(host)
  host.focusedConstellation = null
  host.focusedStar = starMesh

  const starPos = starMesh.position.clone()
  const cameraPos = starPos.clone().normalize().multiplyScalar(40000)

  applyCameraPose(host, cameraPos, starPos, smooth)

  host.controls.enabled = true
  host.controls.minDistance = STAR_ZOOM_LIMITS.min
  host.controls.maxDistance = STAR_ZOOM_LIMITS.max
}

export function focusCameraOnConstellation(
  host: CameraControllerHost,
  name: string,
  smooth: boolean = true,
): void {
  const group = host.constellationManager.constellationMeshes.find((g) => g.userData.name === name)
  if (!group) {
    return
  }
  if (host.spacecraftJourney) {
    host.stopSpacecraftJourney(true)
  }
  host.markRenderDirty()

  if (!host.constellationManager.isVisible) {
    host.toggleConstellations(true)
  }

  const box = new THREE.Box3().setFromObject(group)
  const center = new THREE.Vector3()
  box.getCenter(center)

  const sphere = new THREE.Sphere()
  box.getBoundingSphere(sphere)

  clearNonBodyFocusState(host)
  host.focusedStar = null
  host.focusedConstellation = name

  const vFov = host.camera.fov * (Math.PI / 180)
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * host.camera.aspect)
  const minFov = Math.min(vFov, hFov)

  const padding = 1.7
  const distance = (sphere.radius * padding) / Math.sin(minFov / 2)
  host.constellationDistance = distance

  const dir = center.clone().normalize()
  const targetCamPos = center.clone().sub(dir.clone().multiplyScalar(distance))

  if (targetCamPos.length() < 50) {
    targetCamPos.add(new THREE.Vector3(60, 60, 0))
  }

  applyCameraPose(host, targetCamPos, center, smooth)

  const limits = getConstellationZoomLimits(distance)
  host.controls.enabled = true
  host.controls.minDistance = limits.min
  host.controls.maxDistance = limits.max
}
