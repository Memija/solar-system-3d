import * as THREE from 'three'

import type { SpacecraftData } from '../../../../types'
import {
  setTransitLinePointWorld,
  tryUpdateApolloOutbound,
  tryUpdateApolloReturn,
  updateJwstTransfer,
} from './SpacecraftCislunarTransit'
import {
  computeOrbitalAngleStep,
  computeOrbitalLocalPosition,
  EARTH_YEAR_SIM_SECONDS,
  normalizeAngle,
  type OrbitalAngleStepInput,
  type OrbitalLocalPositionInput,
  smoothstep,
  TAU,
  TRANSIT_LINE_SAMPLES,
  unwrapProgradeDelta,
  YEAR_MS,
} from './SpacecraftOrbit'

export interface SpacecraftTrajectoryCallbacks {
  getEarthWorldPosition?: (out: THREE.Vector3) => boolean
  getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
  getTargetBodyWorldPosition?: (out: THREE.Vector3) => boolean
  getTargetPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
}

export interface OrbitalMotionTarget {
  readonly data: SpacecraftData
  readonly launchTimestamp: number | null
  readonly arrivalTimestamp: number | null
  readonly returnStartTimestamp: number | null
  readonly endTimestamp: number | null
  readonly realisticDistances: boolean
  readonly isOutsideMissionWindow: boolean
  readonly spacecraftEnabled: boolean
  readonly journeyAngleOverride: number | null
  readonly journeyLaunchAscent: number | null
  readonly baseGroup: THREE.Group
  readonly orbitGroup: THREE.Group
  readonly mesh: THREE.Group
  readonly orbitLine: THREE.LineLoop | null
  readonly transitLine: THREE.Line | null
  angle: number
  isInTransit: boolean
  isReturning: boolean
  transitProgress: number
}

export interface OrbitalStepParams {
  deltaTime: number
  simTimePassed?: number
  simDate?: Date
  simMs: number
  isBeforeLaunch: boolean
  isAfterEnd: boolean
  semiMajorAxis: number
  orbitEnabled: boolean
  callbacks: SpacecraftTrajectoryCallbacks
}

const _vLaunchEarth = new THREE.Vector3()
const _vTargetWorld = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()
const _vTransitLocal = new THREE.Vector3()
const _vTransitEntry = new THREE.Vector3()

const _angleStepInput: OrbitalAngleStepInput = {
  currentAngle: 0,
  baseLongitude: 0,
  period: 1,
  deltaTime: 0,
  simTimePassed: undefined,
  simDate: undefined,
  launchTimestamp: null,
  endTimestamp: null,
  journeyAngleOverride: null,
  isOutsideMissionWindow: false,
  isBeforeLaunch: false,
  isAfterEnd: false,
}
const _angleStepOut = { angle: 0, speed: 0 }

const _localPosInput: OrbitalLocalPositionInput = {
  name: '',
  semiMajorAxis: 0,
  eccentricity: 0,
  realisticDistances: false,
  angle: 0,
  isOutsideMissionWindow: false,
  arrivalTimestamp: null,
  endTimestamp: null,
  journeyLaunchAscent: null,
  simMs: NaN,
}
const _localPosOut = { a: 0, x: 0, z: 0 }
const _transitFrame = { speed: 0, semiMajorAxis: 0, localX: 0, localZ: 0, u: 0 }

function tryUpdateCassiniOutbound(target: OrbitalMotionTarget, params: OrbitalStepParams): boolean {
  const { callbacks } = params
  if (
    !target.data.name.includes('Cassini') ||
    target.launchTimestamp === null ||
    target.arrivalTimestamp === null ||
    !callbacks.getEarthPositionAtDate ||
    !callbacks.getEarthPositionAtDate(target.launchTimestamp, _vLaunchEarth)
  ) {
    return false
  }

  const hasTarget =
    (callbacks.getTargetPositionAtDate &&
      callbacks.getTargetPositionAtDate(target.arrivalTimestamp, _vTargetWorld)) ||
    (callbacks.getTargetBodyWorldPosition && callbacks.getTargetBodyWorldPosition(_vTargetWorld))
  if (!hasTarget) {
    return false
  }

  const { speed, semiMajorAxis, localX, localZ, u } = _transitFrame
  // 6.7-year fixed heliocentric Lambert-style intercept spiral from Earth (1997-10-15) to Saturn (2004-07-01)
  target.baseGroup.updateWorldMatrix?.(true, false)
  const entryWorld = _vTransitEntry
  if (callbacks.getTargetPositionAtDate) {
    const arrivalYears = (target.arrivalTimestamp - target.launchTimestamp) / YEAR_MS
    const arrivalAngle = normalizeAngle(
      (target.data.baseLongitude || 0) + speed * arrivalYears * EARTH_YEAR_SIM_SECONDS,
    )
    entryWorld
      .copy(_vTargetWorld)
      .add(
        _vTransitLocal.set(
          Math.cos(arrivalAngle) * semiMajorAxis,
          0,
          -Math.sin(arrivalAngle) * semiMajorAxis,
        ),
      )
  } else {
    entryWorld.set(localX, 0, localZ)
    target.baseGroup.localToWorld(entryWorld)
  }

  const p0 = _vLaunchEarth
  const e0r = Math.max(0.01, Math.hypot(p0.x, p0.z))
  const toSunX = -p0.x / e0r
  const toSunZ = -p0.z / e0r
  const progX = p0.z / e0r
  const progZ = -p0.x / e0r
  const clear = target.realisticDistances ? 0.04 : 3.2
  const startX = p0.x + (progX * 0.88 + toSunX * 0.47) * clear
  const startZ = p0.z + (progZ * 0.88 + toSunZ * 0.47) * clear
  const r0 = Math.hypot(startX, startZ)
  const theta0 = Math.atan2(startZ, startX)
  const r1 = Math.hypot(entryWorld.x, entryWorld.z)
  const theta1 = Math.atan2(entryWorld.z, entryWorld.x)

  let dTheta = unwrapProgradeDelta(theta1 - theta0)
  if (Math.abs(dTheta) < Math.PI * 0.55) {
    dTheta -= TAU
  }

  const su = smoothstep(u)
  const ru = r0 + (r1 - r0) * su
  const thu = theta0 + dTheta * u
  _vTransitPoint.set(ru * Math.cos(thu), p0.y + (entryWorld.y - p0.y) * su, ru * Math.sin(thu))
  _vTransitLocal.copy(_vTransitPoint)
  target.baseGroup.worldToLocal(_vTransitLocal)
  target.orbitGroup.position.copy(_vTransitLocal)
  target.mesh.rotation.y = target.angle

  if (target.transitLine) {
    const posAttr = target.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * u
      const st = smoothstep(t)
      const rt = r0 + (r1 - r0) * st
      const tht = theta0 + dTheta * t
      _vTransitPoint.set(rt * Math.cos(tht), p0.y + (entryWorld.y - p0.y) * st, rt * Math.sin(tht))
      setTransitLinePointWorld(target.baseGroup, arr, i, _vTransitPoint)
    }
    target.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    target.transitLine.visible =
      target.spacecraftEnabled && params.orbitEnabled && target.baseGroup.visible
  }
  if (target.orbitLine) {
    target.orbitLine.visible =
      target.spacecraftEnabled && params.orbitEnabled && target.baseGroup.visible && u > 0.9
  }
  return true
}

function tryUpdateMissionTransit(target: OrbitalMotionTarget, params: OrbitalStepParams): boolean {
  const hasTransitWindow =
    !target.isOutsideMissionWindow &&
    target.launchTimestamp !== null &&
    target.arrivalTimestamp !== null &&
    !Number.isNaN(params.simMs) &&
    params.simMs >= target.launchTimestamp &&
    params.simMs < target.arrivalTimestamp

  const hasReturnWindow =
    !target.isOutsideMissionWindow &&
    target.returnStartTimestamp !== null &&
    target.endTimestamp !== null &&
    !Number.isNaN(params.simMs) &&
    params.simMs >= target.returnStartTimestamp &&
    params.simMs <= target.endTimestamp

  target.isReturning = false

  if (
    hasReturnWindow &&
    tryUpdateApolloReturn(target, params, _transitFrame.localX, _transitFrame.localZ)
  ) {
    return true
  }

  if (hasTransitWindow && target.launchTimestamp !== null && target.arrivalTimestamp !== null) {
    const u = Math.max(
      0,
      Math.min(
        1,
        (params.simMs - target.launchTimestamp) /
          (target.arrivalTimestamp - target.launchTimestamp),
      ),
    )
    target.isInTransit = true
    target.transitProgress = u
    _transitFrame.u = u

    if (target.data.name.includes('James Webb')) {
      updateJwstTransfer(target, params.orbitEnabled, _transitFrame.semiMajorAxis, u)
      return true
    }
    if (tryUpdateApolloOutbound(target, params, _transitFrame.localX, _transitFrame.localZ, u)) {
      return true
    }
    if (tryUpdateCassiniOutbound(target, params)) {
      return true
    }
  }

  return false
}

export function stepOrbitalSpacecraft(
  target: OrbitalMotionTarget,
  params: OrbitalStepParams,
): void {
  _angleStepInput.currentAngle = target.angle
  _angleStepInput.baseLongitude = target.data.baseLongitude || 0
  _angleStepInput.period = target.data.period
  _angleStepInput.deltaTime = params.deltaTime
  _angleStepInput.simTimePassed = params.simTimePassed
  _angleStepInput.simDate = params.simDate
  _angleStepInput.launchTimestamp = target.launchTimestamp
  _angleStepInput.endTimestamp = target.endTimestamp
  _angleStepInput.journeyAngleOverride = target.journeyAngleOverride
  _angleStepInput.isOutsideMissionWindow = target.isOutsideMissionWindow
  _angleStepInput.isBeforeLaunch = params.isBeforeLaunch
  _angleStepInput.isAfterEnd = params.isAfterEnd

  const { angle, speed } = computeOrbitalAngleStep(_angleStepInput, _angleStepOut)
  target.angle = angle

  _localPosInput.name = target.data.name
  _localPosInput.semiMajorAxis = params.semiMajorAxis
  _localPosInput.eccentricity = target.data.eccentricity || 0
  _localPosInput.realisticDistances = target.realisticDistances
  _localPosInput.angle = target.angle
  _localPosInput.isOutsideMissionWindow = target.isOutsideMissionWindow
  _localPosInput.arrivalTimestamp = target.arrivalTimestamp
  _localPosInput.endTimestamp = target.endTimestamp
  _localPosInput.journeyLaunchAscent = target.journeyLaunchAscent
  _localPosInput.simMs = params.simMs

  const { a, x, z } = computeOrbitalLocalPosition(_localPosInput, _localPosOut)
  _transitFrame.speed = speed
  _transitFrame.semiMajorAxis = a
  _transitFrame.localX = x
  _transitFrame.localZ = z

  if (tryUpdateMissionTransit(target, params)) {
    return
  }

  target.isInTransit = false
  target.isReturning = false
  target.transitProgress = 1
  target.orbitGroup.position.set(x, 0, z)
  target.mesh.rotation.y = target.angle
  if (target.transitLine) {
    target.transitLine.visible = false
  }
  if (target.orbitLine) {
    target.orbitLine.visible =
      target.spacecraftEnabled &&
      params.orbitEnabled &&
      target.baseGroup.visible &&
      !target.isOutsideMissionWindow
  }
}
