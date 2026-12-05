import * as THREE from 'three'

import type { SpacecraftData } from '../../../types'
import {
  computeOrbitalAngleStep,
  computeOrbitalLocalPosition,
  TRANSIT_LINE_SAMPLES,
} from './SpacecraftOrbit'
import { YEAR_MS } from './SpacecraftVoyagerTrajectory'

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

export interface TransitProgressState {
  isInTransit: boolean
  isReturning: boolean
  transitProgress: number
}

export interface MissionTransitContext {
  name: string
  realisticDistances: boolean
  launchTimestamp: number | null
  arrivalTimestamp: number | null
  returnStartTimestamp: number | null
  endTimestamp: number | null
  baseLongitude: number
  angle: number
  speed: number
  semiMajorAxis: number
  localX: number
  localZ: number
  simMs: number
  isOutsideMissionWindow: boolean
  spacecraftEnabled: boolean
  orbitEnabled: boolean
  baseGroup: THREE.Group
  orbitGroup: THREE.Group
  mesh: THREE.Group
  orbitLine: THREE.LineLoop | null
  transitLine: THREE.Line | null
  getEarthWorldPosition?: (out: THREE.Vector3) => boolean
  getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
  getTargetBodyWorldPosition?: (out: THREE.Vector3) => boolean
  getTargetPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
}

const _vLaunchEarth = new THREE.Vector3()
const _vLiveEarth = new THREE.Vector3()
const _vTargetWorld = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()
const _vTransitLocal = new THREE.Vector3()
const _vTransitCtrl = new THREE.Vector3()
const _vTransitEntry = new THREE.Vector3()
const _vTransitDir = new THREE.Vector3()

function setTransitLinePointWorld(
  baseGroup: THREE.Group,
  arr: Float32Array,
  index: number,
  worldPos: THREE.Vector3,
): void {
  // Convert world coordinate into baseGroup local frame (caller ensures baseGroup world matrix is current)
  _vTransitLocal.copy(worldPos)
  baseGroup.worldToLocal(_vTransitLocal)
  arr[index * 3] = _vTransitLocal.x
  arr[index * 3 + 1] = _vTransitLocal.y
  arr[index * 3 + 2] = _vTransitLocal.z
}

function applyQuadraticBezierTransit(
  ctx: MissionTransitContext,
  pStart: THREE.Vector3,
  pCtrl: THREE.Vector3,
  pEnd: THREE.Vector3,
  smoothU: number,
): void {
  const evalBezier = (t: number, out: THREE.Vector3): void => {
    const inv = 1 - t
    out.set(
      inv * inv * pStart.x + 2 * inv * t * pCtrl.x + t * t * pEnd.x,
      inv * inv * pStart.y + 2 * inv * t * pCtrl.y + t * t * pEnd.y,
      inv * inv * pStart.z + 2 * inv * t * pCtrl.z + t * t * pEnd.z,
    )
  }

  evalBezier(smoothU, _vTransitPoint)
  _vTransitLocal.copy(_vTransitPoint)
  ctx.baseGroup.worldToLocal(_vTransitLocal)
  ctx.orbitGroup.position.copy(_vTransitLocal)

  const tAhead = Math.min(1, smoothU + 0.02)
  evalBezier(tAhead, _vTransitPoint)
  const curX = ctx.orbitGroup.position.x
  const curZ = ctx.orbitGroup.position.z
  _vTransitLocal.copy(_vTransitPoint)
  ctx.baseGroup.worldToLocal(_vTransitLocal)
  const dx = _vTransitLocal.x - curX
  const dz = _vTransitLocal.z - curZ
  if (dx * dx + dz * dz > 1e-8) {
    ctx.mesh.rotation.y = Math.atan2(-dz, dx)
  }

  if (ctx.transitLine) {
    const posAttr = ctx.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      evalBezier((i / samples) * smoothU, _vTransitPoint)
      setTransitLinePointWorld(ctx.baseGroup, arr, i, _vTransitPoint)
    }
    ctx.transitLine.geometry.setDrawRange(0, smoothU > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    ctx.transitLine.visible = ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible
  }
}

function tryUpdateApolloReturn(ctx: MissionTransitContext, state: TransitProgressState): boolean {
  if (
    ctx.returnStartTimestamp === null ||
    ctx.endTimestamp === null ||
    !ctx.name.includes('Apollo 11') ||
    !ctx.getEarthWorldPosition ||
    !ctx.getTargetBodyWorldPosition ||
    !ctx.getEarthWorldPosition(_vLiveEarth) ||
    !ctx.getTargetBodyWorldPosition(_vTargetWorld)
  ) {
    return false
  }

  // Trans-Earth Injection (TEI): curved figure-8 return leg from Moon orbit back to Earth splashdown (1969-07-24)
  const u = Math.max(
    0,
    Math.min(
      1,
      (ctx.simMs - ctx.returnStartTimestamp) /
        Math.max(1, ctx.endTimestamp - ctx.returnStartTimestamp),
    ),
  )
  state.isInTransit = true
  state.isReturning = true
  state.transitProgress = u

  const earthPos = _vLiveEarth
  const moonPos = _vTargetWorld
  ctx.baseGroup.updateWorldMatrix?.(true, false)
  const departWorld = _vTransitEntry.set(ctx.localX, 0, ctx.localZ)
  ctx.baseGroup.localToWorld(departWorld)

  const toEarth = _vTransitDir.subVectors(earthPos, moonPos)
  const distEM = Math.max(0.01, toEarth.length())
  toEarth.divideScalar(distEM)
  const earthClear = ctx.realisticDistances ? 0.014 : 2.3
  const pSplash = _vLaunchEarth
    .copy(earthPos)
    .addScaledVector(toEarth, -Math.min(earthClear, distEM * 0.35))

  // Opposite-flank cislunar control point forms the classic Apollo figure-8 free-return curve
  const perpX = toEarth.z
  const perpZ = -toEarth.x
  const pCtrl = _vTransitCtrl.addVectors(departWorld, pSplash).multiplyScalar(0.5)
  pCtrl.x += perpX * distEM * 0.32
  pCtrl.y -= distEM * 0.05
  pCtrl.z += perpZ * distEM * 0.32

  const smoothU = u * u * (3 - 2 * u)
  applyQuadraticBezierTransit(ctx, departWorld, pCtrl, pSplash, smoothU)

  if (ctx.orbitLine) {
    ctx.orbitLine.visible =
      ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible && u < 0.14
  }
  return true
}

function updateJwstTransfer(ctx: MissionTransitContext, u: number): void {
  // 30-day ballistic outward transfer from low Earth orbit out to Sun-Earth L2
  const rStart = ctx.realisticDistances ? 0.014 : 2.38
  const easeOut = 1 - Math.pow(1 - u, 2.15)
  const rCur = rStart + (ctx.semiMajorAxis - rStart) * easeOut
  const dirX = Math.cos(ctx.angle)
  const dirZ = -Math.sin(ctx.angle)
  const haloY = Math.sin(u * Math.PI) * (ctx.realisticDistances ? 0.004 : 0.22)
  ctx.orbitGroup.position.set(dirX * rCur, haloY, dirZ * rCur)
  ctx.mesh.rotation.y = ctx.angle

  if (ctx.transitLine) {
    const posAttr = ctx.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      const s = (i / samples) * u
      const rs = rStart + (ctx.semiMajorAxis - rStart) * (1 - Math.pow(1 - s, 2.15))
      const ys = Math.sin(s * Math.PI) * (ctx.realisticDistances ? 0.004 : 0.22)
      arr[i * 3] = dirX * rs
      arr[i * 3 + 1] = ys
      arr[i * 3 + 2] = dirZ * rs
    }
    ctx.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    ctx.transitLine.visible = ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible
  }
  if (ctx.orbitLine) {
    ctx.orbitLine.visible =
      ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible && u > 0.85
  }
}

function tryUpdateApolloOutbound(ctx: MissionTransitContext, u: number): boolean {
  if (
    !ctx.name.includes('Apollo 11') ||
    !ctx.getEarthWorldPosition ||
    !ctx.getTargetBodyWorldPosition ||
    !ctx.getEarthWorldPosition(_vLiveEarth) ||
    !ctx.getTargetBodyWorldPosition(_vTargetWorld)
  ) {
    return false
  }

  // 75.8-hour Translunar Injection (TLI) curved arc from Earth parking orbit to Moon orbit
  const earthPos = _vLiveEarth
  const moonPos = _vTargetWorld
  ctx.baseGroup.updateWorldMatrix?.(true, false)
  const entryWorld = _vTransitEntry.set(ctx.localX, 0, ctx.localZ)
  ctx.baseGroup.localToWorld(entryWorld)

  const toMoon = _vTransitDir.subVectors(moonPos, earthPos)
  const distEM = Math.max(0.01, toMoon.length())
  toMoon.divideScalar(distEM)
  const earthClear = ctx.realisticDistances ? 0.014 : 2.38
  const p0 = _vLaunchEarth
    .copy(earthPos)
    .addScaledVector(toMoon, Math.min(earthClear, distEM * 0.35))

  // Prograde curved cislunar control point
  const perpX = toMoon.z
  const perpZ = -toMoon.x
  const pCtrl = _vTransitCtrl.addVectors(p0, entryWorld).multiplyScalar(0.5)
  pCtrl.x += perpX * distEM * 0.34
  pCtrl.y += distEM * 0.06
  pCtrl.z += perpZ * distEM * 0.34

  const smoothU = u * u * (3 - 2 * u)
  applyQuadraticBezierTransit(ctx, p0, pCtrl, entryWorld, smoothU)

  if (ctx.orbitLine) {
    ctx.orbitLine.visible =
      ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible && u > 0.88
  }
  return true
}

function tryUpdateCassiniOutbound(ctx: MissionTransitContext, u: number): boolean {
  if (
    !ctx.name.includes('Cassini') ||
    ctx.launchTimestamp === null ||
    ctx.arrivalTimestamp === null ||
    !ctx.getEarthPositionAtDate ||
    !ctx.getEarthPositionAtDate(ctx.launchTimestamp, _vLaunchEarth)
  ) {
    return false
  }

  const hasTarget =
    (ctx.getTargetPositionAtDate &&
      ctx.getTargetPositionAtDate(ctx.arrivalTimestamp, _vTargetWorld)) ||
    (ctx.getTargetBodyWorldPosition && ctx.getTargetBodyWorldPosition(_vTargetWorld))
  if (!hasTarget) {
    return false
  }

  // 6.7-year fixed heliocentric Lambert-style intercept spiral from Earth (1997-10-15) to Saturn (2004-07-01)
  ctx.baseGroup.updateWorldMatrix?.(true, false)
  const entryWorld = _vTransitEntry
  if (ctx.getTargetPositionAtDate) {
    // Compute Cassini's exact Saturn-orbit insertion point at arrivalTimestamp
    const arrivalYears = (ctx.arrivalTimestamp - ctx.launchTimestamp) / YEAR_MS
    const earthYearInSimSeconds = (2 * Math.PI) / 0.5
    const arrivalAngle =
      (((ctx.baseLongitude + ctx.speed * arrivalYears * earthYearInSimSeconds) % (Math.PI * 2)) +
        Math.PI * 2) %
      (Math.PI * 2)
    const ax = Math.cos(arrivalAngle) * ctx.semiMajorAxis
    const az = -Math.sin(arrivalAngle) * ctx.semiMajorAxis
    entryWorld.copy(_vTargetWorld).add(_vTransitLocal.set(ax, 0, az))
  } else {
    entryWorld.set(ctx.localX, 0, ctx.localZ)
    ctx.baseGroup.localToWorld(entryWorld)
  }

  const p0 = _vLaunchEarth
  const e0r = Math.max(0.01, Math.hypot(p0.x, p0.z))
  // Depart from Earth's sunlit prograde-leading flank so Cassini is clearly visible beside Earth on launch day
  const toSunX = -p0.x / e0r
  const toSunZ = -p0.z / e0r
  const progX = p0.z / e0r
  const progZ = -p0.x / e0r
  const clear = ctx.realisticDistances ? 0.04 : 3.2
  const startX = p0.x + (progX * 0.88 + toSunX * 0.47) * clear
  const startZ = p0.z + (progZ * 0.88 + toSunZ * 0.47) * clear
  const r0 = Math.hypot(startX, startZ)
  const theta0 = Math.atan2(startZ, startX)
  const r1 = Math.hypot(entryWorld.x, entryWorld.z)
  const theta1 = Math.atan2(entryWorld.z, entryWorld.x)

  // Prograde counter-clockwise interplanetary sweep around the Sun (decreasing atan2)
  let dTheta = theta1 - theta0
  while (dTheta > 0) {
    dTheta -= Math.PI * 2
  }
  while (dTheta < -Math.PI * 2) {
    dTheta += Math.PI * 2
  }
  if (Math.abs(dTheta) < Math.PI * 0.55) {
    dTheta -= Math.PI * 2
  }

  const evalSpiral = (t: number, out: THREE.Vector3): void => {
    const s = t * t * (3 - 2 * t)
    const r = r0 + (r1 - r0) * s
    const th = theta0 + dTheta * t
    const y = p0.y + (entryWorld.y - p0.y) * s
    out.set(r * Math.cos(th), y, r * Math.sin(th))
  }

  evalSpiral(u, _vTransitPoint)
  _vTransitLocal.copy(_vTransitPoint)
  ctx.baseGroup.worldToLocal(_vTransitLocal)
  ctx.orbitGroup.position.copy(_vTransitLocal)
  ctx.mesh.rotation.y = ctx.angle

  if (ctx.transitLine) {
    const posAttr = ctx.transitLine.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const samples = TRANSIT_LINE_SAMPLES
    for (let i = 0; i <= samples; i++) {
      evalSpiral((i / samples) * u, _vTransitPoint)
      setTransitLinePointWorld(ctx.baseGroup, arr, i, _vTransitPoint)
    }
    ctx.transitLine.geometry.setDrawRange(0, u > 0.002 ? samples + 1 : 0)
    posAttr.needsUpdate = true
    ctx.transitLine.visible = ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible
  }
  if (ctx.orbitLine) {
    ctx.orbitLine.visible =
      ctx.spacecraftEnabled && ctx.orbitEnabled && ctx.baseGroup.visible && u > 0.9
  }
  return true
}

export function tryUpdateMissionTransit(
  ctx: MissionTransitContext,
  state: TransitProgressState,
): boolean {
  // Authentic Earth-to-destination transfer trajectories between Launch Date and Arrival Date
  // (Apollo 11: Earth -> Moon TLI & Moon -> Earth TEI return; Cassini: Earth -> Saturn cruise; JWST: Earth -> L2)
  const hasTransitWindow =
    !ctx.isOutsideMissionWindow &&
    ctx.launchTimestamp !== null &&
    ctx.arrivalTimestamp !== null &&
    !Number.isNaN(ctx.simMs) &&
    ctx.simMs >= ctx.launchTimestamp &&
    ctx.simMs < ctx.arrivalTimestamp

  const hasReturnWindow =
    !ctx.isOutsideMissionWindow &&
    ctx.returnStartTimestamp !== null &&
    ctx.endTimestamp !== null &&
    !Number.isNaN(ctx.simMs) &&
    ctx.simMs >= ctx.returnStartTimestamp &&
    ctx.simMs <= ctx.endTimestamp

  state.isReturning = false

  if (hasReturnWindow && tryUpdateApolloReturn(ctx, state)) {
    return true
  }

  if (hasTransitWindow && ctx.launchTimestamp !== null && ctx.arrivalTimestamp !== null) {
    const u = Math.max(
      0,
      Math.min(1, (ctx.simMs - ctx.launchTimestamp) / (ctx.arrivalTimestamp - ctx.launchTimestamp)),
    )
    state.isInTransit = true
    state.transitProgress = u

    if (ctx.name.includes('James Webb')) {
      updateJwstTransfer(ctx, u)
      return true
    }
    if (tryUpdateApolloOutbound(ctx, u)) {
      return true
    }
    if (tryUpdateCassiniOutbound(ctx, u)) {
      return true
    }
  }

  return false
}

export function stepOrbitalSpacecraft(
  target: OrbitalMotionTarget,
  params: OrbitalStepParams,
): void {
  const { angle, speed } = computeOrbitalAngleStep({
    currentAngle: target.angle,
    baseLongitude: target.data.baseLongitude || 0,
    period: target.data.period,
    deltaTime: params.deltaTime,
    simTimePassed: params.simTimePassed,
    simDate: params.simDate,
    launchTimestamp: target.launchTimestamp,
    endTimestamp: target.endTimestamp,
    journeyAngleOverride: target.journeyAngleOverride,
    isOutsideMissionWindow: target.isOutsideMissionWindow,
    isBeforeLaunch: params.isBeforeLaunch,
    isAfterEnd: params.isAfterEnd,
  })
  target.angle = angle

  const { a, x, z } = computeOrbitalLocalPosition({
    name: target.data.name,
    semiMajorAxis: params.semiMajorAxis,
    eccentricity: target.data.eccentricity || 0,
    realisticDistances: target.realisticDistances,
    angle: target.angle,
    isOutsideMissionWindow: target.isOutsideMissionWindow,
    arrivalTimestamp: target.arrivalTimestamp,
    endTimestamp: target.endTimestamp,
    journeyLaunchAscent: target.journeyLaunchAscent,
    simMs: params.simMs,
  })

  const handledTransit = tryUpdateMissionTransit(
    {
      name: target.data.name,
      realisticDistances: target.realisticDistances,
      launchTimestamp: target.launchTimestamp,
      arrivalTimestamp: target.arrivalTimestamp,
      returnStartTimestamp: target.returnStartTimestamp,
      endTimestamp: target.endTimestamp,
      baseLongitude: target.data.baseLongitude || 0,
      angle: target.angle,
      speed,
      semiMajorAxis: a,
      localX: x,
      localZ: z,
      simMs: params.simMs,
      isOutsideMissionWindow: target.isOutsideMissionWindow,
      spacecraftEnabled: target.spacecraftEnabled,
      orbitEnabled: params.orbitEnabled,
      baseGroup: target.baseGroup,
      orbitGroup: target.orbitGroup,
      mesh: target.mesh,
      orbitLine: target.orbitLine,
      transitLine: target.transitLine,
      getEarthWorldPosition: params.callbacks.getEarthWorldPosition,
      getEarthPositionAtDate: params.callbacks.getEarthPositionAtDate,
      getTargetBodyWorldPosition: params.callbacks.getTargetBodyWorldPosition,
      getTargetPositionAtDate: params.callbacks.getTargetPositionAtDate,
    },
    target,
  )
  if (handledTransit) {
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
