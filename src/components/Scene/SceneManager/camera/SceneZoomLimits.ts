import * as THREE from 'three'

import type { CelestialBody } from '../../CelestialBody'
import { getTargetVisualMetrics } from '../astronomy/SceneBodyLookup'
import type { CameraControllerHost } from './SceneCameraController'

const vPos = new THREE.Vector3()

export const STAR_ZOOM_LIMITS = {
  min: 200,
  max: 20000,
} as const

export function getConstellationZoomLimits(distance: number): { min: number; max: number } {
  return {
    min: Math.max(distance * 0.1, 100),
    max: Math.max(distance * 3, 100000),
  }
}

export function getClosestBodyRadiusAt(planets: CelestialBody[], pos: THREE.Vector3): number {
  let closestRadius = 0
  let minDistanceSq = 10000

  const checkBody = (body: CelestialBody) => {
    if (body.mesh) {
      body.mesh.getWorldPosition(vPos)
      const dSq = pos.distanceToSquared(vPos)
      if (dSq < minDistanceSq) {
        minDistanceSq = dSq
        const scale = body.tiltGroup ? body.tiltGroup.scale.x : 1.0
        closestRadius = (body.data?.radius ?? 0) * scale
      }
    }
    body.moons?.forEach(checkBody)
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
    const limits = getConstellationZoomLimits(host.constellationDistance)
    host.controls.minDistance = limits.min
    host.controls.maxDistance = limits.max
    return
  }

  if (host.focusedStar) {
    host.controls.minDistance = STAR_ZOOM_LIMITS.min
    host.controls.maxDistance = STAR_ZOOM_LIMITS.max
    return
  }

  if (host.focusedBody && host.focusedBody.mesh) {
    const target = host.focusedBody
    const isSun = target.data?.name === 'Sun'
    const { hasCustomVisualRadius, visualRadius } = getTargetVisualMetrics(
      target,
      host.realisticDistances,
    )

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

  const sun = host.planets.find((p) => p.data?.name === 'Sun')
  const sunScale = sun?.tiltGroup ? sun.tiltGroup.scale.x : 1.0
  const sunRadius = (sun?.data?.radius ?? 25) * sunScale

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
