import * as THREE from 'three'

import {
  computeKeplerianState,
  type KeplerianState,
  solveKepler,
} from '../../../../utils/astronomy'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import { getVoyagerSpec } from '../../Spacecraft/trajectory/SpacecraftVoyagerMath'
import {
  type AstronomicalPositionTarget,
  AU_SCENE_UNITS,
  EARTH_YEAR_SIM_SECONDS,
  YEAR_MS,
} from '../SceneTypes'
import { findCelestialBodyByName } from './SceneBodyLookup'

const scratchKeplerState: KeplerianState = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 }
const TWO_PI = Math.PI * 2

export interface AstronomicalContext {
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  simDate: Date
  baseDate: Date
}

export function getPlanetPositionAtDate(params: {
  planets: CelestialBody[]
  baseDate: Date
  realisticDistances: boolean
  bodyName: string
  dateMs: number
  out: THREE.Vector3
}): boolean {
  const { planets, baseDate, realisticDistances, bodyName, dateMs, out } = params
  const body = planets.find((p) => p.data.name === bodyName)
  if (!body || !body.data || body.data.distance === 0) {
    return false
  }
  const dir = body.data.retrograde ? -1 : 1
  const speed = body.data.period === 0 ? 0 : (dir / body.data.period) * 0.5
  const yearsSince2000 = (dateMs - baseDate.getTime()) / YEAR_MS
  const simTimePassed = yearsSince2000 * EARTH_YEAR_SIM_SECONDS
  const baseAngle = typeof body.data.baseLongitude === 'number' ? body.data.baseLongitude : 0
  const angle = (((baseAngle + speed * simTimePassed) % TWO_PI) + TWO_PI) % TWO_PI
  const a =
    realisticDistances && body.data.distanceAU
      ? body.data.distanceAU * AU_SCENE_UNITS
      : body.data.distance
  const st = computeKeplerianState({
    meanLongitudeRad: angle,
    semiMajorAxis: a,
    trueEccentricity: body.data.eccentricity ?? 0,
    useCircularRadius: !realisticDistances,
    inclinationDeg: body.data.inclination ?? 0,
    longitudeOfPerihelionDeg: body.data.longitudeOfPerihelion ?? 0,
    longitudeOfAscendingNodeDeg: body.data.longitudeOfAscendingNode ?? 0,
    dir,
    out: scratchKeplerState,
  })
  out.set(st.x, st.y, st.z)
  return true
}

function computeBodyKeplerAU(body: CelestialBody, outVec: THREE.Vector3): THREE.Vector3 {
  const a = body.data.distanceAU ?? (body.data.distance ?? 0) / AU_SCENE_UNITS
  if (a === 0) {
    return outVec.set(0, 0, 0)
  }
  const st = computeKeplerianState({
    meanLongitudeRad: body.angle ?? 0,
    semiMajorAxis: a,
    trueEccentricity: body.data.eccentricity ?? 0,
    useCircularRadius: false,
    inclinationDeg: body.data.inclination ?? 0,
    longitudeOfPerihelionDeg: body.data.longitudeOfPerihelion ?? 0,
    longitudeOfAscendingNodeDeg: body.data.longitudeOfAscendingNode ?? 0,
    dir: body.data.retrograde ? -1 : 1,
    out: scratchKeplerState,
  })
  return outVec.set(st.x, st.y, st.z)
}

function computeCometAU(comet: Comet, outVec: THREE.Vector3): THREE.Vector3 {
  const a = comet.data.distanceAU || comet.data.semiMajorAxis / 13
  const e = comet.e ?? comet.data.eccentricity ?? 0
  const b = a * Math.sqrt(Math.max(0, 1 - e * e))
  const E = solveKepler(comet.angle ?? 0, e)
  const x = a * (Math.cos(E) - e)
  const z = -b * Math.sin(E)
  const incRad = THREE.MathUtils.degToRad(comet.data.inclination ?? 0)
  const argPeriRad = THREE.MathUtils.degToRad(comet.data.argumentOfPeriapsis ?? 0)
  const ascNodeRad = THREE.MathUtils.degToRad(comet.data.longitudeOfAscendingNode ?? 0)

  if (incRad !== 0 || argPeriRad !== 0 || ascNodeRad !== 0) {
    const cosY = Math.cos(argPeriRad)
    const sinY = Math.sin(argPeriRad)
    const x1 = x * cosY + z * sinY
    const z1 = -x * sinY + z * cosY
    const cosX = Math.cos(incRad)
    const sinX = Math.sin(incRad)
    const y2 = -z1 * sinX
    const z2 = z1 * cosX
    if (ascNodeRad !== 0) {
      const cosO = Math.cos(ascNodeRad)
      const sinO = Math.sin(ascNodeRad)
      return outVec.set(x1 * cosO + z2 * sinO, y2, -x1 * sinO + z2 * cosO)
    }
    return outVec.set(x1, y2, z2)
  }
  return outVec.set(x, 0, z)
}

function computeEscapingSpacecraftAU(
  sc: Spacecraft,
  simDate: Date,
  baseDate: Date,
  outVec: THREE.Vector3,
): THREE.Vector3 {
  const launchMs = sc.data.launchDate ? new Date(sc.data.launchDate).getTime() : NaN
  const scName = sc.data.name || ''
  const isVoyager = scName.includes('Voyager 1') || scName.includes('Voyager 2')

  if (!Number.isNaN(launchMs) && simDate) {
    const yearsSinceLaunch = Math.max(0, (simDate.getTime() - launchMs) / YEAR_MS)
    if (isVoyager) {
      const spec = getVoyagerSpec(scName)
      const radialDistAU = 1.0 + yearsSinceLaunch * spec.auPerYear
      outVec.set(
        radialDistAU * spec.cosEl * Math.cos(spec.azimuth),
        radialDistAU * spec.sinEl,
        radialDistAU * spec.cosEl * Math.sin(spec.azimuth),
      )
    } else {
      const speed = (sc.data.speed || 1) * 5
      const effectiveSimTimePassed = yearsSinceLaunch * EARTH_YEAR_SIM_SECONDS
      outVec.set(
        ((sc.data.distance ?? 0) + speed * effectiveSimTimePassed) / AU_SCENE_UNITS,
        0,
        (speed * 0.5 * effectiveSimTimePassed) / AU_SCENE_UNITS,
      )
    }
  } else {
    const speed = (sc.data.speed || 1) * 5
    const yearsSince2000 = (simDate.getTime() - baseDate.getTime()) / YEAR_MS
    const simTimePassed = yearsSince2000 * EARTH_YEAR_SIM_SECONDS
    outVec.set(
      ((sc.data.distance ?? 0) + speed * simTimePassed) / AU_SCENE_UNITS,
      0,
      (speed * 0.5 * simTimePassed) / AU_SCENE_UNITS,
    )
  }

  if (sc.data.inclination) {
    const incRad = THREE.MathUtils.degToRad(sc.data.inclination)
    const cosX = Math.cos(incRad)
    const sinX = Math.sin(incRad)
    const vy = outVec.y
    const vz = outVec.z
    outVec.y = vy * cosX - vz * sinX
    outVec.z = vy * sinX + vz * cosX
  }
  return outVec
}

function computeOrbitalSpacecraftAU(
  ctx: AstronomicalContext,
  sc: Spacecraft,
  outVec: THREE.Vector3,
): THREE.Vector3 {
  const targetBodyName = sc.data.targetBody || 'Earth'
  const parentBody = findCelestialBodyByName(ctx.planets, targetBodyName)

  let parentX = 0
  let parentY = 0
  let parentZ = 0
  if (parentBody) {
    getAstronomicalPositionAU(ctx, parentBody, outVec)
    parentX = outVec.x
    parentY = outVec.y
    parentZ = outVec.z
  }

  const a = sc.data.distanceAU ?? (sc.data.distance ?? 0) / AU_SCENE_UNITS
  const e = sc.data.eccentricity ?? 0
  const b = a * Math.sqrt(Math.max(0, 1 - e * e))
  const angle = sc.angle ?? 0
  let localX = 0
  let localZ = 0
  if (e > 0) {
    const E = solveKepler(angle, e)
    localX = a * (Math.cos(E) - e)
    localZ = -b * Math.sin(E)
  } else {
    localX = Math.cos(angle) * a
    localZ = -Math.sin(angle) * a
  }

  let localY = 0
  if (sc.data.inclination) {
    const incRad = THREE.MathUtils.degToRad(sc.data.inclination)
    localY = -localZ * Math.sin(incRad)
    localZ = localZ * Math.cos(incRad)
  }
  return outVec.set(parentX + localX, parentY + localY, parentZ + localZ)
}

export function getAstronomicalPositionAU(
  ctx: AstronomicalContext,
  target: AstronomicalPositionTarget,
  outVec: THREE.Vector3,
): THREE.Vector3 {
  if (!target) {
    return outVec.set(0, 0, 0)
  }

  const rawName = ('data' in target && target.data?.name) || ('name' in target && target.name) || ''
  if (rawName === 'Sun') {
    return outVec.set(0, 0, 0)
  }

  const planet = ctx.planets.find(
    (p) => p === target || (rawName !== '' && p.data?.name === rawName),
  )
  if (planet && planet.data) {
    return computeBodyKeplerAU(planet, outVec)
  }

  for (const p of ctx.planets) {
    const moon = p.moons?.find((m) => m === target || (rawName !== '' && m.data?.name === rawName))
    if (moon && moon.data) {
      getAstronomicalPositionAU(ctx, p, outVec)
      const parentX = outVec.x
      const parentY = outVec.y
      const parentZ = outVec.z
      const a = moon.data.distanceAU ?? (moon.data.distance ?? 0) / AU_SCENE_UNITS
      const st = computeKeplerianState({
        meanLongitudeRad: moon.angle ?? 0,
        semiMajorAxis: a,
        trueEccentricity: moon.data.eccentricity ?? 0,
        useCircularRadius: false,
        inclinationDeg: moon.data.inclination ?? 0,
        longitudeOfPerihelionDeg: moon.data.longitudeOfPerihelion ?? 0,
        longitudeOfAscendingNodeDeg: moon.data.longitudeOfAscendingNode ?? 0,
        dir: moon.data.retrograde ? -1 : 1,
        out: scratchKeplerState,
      })
      return outVec.set(parentX + st.x, parentY + st.y, parentZ + st.z)
    }
  }

  const comet = ctx.comets.find((c) => c === target || (rawName !== '' && c.data?.name === rawName))
  if (comet && comet.data) {
    return computeCometAU(comet, outVec)
  }

  const sc = ctx.spacecrafts.find(
    (s) => s === target || (rawName !== '' && s.data?.name === rawName),
  )
  if (sc && sc.data) {
    if (sc.data.escaping) {
      return computeEscapingSpacecraftAU(sc, ctx.simDate, ctx.baseDate, outVec)
    }
    return computeOrbitalSpacecraftAU(ctx, sc, outVec)
  }

  if ('mesh' in target && target.mesh) {
    target.mesh.updateWorldMatrix?.(true, false)
    target.mesh.getWorldPosition(outVec)
  } else if ('orbitGroup' in target && target.orbitGroup) {
    target.orbitGroup.updateWorldMatrix?.(true, false)
    target.orbitGroup.getWorldPosition(outVec)
  } else {
    outVec.set(0, 0, 0)
  }
  return outVec.divideScalar(AU_SCENE_UNITS)
}
