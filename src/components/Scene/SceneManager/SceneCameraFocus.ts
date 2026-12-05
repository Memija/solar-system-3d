import * as THREE from 'three'

import { TextureGenerator } from '../../../utils/textures/texture-generator'
import type { CelestialBody } from '../CelestialBody'
import type { Spacecraft } from '../Spacecraft'
import {
  findSceneTargetByName,
  getSpacecraftFallbackName,
  getTargetVisualMetrics,
  type SpacecraftParentLike,
} from './SceneBodyLookup'
import type { CameraControllerHost } from './SceneCameraController'
import type { SceneTarget } from './SceneTypes'

const vPos = new THREE.Vector3()

function preloadTargetTextures(host: CameraControllerHost, target: SceneTarget): void {
  if ('data' in target && target.data?.name) {
    TextureGenerator.ensureDeferredLoaded?.(target.data.name, () => {
      host.markRenderDirty()
    })
    if (target.data.name === 'Earth') {
      TextureGenerator.ensureDeferredLoaded?.('EarthClouds', () => {
        host.markRenderDirty()
      })
    }
  }
  if ('moons' in target && Array.isArray(target.moons)) {
    target.moons.forEach((m) => {
      TextureGenerator.ensureDeferredLoaded?.(m.data.name, () => {
        host.markRenderDirty()
      })
    })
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
  preloadTargetTextures(host, target)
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
      duration: 1.2,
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
  host.clearSpacecraftFocusedPreviews()
  host.focusedBody = null
  host.surfaceViewBody = null
  host.previousBodyPosition = null
  host.controls.autoRotate = false
  host.focusedConstellation = null
  host.focusedStar = starMesh
  host.camera.up.set(0, 1, 0)

  const starPos = starMesh.position.clone()
  const cameraPos = starPos.clone().normalize().multiplyScalar(40000)

  if (smooth) {
    host.cameraTransition = {
      startPos: host.camera.position.clone(),
      endPos: cameraPos,
      startTarget: host.controls.target.clone(),
      endTarget: starPos.clone(),
      progress: 0,
      duration: 1.2,
    }
  } else {
    host.camera.position.copy(cameraPos)
    host.controls.target.copy(starPos)
    host.cameraTransition = null
  }

  host.controls.enabled = true
  host.controls.minDistance = 200
  host.controls.maxDistance = 20000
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

  host.clearSpacecraftFocusedPreviews()
  host.focusedBody = null
  host.surfaceViewBody = null
  host.previousBodyPosition = null
  host.controls.autoRotate = false
  host.focusedStar = null
  host.focusedConstellation = name
  host.camera.up.set(0, 1, 0)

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

  if (smooth) {
    host.cameraTransition = {
      startPos: host.camera.position.clone(),
      endPos: targetCamPos,
      startTarget: host.controls.target.clone(),
      endTarget: center.clone(),
      progress: 0,
      duration: 1.2,
    }
  } else {
    host.camera.position.copy(targetCamPos)
    host.controls.target.copy(center)
    host.cameraTransition = null
  }

  host.controls.enabled = true
  host.controls.minDistance = Math.max(distance * 0.1, 100)
  host.controls.maxDistance = Math.max(distance * 3, 100000)
}

function getClosestBodyRadiusAt(planets: CelestialBody[], pos: THREE.Vector3): number {
  let closestRadius = 0
  let minDistanceSq = 10000

  const checkBody = (body: CelestialBody) => {
    if (body.mesh) {
      body.mesh.getWorldPosition(vPos)
      const dSq = pos.distanceToSquared(vPos)
      if (dSq < minDistanceSq) {
        minDistanceSq = dSq
        const scale = body.tiltGroup ? body.tiltGroup.scale.x : 1.0
        closestRadius = body.data.radius * scale
      }
    }
    body.moons.forEach(checkBody)
  }

  planets.forEach(checkBody)
  return closestRadius
}

export function updateCameraZoomLimits(host: CameraControllerHost): void {
  if (!host.controls) {
    return
  }

  if (host.cameraTransition || (host.spacecraftJourney && !host.spacecraftJourney.isComplete)) {
    host.controls.minDistance = 0.0005
    host.controls.maxDistance = 100000
    return
  }

  if (host.focusedConstellation) {
    host.controls.minDistance = Math.max(host.constellationDistance * 0.1, 100)
    host.controls.maxDistance = Math.max(host.constellationDistance * 3, 100000)
    return
  }

  if (host.focusedStar) {
    host.controls.minDistance = 200
    host.controls.maxDistance = 20000
    return
  }

  if (host.focusedBody && host.focusedBody.mesh) {
    const target = host.focusedBody
    const isSun = target.data?.name === 'Sun'
    const hasCustomVisualRadius = typeof (target as Spacecraft).getVisualRadius === 'function'
    const scale =
      'tiltGroup' in target && target.tiltGroup
        ? target.tiltGroup.scale.x
        : target.mesh?.scale?.x || 1.0
    const rawRadius =
      'data' in target && target.data && 'radius' in target.data ? target.data.radius : 0.5
    const visualRadius = hasCustomVisualRadius
      ? (target as Spacecraft).getVisualRadius()
      : rawRadius * scale

    const nearPlane = host.camera?.near ?? 0.0001
    const minFloor = hasCustomVisualRadius
      ? Math.max(nearPlane * 2.5, visualRadius * 0.35)
      : host.realisticDistances
        ? nearPlane * 2.5
        : 0.4
    const surfaceMargin = Math.max(visualRadius * 0.25, nearPlane * 2, minFloor)
    const minDistance = visualRadius + surfaceMargin

    let maxDistance: number
    if (isSun) {
      maxDistance = host.realisticDistances ? 25000 : 5000
    } else if ('tailParticles' in target) {
      maxDistance = host.realisticDistances ? 4000 : 1000
    } else if ('targetBody' in target.data && target.data.targetBody) {
      maxDistance = host.realisticDistances ? 2500 : 600
    } else if ('isMoon' in target && target.isMoon) {
      maxDistance = host.realisticDistances ? 3000 : 800
    } else {
      maxDistance = host.realisticDistances ? 8000 : 1800
    }

    host.controls.minDistance = Math.max(minDistance, nearPlane * 2)
    host.controls.maxDistance = Math.max(maxDistance, host.controls.minDistance * 1.5)
    return
  }

  const sun = host.planets.find((p) => p.data.name === 'Sun')
  const sunScale = sun && sun.tiltGroup ? sun.tiltGroup.scale.x : 1.0
  const sunRadius = (sun ? sun.data.radius : 25) * sunScale

  const targetPos = host.controls.target
  const distFromSun = targetPos.length()

  if (distFromSun < sunRadius * 2) {
    const sunMinFloor = host.realisticDistances ? sunRadius * 1.25 : 30
    host.controls.minDistance = Math.max(sunRadius * 1.25, sunMinFloor)
  } else {
    const closestRadius = getClosestBodyRadiusAt(host.planets, targetPos)
    const freeFloor = host.realisticDistances ? 0.005 : 1.0
    host.controls.minDistance = Math.max(closestRadius * 1.25, freeFloor)
  }

  host.controls.maxDistance = host.realisticDistances ? 25000 : 5000
}
