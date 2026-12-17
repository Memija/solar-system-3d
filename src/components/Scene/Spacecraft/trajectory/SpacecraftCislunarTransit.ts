import * as THREE from 'three'

import { smoothstep, TRANSIT_LINE_SAMPLES } from './SpacecraftOrbit'
import type { OrbitalMotionTarget, OrbitalStepParams } from './SpacecraftTransit'

const _vLaunchEarth = new THREE.Vector3()
const _vLiveEarth = new THREE.Vector3()
const _vTargetWorld = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()
const _vTransitLocal = new THREE.Vector3()
const _vTransitCtrl = new THREE.Vector3()
const _vTransitEntry = new THREE.Vector3()
const _vTransitDir = new THREE.Vector3()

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

export function setTransitLinePointWorld(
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

export function tryUpdateApolloReturn(
  target: OrbitalMotionTarget,
  params: OrbitalStepParams,
  localX: number,
  localZ: number,
): boolean {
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
  const departWorld = _vTransitEntry.set(localX, 0, localZ)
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

export function tryUpdateApolloOutbound(
  target: OrbitalMotionTarget,
  params: OrbitalStepParams,
  localX: number,
  localZ: number,
  u: number,
): boolean {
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

export function updateJwstTransfer(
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
