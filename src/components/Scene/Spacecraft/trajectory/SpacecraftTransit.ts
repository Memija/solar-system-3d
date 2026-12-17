import * as THREE from 'three'

import type { SpacecraftData } from '../../../../types'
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
const _vLiveEarth = new THREE.Vector3()
const _vTargetWorld = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()
const _vTransitLocal = new THREE.Vector3()
const _vTransitCtrl = new THREE.Vector3()
const _vTransitEntry = new THREE.Vector3()
const _vTransitDir = new THREE.Vector3()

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

function evalQuadraticBezier(
  pStart: THREE.Vector3,
  pCtrl: THREE.Vector3,
  pEnd: THREE.Vector3,
  t: number,
  out: THREE.Vector3,
): void {
  const inv = 1 - t
  out.set(
    inv * inv * pStart.x + 2 * inv * t * pCtrl.x + t * t * pEnd.x,
    inv * inv * pStart.y + 2 * inv * t * pCtrl.y + t * t * pEnd.y,
    inv * inv * pStart.z + 2 * inv * t * pCtrl.z + t * t * pEnd.z,
  )
}

function setTransitLinePointWorld(
  baseGroup: THREE.Group,
  arr: Float32Array,
  index: number,
  worldPos: THREE.Vector3,
): void {
  _vTransitLocal.copy(worldPos)
  baseGroup.worldToLocal(_vTransitLocal)
  arr[index * 3] = _vTransitLocal.x
  arr[index * 3 + 1] = _vTransitLocal.y
  arr[index * 3 + 2] = _vTransitLocal.z
}

function applyQuadraticBezierTransit(
  target: OrbitalMotionTarget,
  orbitEnabled: boolean,
  pStart: THREE.Vector3,
  pCtrl: THREE.Vector3,
  pEnd: THREE.Vector3,
  smoothU: number,
): void {
  evalQuadraticBezier(pStart, pCtrl, pEnd, smoothU, _vTransitPoint)
  _vTransitLocal.copy(_vTransitPoint)
  target.baseGroup.worldToLocal(_vTransitLocal)
  target.orbitGroup.position.copy(_vTransitLocal)

  const tAhead = Math.min(1, smoothU + 0.02)
  evalQuadraticBezier(pStart, pCtrl, pEnd, tAhead, _vTransitPoint)
  const curX = target.orbitGroup.position.x
  const curZ = target.orbitGroup.position.z
  _vTransitLocal.copy(_vTransitPoint)
  target.baseGroup.worldToLocal(_vTransitLocal)
  const dx = _vTransitLocal.x - curX
  const dz = _vTransitLocal.z - curZ
  if (dx * dx + dz * dz > 1e-8) {
    target.mesh.rotation.y = Math.atan2(-dz, dx)
  }

  if (target.transitLine) {
    const posAttr = target.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      evalQuadraticBezier(pStart, pCtrl, pEnd, (i / samples) * smoothU, _vTransitPoint)
      setTransitLinePointWorld(target.baseGroup, arr, i, _vTransitPoint)
    }
    target.transitLine.geometry.setDrawRange(0, smoothU > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    target.transitLine.visible =
      target.spacecraftEnabled && orbitEnabled && target.baseGroup.visible
  }
}

function tryUpdateApolloReturn(target: OrbitalMotionTarget, params: OrbitalStepParams): boolean {
  const { callbacks } = params
  if (
    target.returnStartTimestamp === null ||
    target.endTimestamp === null ||
    !target.data.name.includes('Apollo 11') ||
    !callbacks.getEarthWorldPosition ||
    !callbacks.getTargetBodyWorldPosition ||
    !callbacks.getEarthWorldPosition(_vLiveEarth) ||
    !callbacks.getTargetBodyWorldPosition(_vTargetWorld)
  ) {
    return false
  }

  // Trans-Earth Injection (TEI): curved figure-8 return leg from Moon orbit back to Earth splashdown
  const u = Math.max(
    0,
    Math.min(
      1,
      (params.simMs - target.returnStartTimestamp) /
        Math.max(1, target.endTimestamp - target.returnStartTimestamp),
    ),
  )
  target.isInTransit = true
  target.isReturning = true
  target.transitProgress = u

  target.baseGroup.updateWorldMatrix?.(true, false)
  const departWorld = _vTransitEntry.set(_transitFrame.localX, 0, _transitFrame.localZ)
  target.baseGroup.localToWorld(departWorld)

  const toEarth = _vTransitDir.subVectors(_vLiveEarth, _vTargetWorld)
  const distEM = Math.max(0.01, toEarth.length())
  toEarth.divideScalar(distEM)
  const earthClear = target.realisticDistances ? 0.014 : 2.3
  const pSplash = _vLaunchEarth
    .copy(_vLiveEarth)
    .addScaledVector(toEarth, -Math.min(earthClear, distEM * 0.35))

  // Opposite-flank cislunar control point forms the classic Apollo figure-8 free-return curve
  const pCtrl = _vTransitCtrl.addVectors(departWorld, pSplash).multiplyScalar(0.5)
  pCtrl.x += toEarth.z * distEM * 0.32
  pCtrl.y -= distEM * 0.05
  pCtrl.z -= toEarth.x * distEM * 0.32

  applyQuadraticBezierTransit(
    target,
    params.orbitEnabled,
    departWorld,
    pCtrl,
    pSplash,
    smoothstep(u),
  )

  if (target.orbitLine) {
    target.orbitLine.visible =
      target.spacecraftEnabled && params.orbitEnabled && target.baseGroup.visible && u < 0.14
  }
  return true
}

function updateJwstTransfer(
  target: OrbitalMotionTarget,
  orbitEnabled: boolean,
  semiMajorAxis: number,
  u: number,
): void {
  // 30-day ballistic outward transfer from low Earth orbit out to Sun-Earth L2
  const rStart = target.realisticDistances ? 0.014 : 2.38
  const haloAmp = target.realisticDistances ? 0.004 : 0.22
  const rCur = rStart + (semiMajorAxis - rStart) * (1 - Math.pow(1 - u, 2.15))
  const dirX = Math.cos(target.angle)
  const dirZ = -Math.sin(target.angle)
  target.orbitGroup.position.set(dirX * rCur, Math.sin(u * Math.PI) * haloAmp, dirZ * rCur)
  target.mesh.rotation.y = target.angle

  if (target.transitLine) {
    const posAttr = target.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      const s = (i / samples) * u
      const rs = rStart + (semiMajorAxis - rStart) * (1 - Math.pow(1 - s, 2.15))
      arr[i * 3] = dirX * rs
      arr[i * 3 + 1] = Math.sin(s * Math.PI) * haloAmp
      arr[i * 3 + 2] = dirZ * rs
    }
    target.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    target.transitLine.visible =
      target.spacecraftEnabled && orbitEnabled && target.baseGroup.visible
  }
  if (target.orbitLine) {
    target.orbitLine.visible =
      target.spacecraftEnabled && orbitEnabled && target.baseGroup.visible && u > 0.85
  }
}

function tryUpdateApolloOutbound(target: OrbitalMotionTarget, params: OrbitalStepParams): boolean {
  const { callbacks } = params
  if (
    !target.data.name.includes('Apollo 11') ||
    !callbacks.getEarthWorldPosition ||
    !callbacks.getTargetBodyWorldPosition ||
    !callbacks.getEarthWorldPosition(_vLiveEarth) ||
    !callbacks.getTargetBodyWorldPosition(_vTargetWorld)
  ) {
    return false
  }

  const { localX, localZ, u } = _transitFrame
  // 75.8-hour Translunar Injection (TLI) curved arc from Earth parking orbit to Moon orbit
  target.baseGroup.updateWorldMatrix?.(true, false)
  const entryWorld = _vTransitEntry.set(localX, 0, localZ)
  target.baseGroup.localToWorld(entryWorld)

  const toMoon = _vTransitDir.subVectors(_vTargetWorld, _vLiveEarth)
  const distEM = Math.max(0.01, toMoon.length())
  toMoon.divideScalar(distEM)
  const earthClear = target.realisticDistances ? 0.014 : 2.38
  const p0 = _vLaunchEarth
    .copy(_vLiveEarth)
    .addScaledVector(toMoon, Math.min(earthClear, distEM * 0.35))

  // Prograde curved cislunar control point
  const pCtrl = _vTransitCtrl.addVectors(p0, entryWorld).multiplyScalar(0.5)
  pCtrl.x += toMoon.z * distEM * 0.34
  pCtrl.y += distEM * 0.06
  pCtrl.z -= toMoon.x * distEM * 0.34

  applyQuadraticBezierTransit(target, params.orbitEnabled, p0, pCtrl, entryWorld, smoothstep(u))

  if (target.orbitLine) {
    target.orbitLine.visible =
      target.spacecraftEnabled && params.orbitEnabled && target.baseGroup.visible && u > 0.88
  }
  return true
}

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

  if (hasReturnWindow && tryUpdateApolloReturn(target, params)) {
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
    if (tryUpdateApolloOutbound(target, params)) {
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
