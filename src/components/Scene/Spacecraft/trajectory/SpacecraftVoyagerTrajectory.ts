import * as THREE from 'three'

import { markLineBatchable } from '../../../../utils/rendering/line-batcher'
import {
  AU_SCENE_UNITS,
  EARTH_YEAR_SIM_SECONDS,
  smoothstep,
  SPACECRAFT_LINE_OPACITY,
  TAU,
  unwrapProgradeDelta,
  YEAR_MS,
} from './SpacecraftOrbit'

export const ESCAPE_LINE_SAMPLES = 128
export const VOYAGER1_SATURN_MS = Date.UTC(1980, 10, 12, 23, 46, 0)
export const VOYAGER2_NEPTUNE_MS = Date.UTC(1989, 7, 25, 3, 56, 0)

export interface VoyagerWaypoint {
  yr: number
  r: number
  r3: number
  theta: number
  el: number
  y: number
}

export interface VoyagerWaypointsCache {
  realistic: boolean
  points: VoyagerWaypoint[]
}

export interface VoyagerTrajectoryState {
  name: string
  realisticDistances: boolean
  launchTimestamp: number | null
  waypointsCache: VoyagerWaypointsCache | null
  getEarthPositionAtDate?: (dateMs: number, out: THREE.Vector3) => boolean
  getBodyPositionAtDate?: (bodyName: string, dateMs: number, out: THREE.Vector3) => boolean
}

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

interface GrandTourMilestone {
  readonly body: string
  readonly ms: number | null
  readonly clearSch: number
  readonly clearReal: number
  readonly side: 'launch' | 'flyby'
}

interface VoyagerProbeSpec {
  readonly auPerYear: number
  readonly azimuth: number
  readonly elevationRad: number
  readonly cosEl: number
  readonly sinEl: number
  readonly vInfSch: number
  readonly tauR: number
  readonly tauEl: number
  readonly finalFlybyMs: number
  readonly fallbackFinalFlybyYr: number
  readonly fallbackRateSch: number
  readonly fallbackCruiseReal: number
  readonly fallbackCruiseSch: number
  readonly milestones: readonly GrandTourMilestone[]
}

function makeVoyagerSpec(spec: Omit<VoyagerProbeSpec, 'cosEl' | 'sinEl'>): VoyagerProbeSpec {
  return {
    ...spec,
    cosEl: Math.cos(spec.elevationRad),
    sinEl: Math.sin(spec.elevationRad),
  }
}

const DEG_TO_RAD = Math.PI / 180

const VOYAGER1_SPEC = makeVoyagerSpec({
  auPerYear: 3.483,
  azimuth: 1.8059,
  elevationRad: 35.01 * DEG_TO_RAD,
  vInfSch: 11.5,
  tauR: 2.8,
  tauEl: 2.6,
  finalFlybyMs: VOYAGER1_SATURN_MS,
  fallbackFinalFlybyYr: 3.19,
  fallbackRateSch: 16.5,
  fallbackCruiseReal: 4.2,
  fallbackCruiseSch: 16.0,
  milestones: [
    { body: 'Earth', ms: null, clearSch: 2.8, clearReal: 0.025, side: 'launch' },
    {
      body: 'Jupiter',
      ms: Date.UTC(1979, 2, 5, 12, 5, 0),
      clearSch: 14.0,
      clearReal: 0.12,
      side: 'flyby',
    },
    { body: 'Saturn', ms: VOYAGER1_SATURN_MS, clearSch: 25.0, clearReal: 0.18, side: 'flyby' },
  ],
})

const VOYAGER2_SPEC = makeVoyagerSpec({
  auPerYear: 2.914,
  azimuth: 1.2175,
  elevationRad: -38.45 * DEG_TO_RAD,
  vInfSch: 10.2,
  tauR: 2.5,
  tauEl: 2.4,
  finalFlybyMs: VOYAGER2_NEPTUNE_MS,
  fallbackFinalFlybyYr: 12.01,
  fallbackRateSch: 14.2,
  fallbackCruiseReal: 12.2,
  fallbackCruiseSch: 24.0,
  milestones: [
    { body: 'Earth', ms: null, clearSch: 2.8, clearReal: 0.025, side: 'launch' },
    {
      body: 'Jupiter',
      ms: Date.UTC(1979, 6, 9, 22, 29, 0),
      clearSch: 14.0,
      clearReal: 0.12,
      side: 'flyby',
    },
    {
      body: 'Saturn',
      ms: Date.UTC(1981, 7, 25, 3, 24, 0),
      clearSch: 25.0,
      clearReal: 0.18,
      side: 'flyby',
    },
    {
      body: 'Uranus',
      ms: Date.UTC(1986, 0, 24, 17, 59, 0),
      clearSch: 8.5,
      clearReal: 0.08,
      side: 'flyby',
    },
    { body: 'Neptune', ms: VOYAGER2_NEPTUNE_MS, clearSch: 8.5, clearReal: 0.08, side: 'flyby' },
  ],
})

const _vLaunchEarth = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()

function getVoyagerSpec(name: string): VoyagerProbeSpec {
  return name.includes('Voyager 1') ? VOYAGER1_SPEC : VOYAGER2_SPEC
}

export function getVoyagerGrandTourWaypoints(
  state: VoyagerTrajectoryState,
): VoyagerWaypoint[] | null {
  if (state.waypointsCache && state.waypointsCache.realistic === state.realisticDistances) {
    return state.waypointsCache.points
  }
  if (!state.getBodyPositionAtDate || state.launchTimestamp === null) {
    return null
  }

  const spec = getVoyagerSpec(state.name)
  const points: VoyagerWaypoint[] = []
  for (let i = 0; i < spec.milestones.length; i++) {
    const m = spec.milestones[i]
    const ms = m.ms ?? state.launchTimestamp
    if (!state.getBodyPositionAtDate(m.body, ms, _vLaunchEarth)) {
      return null
    }
    const px = _vLaunchEarth.x
    const py = _vLaunchEarth.y
    const pz = _vLaunchEarth.z
    const rPlanar = Math.max(0.01, Math.hypot(px, pz))
    const outX = px / rPlanar
    const outZ = pz / rPlanar
    const progX = pz / rPlanar
    const progZ = -px / rPlanar
    const clear = state.realisticDistances ? m.clearReal : m.clearSch

    let wx = px
    let wz = pz
    if (m.side === 'launch') {
      // Depart directly from Earth's sunlit prograde-leading limb (unobstructed by Earth)
      wx += (progX * 0.85 - outX * 0.52) * clear
      wz += (progZ * 0.85 - outZ * 0.52) * clear
    } else {
      // Outer-trailing gravity-assist slingshot flank around each giant planet
      wx += (outX * 0.7 - progX * 0.71) * clear
      wz += (outZ * 0.7 - progZ * 0.71) * clear
    }
    const r = Math.hypot(wx, wz)
    const r3 = Math.hypot(wx, py, wz)
    const el = Math.asin(Math.max(-1, Math.min(1, py / Math.max(1e-6, r3))))
    points.push({
      yr: (ms - state.launchTimestamp) / YEAR_MS,
      r,
      r3,
      theta: Math.atan2(wz, wx),
      el,
      y: py,
    })
  }

  // Unwrap azimuth monotonically decreasing (prograde counter-clockwise around +Y)
  for (let i = 1; i < points.length; i++) {
    points[i].theta =
      points[i - 1].theta + unwrapProgradeDelta(points[i].theta - points[i - 1].theta)
  }

  state.waypointsCache = { realistic: state.realisticDistances, points }
  return points
}

function evaluateGrandTourLeg(
  waypoints: VoyagerWaypoint[],
  yearsSinceLaunch: number,
  out: THREE.Vector3,
): void {
  let seg = 0
  for (let i = 0; i < waypoints.length - 1; i++) {
    if (yearsSinceLaunch <= waypoints[i + 1].yr) {
      seg = i
      break
    }
  }
  const a = waypoints[seg]
  const b = waypoints[seg + 1]
  const u = Math.max(0, Math.min(1, (yearsSinceLaunch - a.yr) / Math.max(1e-6, b.yr - a.yr)))
  const rEase = seg === 0 ? Math.pow(u, 1.15) : u
  const thEase = seg === 0 ? Math.pow(u, 0.88) : u
  const r = a.r + (b.r - a.r) * rEase
  const th = a.theta + (b.theta - a.theta) * thEase
  out.set(r * Math.cos(th), a.y + (b.y - a.y) * u, r * Math.sin(th))
}

function evaluateHyperbolicEscape(
  waypoints: VoyagerWaypoint[],
  spec: VoyagerProbeSpec,
  realisticDistances: boolean,
  yearsSinceLaunch: number,
  out: THREE.Vector3,
): void {
  const last = waypoints[waypoints.length - 1]
  const prevPt = waypoints[waypoints.length - 2]
  const dy = yearsSinceLaunch - last.yr
  const azTarget = last.theta + unwrapProgradeDelta(spec.azimuth - last.theta)

  const legDt = Math.max(0.1, last.yr - prevPt.yr)
  const inDrDt = Math.max(1, (last.r3 - prevPt.r3) / legDt)
  const inDthDt = Math.max(0.05, Math.abs(last.theta - prevPt.theta) / legDt)
  const azSpan = Math.abs(last.theta - azTarget)

  const tauTheta = Math.max(1.4, Math.min(4.5, azSpan / inDthDt))
  const decayTh = Math.exp(-dy / tauTheta)
  const decayEl = Math.exp(-dy / spec.tauEl)

  let r3: number
  if (realisticDistances) {
    const rAsym = (1.0 + yearsSinceLaunch * spec.auPerYear) * AU_SCENE_UNITS
    const rAsymAtLast = (1.0 + last.yr * spec.auPerYear) * AU_SCENE_UNITS
    r3 = rAsym + (last.r3 - rAsymAtLast) * Math.exp(-dy / 3.0)
  } else {
    const vExcess = Math.max(0, inDrDt - spec.vInfSch)
    r3 = last.r3 + spec.vInfSch * dy + vExcess * spec.tauR * (1 - Math.exp(-dy / spec.tauR))
  }

  const th = azTarget + (last.theta - azTarget) * decayTh
  const el = spec.elevationRad + (last.el - spec.elevationRad) * decayEl
  const cEl = Math.cos(el)
  out.set(r3 * cEl * Math.cos(th), r3 * Math.sin(el), r3 * cEl * Math.sin(th))
}

function evaluateFallbackCruise(
  state: VoyagerTrajectoryState,
  spec: VoyagerProbeSpec,
  yearsSinceLaunch: number,
  out: THREE.Vector3,
): void {
  const rAsym = (yr: number): number =>
    state.realisticDistances
      ? (1.0 + yr * spec.auPerYear) * AU_SCENE_UNITS
      : AU_SCENE_UNITS + yr * spec.fallbackRateSch

  const cruiseYears = state.realisticDistances ? spec.fallbackCruiseReal : spec.fallbackCruiseSch
  if (
    yearsSinceLaunch >= cruiseYears ||
    !state.getEarthPositionAtDate ||
    state.launchTimestamp === null ||
    !state.getEarthPositionAtDate(state.launchTimestamp, _vLaunchEarth)
  ) {
    const radialDist = rAsym(yearsSinceLaunch)
    out.set(
      radialDist * spec.cosEl * Math.cos(spec.azimuth),
      radialDist * spec.sinEl,
      radialDist * spec.cosEl * Math.sin(spec.azimuth),
    )
    return
  }

  const e0x = _vLaunchEarth.x
  const e0z = _vLaunchEarth.z
  const r0 = Math.max(0.01, Math.hypot(e0x, e0z))
  const toSunX = -e0x / r0
  const toSunZ = -e0z / r0
  const progX = e0z / r0
  const progZ = -e0x / r0
  const clear = state.realisticDistances ? 0.04 : 2.8
  const startX = e0x + (progX * 0.85 + toSunX * 0.52) * clear
  const startZ = e0z + (progZ * 0.85 + toSunZ * 0.52) * clear
  const rStart = Math.hypot(startX, startZ)
  const theta0 = Math.atan2(startZ, startX)
  const rEnd = rAsym(cruiseYears)

  let dTheta = unwrapProgradeDelta(spec.azimuth - theta0)
  if (Math.abs(dTheta) < 0.45) {
    dTheta -= TAU
  }

  const u = Math.max(0, Math.min(1, yearsSinceLaunch / cruiseYears))
  const s = smoothstep(u)
  const r = rStart + (rEnd - rStart) * u
  const theta = theta0 + dTheta * s
  const el = spec.elevationRad * Math.pow(s, 1.45)
  const cEl = Math.cos(el)
  out.set(r * cEl * Math.cos(theta), r * Math.sin(el), r * cEl * Math.sin(theta))
}

export function computeVoyagerHelioPos(
  state: VoyagerTrajectoryState,
  yearsSinceLaunch: number,
  out: THREE.Vector3,
): void {
  const spec = getVoyagerSpec(state.name)
  const waypoints = getVoyagerGrandTourWaypoints(state)
  if (waypoints && waypoints.length >= 2) {
    const last = waypoints[waypoints.length - 1]
    if (yearsSinceLaunch <= last.yr) {
      evaluateGrandTourLeg(waypoints, yearsSinceLaunch, out)
    } else {
      evaluateHyperbolicEscape(waypoints, spec, state.realisticDistances, yearsSinceLaunch, out)
    }
    return
  }
  evaluateFallbackCruise(state, spec, yearsSinceLaunch, out)
}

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
