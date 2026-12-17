import * as THREE from 'three'

import { markLineBatchable } from '../../../../utils/rendering/line-batcher'
import {
  AU_SCENE_UNITS,
  EARTH_YEAR_SIM_SECONDS,
  SPACECRAFT_LINE_OPACITY,
  YEAR_MS,
} from './SpacecraftOrbit'
import {
  computeVoyagerHelioPos,
  getVoyagerGrandTourWaypoints,
  getVoyagerSpec,
  VOYAGER1_SATURN_MS,
  VOYAGER2_NEPTUNE_MS,
  type VoyagerTrajectoryState,
  type VoyagerWaypoint,
  type VoyagerWaypointsCache,
} from './SpacecraftVoyagerMath'

export {
  computeVoyagerHelioPos,
  getVoyagerGrandTourWaypoints,
  VOYAGER1_SATURN_MS,
  VOYAGER2_NEPTUNE_MS,
}
export type { VoyagerTrajectoryState, VoyagerWaypoint, VoyagerWaypointsCache }

export const ESCAPE_LINE_SAMPLES = 128

export interface EscapingStepTarget {
  readonly data: {
    readonly name: string
    readonly distance: number
    readonly speed?: number
  }
  readonly launchTimestamp: number | null
  readonly voyagerState: VoyagerTrajectoryState
  readonly orbitGroup: THREE.Group
  readonly mesh: THREE.Group
  readonly escapeLine: THREE.Line | null
  isInTransit: boolean
  transitProgress: number
}

const _vTransitPoint = new THREE.Vector3()

export function createEscapeTrajectoryLine(name: string, visible: boolean): THREE.Line | null {
  if (!name.includes('Voyager 1') && !name.includes('Voyager 2')) {
    return null
  }

  const spec = getVoyagerSpec(name)
  const count = ESCAPE_LINE_SAMPLES + 1
  const positions = new Float32Array(count * 3)
  const sx = AU_SCENE_UNITS * spec.cosEl * Math.cos(spec.azimuth)
  const sy = AU_SCENE_UNITS * spec.sinEl
  const sz = AU_SCENE_UNITS * spec.cosEl * Math.sin(spec.azimuth)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = sx
    positions[i * 3 + 1] = sy
    positions[i * 3 + 2] = sz
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setDrawRange(0, 2)
  const material = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: SPACECRAFT_LINE_OPACITY.escape,
    depthWrite: false,
  })
  const escapeLine = new THREE.Line(geometry, material)
  escapeLine.visible = visible
  escapeLine.frustumCulled = false
  escapeLine.matrixAutoUpdate = false
  escapeLine.updateMatrix?.()
  markLineBatchable(escapeLine)
  return escapeLine
}

export function updateEscapeTrajectoryLine(
  state: VoyagerTrajectoryState,
  escapeLine: THREE.Line,
  orbitPosition: THREE.Vector3,
  yearsSinceLaunch?: number,
): void {
  const posAttr = escapeLine.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
  if (!posAttr) {
    return
  }
  const arr = posAttr.array as Float32Array
  const samples = ESCAPE_LINE_SAMPLES

  if (yearsSinceLaunch === undefined) {
    const px = orbitPosition.x
    const py = orbitPosition.y
    const pz = orbitPosition.z
    if (arr[3] !== px || arr[4] !== py || arr[5] !== pz) {
      arr[3] = px
      arr[4] = py
      arr[5] = pz
      escapeLine.geometry.setDrawRange(0, 2)
      posAttr.needsUpdate = true
    }
    return
  }

  if (yearsSinceLaunch <= 1e-4) {
    escapeLine.geometry.setDrawRange(0, 0)
    posAttr.needsUpdate = true
    return
  }

  const spec = getVoyagerSpec(state.name)
  const finalFlybyYr =
    state.launchTimestamp !== null
      ? (spec.finalFlybyMs - state.launchTimestamp) / YEAR_MS
      : spec.fallbackFinalFlybyYr

  const grandTourSplit = Math.min(samples - 16, Math.round(samples * 0.62))
  for (let i = 0; i <= samples; i++) {
    let ySample: number
    if (yearsSinceLaunch <= finalFlybyYr) {
      ySample = (i / samples) * yearsSinceLaunch
    } else if (i <= grandTourSplit) {
      ySample = (i / grandTourSplit) * finalFlybyYr
    } else {
      const frac = (i - grandTourSplit) / (samples - grandTourSplit)
      ySample = finalFlybyYr + (yearsSinceLaunch - finalFlybyYr) * Math.pow(frac, 1.45)
    }
    computeVoyagerHelioPos(state, ySample, _vTransitPoint)
    arr[i * 3] = _vTransitPoint.x
    arr[i * 3 + 1] = _vTransitPoint.y
    arr[i * 3 + 2] = _vTransitPoint.z
  }
  escapeLine.geometry.setDrawRange(0, samples + 1)
  posAttr.needsUpdate = true
}

export function stepEscapingSpacecraft(
  target: EscapingStepTarget,
  deltaTime: number,
  simTimePassed?: number,
  simDate?: Date,
): void {
  const { name, distance, speed: rawSpeed } = target.data
  const speed = (rawSpeed || 1) * 5

  if (simTimePassed !== undefined && simDate && target.launchTimestamp !== null) {
    const yearsSinceLaunch = Math.max(0, (simDate.getTime() - target.launchTimestamp) / YEAR_MS)
    if (name.includes('Voyager 1') || name.includes('Voyager 2')) {
      const spec = getVoyagerSpec(name)
      const grandTourYears = (spec.finalFlybyMs - target.launchTimestamp) / YEAR_MS
      target.isInTransit = yearsSinceLaunch < grandTourYears
      target.transitProgress = Math.min(1, yearsSinceLaunch / Math.max(0.1, grandTourYears))
      computeVoyagerHelioPos(target.voyagerState, yearsSinceLaunch, target.orbitGroup.position)
      target.orbitGroup.updateMatrix?.()
      target.orbitGroup.updateMatrixWorld?.(false)
      const vp = target.orbitGroup.position
      target.mesh.lookAt(vp.x * 2, vp.y * 2, vp.z * 2)
      if (target.escapeLine) {
        updateEscapeTrajectoryLine(
          target.voyagerState,
          target.escapeLine,
          target.orbitGroup.position,
          yearsSinceLaunch,
        )
      }
      return
    }

    const effectiveSimTimePassed = yearsSinceLaunch * EARTH_YEAR_SIM_SECONDS
    target.orbitGroup.position.x = distance + speed * effectiveSimTimePassed
    target.orbitGroup.position.z = speed * 0.5 * effectiveSimTimePassed
    target.mesh.rotation.y = 0.1 * effectiveSimTimePassed
    return
  }

  if (simTimePassed !== undefined) {
    target.orbitGroup.position.x = distance + speed * simTimePassed
    target.orbitGroup.position.z = speed * 0.5 * simTimePassed
    target.mesh.rotation.y = 0.1 * simTimePassed
  } else {
    target.orbitGroup.position.x += speed * deltaTime
    target.orbitGroup.position.z += speed * 0.5 * deltaTime
    target.mesh.rotation.y += 0.1 * deltaTime
  }
}
