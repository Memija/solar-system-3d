/**
 * Two-body Keplerian orbital mechanics: Halley anomaly solver, perifocal basis,
 * orbit sampling, and zero-allocation state propagation.
 */

import type { KeplerianState, OrbitalBasis } from '../../types'
import { DEG_TO_RAD, type Point3D, wrapSignedAngle } from './coordinates'

export type { KeplerianState, OrbitalBasis }

export interface KeplerianOrbitPointOptions {
  inclinationDeg?: number
  longitudeOfPerihelionDeg?: number
  longitudeOfAscendingNodeDeg?: number
  precomputedBasis?: OrbitalBasis
}

export interface KeplerianStateParams {
  meanLongitudeRad: number
  semiMajorAxis: number
  trueEccentricity?: number
  useCircularRadius?: boolean
  inclinationDeg?: number
  longitudeOfPerihelionDeg?: number
  longitudeOfAscendingNodeDeg?: number
  dir?: number
  out?: KeplerianState
  precomputedBasis?: OrbitalBasis
}

const MAX_ELLIPTICAL_ECCENTRICITY = 0.999999
const KEPLER_EPSILON = 1e-12
const KEPLER_MAX_ITERATIONS = 20
const KEPLER_MAX_STEP = 0.5

const _sharedBasis: OrbitalBasis = { px: 1, py: 0, pz: 0, qx: 0, qy: 0, qz: -1 }

function clampEccentricity(e: number): number {
  return Math.max(0, Math.min(MAX_ELLIPTICAL_ECCENTRICITY, e))
}

/**
 * Solves Kepler's equation E - e * sin(E) = M for eccentric anomaly E (radians)
 * using Halley's third-order method with a near-parabolic cubic seed near perihelion.
 */
export function solveKepler(M: number, e: number): number {
  if (!Number.isFinite(M) || !Number.isFinite(e)) {
    return 0
  }
  const ecc = clampEccentricity(e)
  if (ecc <= KEPLER_EPSILON) {
    return M
  }

  const mWrap = wrapSignedAngle(M)
  const kOffset = M - mWrap
  const absM = Math.abs(mWrap)

  let E =
    ecc > 0.8 && absM < 0.25
      ? (mWrap < 0 ? -1 : 1) * Math.cbrt(6 * absM)
      : mWrap + ecc * Math.sin(mWrap) + 0.5 * ecc * ecc * Math.sin(2 * mWrap)

  for (let i = 0; i < KEPLER_MAX_ITERATIONS; i++) {
    const sinE = Math.sin(E)
    const cosE = Math.cos(E)
    const f = E - ecc * sinE - mWrap
    if (Math.abs(f) < KEPLER_EPSILON) {
      break
    }

    const df = Math.max(1 - ecc * cosE, KEPLER_EPSILON)
    const d2f = ecc * sinE
    const halleyDenom = df - (f * d2f) / (2 * df)
    const denom = Math.abs(halleyDenom) > KEPLER_EPSILON ? halleyDenom : df
    const dE = Math.max(-KEPLER_MAX_STEP, Math.min(KEPLER_MAX_STEP, f / denom))

    E -= dE
    if (Math.abs(dE) < KEPLER_EPSILON) {
      break
    }
  }
  return kOffset + E
}

/**
 * Computes the 3D orthonormal perifocal basis vectors P (toward periapsis) and
 * Q (90 deg prograde in orbital plane) in Three.js J2000 Ecliptic coordinates.
 */
export function getOrbitalBasis(
  inclinationDeg: number = 0,
  longitudeOfPerihelionDeg: number = 0,
  longitudeOfAscendingNodeDeg: number = 0,
  out: OrbitalBasis = { px: 1, py: 0, pz: 0, qx: 0, qy: 0, qz: -1 },
): OrbitalBasis {
  const inc = inclinationDeg * DEG_TO_RAD
  const argPeri = (longitudeOfPerihelionDeg - longitudeOfAscendingNodeDeg) * DEG_TO_RAD
  const bigOmega = longitudeOfAscendingNodeDeg * DEG_TO_RAD

  const cosO = Math.cos(bigOmega)
  const sinO = Math.sin(bigOmega)
  const cosW = Math.cos(argPeri)
  const sinW = Math.sin(argPeri)
  const cosI = Math.cos(inc)
  const sinI = Math.sin(inc)

  out.px = cosW * cosO - sinW * sinO * cosI
  out.py = sinW * sinI
  out.pz = -(cosW * sinO + sinW * cosO * cosI)

  out.qx = -sinW * cosO - cosW * sinO * cosI
  out.qy = cosW * sinI
  out.qz = -(-sinW * sinO + cosW * cosO * cosI)

  return out
}

/**
 * Computes a point along the 3D orbit curve at eccentric/parametric angle E in [0, 2*PI].
 */
export function computeKeplerianOrbitPoint(
  E: number,
  semiMajorAxis: number,
  eccentricity: number,
  options: KeplerianOrbitPointOptions = {},
  out: Point3D = { x: 0, y: 0, z: 0 },
): Point3D {
  const basis =
    options.precomputedBasis ??
    getOrbitalBasis(
      options.inclinationDeg ?? 0,
      options.longitudeOfPerihelionDeg ?? 0,
      options.longitudeOfAscendingNodeDeg ?? 0,
      _sharedBasis,
    )
  const e = clampEccentricity(eccentricity)
  const b = semiMajorAxis * Math.sqrt(Math.max(0, 1 - e * e))
  const xp = semiMajorAxis * (Math.cos(E) - e)
  const yp = b * Math.sin(E)

  out.x = basis.px * xp + basis.qx * yp
  out.y = basis.py * xp + basis.qy * yp
  out.z = basis.pz * xp + basis.qz * yp
  return out
}

/**
 * Computes the 3D Keplerian position and normalized orbital velocity tangent vector
 * from mean longitude L (radians) with zero heap allocations when `out` is provided.
 */
export function computeKeplerianState(params: KeplerianStateParams): KeplerianState {
  const {
    meanLongitudeRad,
    semiMajorAxis,
    trueEccentricity = 0,
    useCircularRadius = false,
    inclinationDeg = 0,
    longitudeOfPerihelionDeg = 0,
    longitudeOfAscendingNodeDeg = 0,
    dir = 1,
    precomputedBasis,
  } = params
  const out = params.out ?? { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 }
  const basis =
    precomputedBasis ??
    getOrbitalBasis(
      inclinationDeg,
      longitudeOfPerihelionDeg,
      longitudeOfAscendingNodeDeg,
      _sharedBasis,
    )

  const M = wrapSignedAngle(meanLongitudeRad - longitudeOfPerihelionDeg * DEG_TO_RAD)
  const e = clampEccentricity(trueEccentricity)
  const E = e > 0 ? solveKepler(M, e) : M
  const cosE = Math.cos(E)
  const sinE = Math.sin(E)
  const sqrtOneMinusESq = Math.sqrt(Math.max(0, 1 - e * e))

  let xp: number
  let yp: number
  let vxp: number
  let vyp: number

  if (useCircularRadius) {
    const rNorm = 1 - e * cosE || 1
    const cosNu = (cosE - e) / rNorm
    const sinNu = (sqrtOneMinusESq * sinE) / rNorm
    xp = semiMajorAxis * cosNu
    yp = semiMajorAxis * sinNu
    vxp = -sinNu * dir
    vyp = cosNu * dir
  } else {
    xp = semiMajorAxis * (cosE - e)
    yp = semiMajorAxis * sqrtOneMinusESq * sinE
    vxp = -sinE * dir
    vyp = sqrtOneMinusESq * cosE * dir
  }

  out.x = basis.px * xp + basis.qx * yp
  out.y = basis.py * xp + basis.qy * yp
  out.z = basis.pz * xp + basis.qz * yp

  const rawTx = basis.px * vxp + basis.qx * vyp
  const rawTy = basis.py * vxp + basis.qy * vyp
  const rawTz = basis.pz * vxp + basis.qz * vyp
  const tLen = Math.hypot(rawTx, rawTy, rawTz) || 1

  out.tx = rawTx / tLen
  out.ty = rawTy / tLen
  out.tz = rawTz / tLen

  return out
}
