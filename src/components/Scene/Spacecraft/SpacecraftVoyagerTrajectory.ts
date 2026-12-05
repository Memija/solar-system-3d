import * as THREE from 'three'

import { markLineBatchable } from '../../../utils/rendering/line-batcher'

export const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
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
  name: string
  distance: number
  speed: number | undefined
  launchTimestamp: number | null
  voyagerState: VoyagerTrajectoryState
  orbitGroup: THREE.Group
  mesh: THREE.Group
  escapeLine: THREE.Line | null
  state: {
    isInTransit: boolean
    transitProgress: number
  }
}

interface GrandTourMilestone {
  body: string
  ms: number
  clearSch: number
  clearReal: number
  side: 'launch' | 'flyby'
}

const _vLaunchEarth = new THREE.Vector3()
const _vTransitPoint = new THREE.Vector3()

export function getVoyagerGrandTourWaypoints(
  state: VoyagerTrajectoryState,
): VoyagerWaypoint[] | null {
  if (state.waypointsCache && state.waypointsCache.realistic === state.realisticDistances) {
    return state.waypointsCache.points
  }
  if (!state.getBodyPositionAtDate || state.launchTimestamp === null) {
    return null
  }

  const isVoyager1 = state.name.includes('Voyager 1')
  // Exact NASA JPL closest-approach UTC dates for Voyager 1 & Voyager 2 Grand Tour flybys
  const milestones: GrandTourMilestone[] = isVoyager1
    ? [
        {
          body: 'Earth',
          ms: state.launchTimestamp,
          clearSch: 2.8,
          clearReal: 0.025,
          side: 'launch',
        },
        {
          body: 'Jupiter',
          ms: Date.UTC(1979, 2, 5, 12, 5, 0),
          clearSch: 14.0,
          clearReal: 0.12,
          side: 'flyby',
        },
        { body: 'Saturn', ms: VOYAGER1_SATURN_MS, clearSch: 25.0, clearReal: 0.18, side: 'flyby' },
      ]
    : [
        {
          body: 'Earth',
          ms: state.launchTimestamp,
          clearSch: 2.8,
          clearReal: 0.025,
          side: 'launch',
        },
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
      ]

  const points: VoyagerWaypoint[] = []
  for (let i = 0; i < milestones.length; i++) {
    const m = milestones[i]
    if (!state.getBodyPositionAtDate(m.body, m.ms, _vLaunchEarth)) {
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
      yr: (m.ms - state.launchTimestamp) / YEAR_MS,
      r,
      r3,
      theta: Math.atan2(wz, wx),
      el,
      y: py,
    })
  }

  // Unwrap azimuth monotonically decreasing (prograde counter-clockwise around +Y)
  for (let i = 1; i < points.length; i++) {
    let th = points[i].theta
    while (th > points[i - 1].theta) {
      th -= Math.PI * 2
    }
    while (th < points[i - 1].theta - Math.PI * 2) {
      th += Math.PI * 2
    }
    points[i].theta = th
  }

  state.waypointsCache = { realistic: state.realisticDistances, points }
  return points
}

export function computeVoyagerHelioPos(
  state: VoyagerTrajectoryState,
  yearsSinceLaunch: number,
  out: THREE.Vector3,
): void {
  const isVoyager1 = state.name.includes('Voyager 1')
  const auPerYear = isVoyager1 ? 3.483 : 2.914
  const azimuth = isVoyager1 ? 1.8059 : 1.2175
  const elevation = THREE.MathUtils.degToRad(isVoyager1 ? 35.01 : -38.45)
  const cosEl = Math.cos(elevation)
  const sinEl = Math.sin(elevation)

  const waypoints = getVoyagerGrandTourWaypoints(state)
  if (waypoints && waypoints.length >= 2) {
    const last = waypoints[waypoints.length - 1]
    if (yearsSinceLaunch <= last.yr) {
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
      const y = a.y + (b.y - a.y) * u
      out.set(r * Math.cos(th), y, r * Math.sin(th))
      return
    }

    // Post-final-flyby spherical hyperbolic escape: strictly monotonic outward radius
    // with C1-matched exit slope (zero pinch/S-bend past Saturn/Neptune) smoothly bending
    // onto the exact JPL interstellar asymptote (+35.01 deg N for V1, -38.45 deg S for V2).
    const dy = yearsSinceLaunch - last.yr
    let azTarget = azimuth
    while (azTarget > last.theta) {
      azTarget -= Math.PI * 2
    }
    while (azTarget < last.theta - Math.PI * 2) {
      azTarget += Math.PI * 2
    }

    const prevPt = waypoints[waypoints.length - 2]
    const legDt = Math.max(0.1, last.yr - prevPt.yr)
    const inDrDt = Math.max(1, (last.r3 - prevPt.r3) / legDt)
    const inDthDt = Math.max(0.05, Math.abs(last.theta - prevPt.theta) / legDt)
    const azSpan = Math.abs(last.theta - azTarget)

    // Match post-flyby angular decay time constant directly to incoming angular speed for a smooth gravity-assist arc
    const tauTheta = Math.max(1.4, Math.min(4.5, azSpan / inDthDt))
    const tauEl = isVoyager1 ? 2.6 : 2.4
    const decayTh = Math.exp(-dy / tauTheta)
    const decayEl = Math.exp(-dy / tauEl)

    let r3: number
    if (state.realisticDistances) {
      const rAsym = (1.0 + yearsSinceLaunch * auPerYear) * 130
      const rAsymAtLast = (1.0 + last.yr * auPerYear) * 130
      r3 = rAsym + (last.r3 - rAsymAtLast) * Math.exp(-dy / 3.0)
    } else {
      // Smoothly decelerate from compressed schematic planetary crossing speed (inDrDt)
      // to steady schematic interstellar cruise speed (vInf) with zero slope discontinuity
      const vInf = isVoyager1 ? 11.5 : 10.2
      const vExcess = Math.max(0, inDrDt - vInf)
      const tauR = isVoyager1 ? 2.8 : 2.5
      r3 = last.r3 + vInf * dy + vExcess * tauR * (1 - Math.exp(-dy / tauR))
    }

    const th = azTarget + (last.theta - azTarget) * decayTh
    const el = elevation + (last.el - elevation) * decayEl
    const cEl = Math.cos(el)
    out.set(r3 * cEl * Math.cos(th), r3 * Math.sin(el), r3 * cEl * Math.sin(th))
    return
  }

  // Fallback when only getEarthPositionAtDate (or no planetary lookup) is provided in isolated unit tests
  const rAsym = (yr: number): number =>
    state.realisticDistances ? (1.0 + yr * auPerYear) * 130 : 130 + yr * (isVoyager1 ? 16.5 : 14.2)

  const cruiseYears = state.realisticDistances
    ? isVoyager1
      ? 4.2
      : 12.2
    : isVoyager1
      ? 16.0
      : 24.0
  if (
    yearsSinceLaunch >= cruiseYears ||
    !state.getEarthPositionAtDate ||
    state.launchTimestamp === null ||
    !state.getEarthPositionAtDate(state.launchTimestamp, _vLaunchEarth)
  ) {
    const radialDist = rAsym(yearsSinceLaunch)
    out.set(
      radialDist * cosEl * Math.cos(azimuth),
      radialDist * sinEl,
      radialDist * cosEl * Math.sin(azimuth),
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

  let dTheta = azimuth - theta0
  while (dTheta > 0) {
    dTheta -= Math.PI * 2
  }
  while (dTheta < -Math.PI * 2) {
    dTheta += Math.PI * 2
  }
  if (Math.abs(dTheta) < 0.45) {
    dTheta -= Math.PI * 2
  }

  const u = Math.max(0, Math.min(1, yearsSinceLaunch / cruiseYears))
  const s = u * u * (3 - 2 * u)
  const r = rStart + (rEnd - rStart) * u
  const theta = theta0 + dTheta * s
  const el = elevation * Math.pow(s, 1.45)
  const cEl = Math.cos(el)
  out.set(r * cEl * Math.cos(theta), r * Math.sin(el), r * cEl * Math.sin(theta))
}

export function createEscapeTrajectoryLine(name: string, visible: boolean): THREE.Line | null {
  const isVoyager1 = name.includes('Voyager 1')
  const isVoyager2 = name.includes('Voyager 2')
  if (!isVoyager1 && !isVoyager2) {
    return null
  }

  const count = ESCAPE_LINE_SAMPLES + 1
  const positions = new Float32Array(count * 3)
  const azimuth = isVoyager1 ? 1.8059 : 1.2175
  const elevation = THREE.MathUtils.degToRad(isVoyager1 ? 35.01 : -38.45)
  const cosEl = Math.cos(elevation)
  const startDist = 130
  const sx = startDist * cosEl * Math.cos(azimuth)
  const sy = startDist * Math.sin(elevation)
  const sz = startDist * cosEl * Math.sin(azimuth)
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
    opacity: 0.56,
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

  // Allocate dense vertices across the planetary Grand Tour era (Earth -> Jupiter -> Saturn [-> Uranus -> Neptune])
  // so inner curved flyby arcs remain razor-smooth even when viewing from 2026+
  const isVoyager1 = state.name.includes('Voyager 1')
  const finalFlybyYr =
    state.launchTimestamp !== null
      ? ((isVoyager1 ? VOYAGER1_SATURN_MS : VOYAGER2_NEPTUNE_MS) - state.launchTimestamp) / YEAR_MS
      : isVoyager1
        ? 3.19
        : 12.01

  const grandTourSplit = Math.min(samples - 16, Math.round(samples * 0.62))
  for (let i = 0; i <= samples; i++) {
    let ySample: number
    if (yearsSinceLaunch <= finalFlybyYr) {
      ySample = (i / samples) * yearsSinceLaunch
    } else if (i <= grandTourSplit) {
      ySample = (i / grandTourSplit) * finalFlybyYr
    } else {
      const frac = (i - grandTourSplit) / (samples - grandTourSplit)
      // Denser sampling near the post-flyby hyperbolic deflection bend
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
  const speedMultiplier = 5
  const speed = (target.speed || 1) * speedMultiplier

  if (simTimePassed !== undefined && simDate && target.launchTimestamp !== null) {
    const yearsSinceLaunch = Math.max(0, (simDate.getTime() - target.launchTimestamp) / YEAR_MS)
    const isVoyager1 = target.name.includes('Voyager 1')
    const isVoyager2 = target.name.includes('Voyager 2')

    if (isVoyager1 || isVoyager2) {
      const grandTourYears =
        ((isVoyager1 ? VOYAGER1_SATURN_MS : VOYAGER2_NEPTUNE_MS) - target.launchTimestamp) / YEAR_MS
      target.state.isInTransit = yearsSinceLaunch < grandTourYears
      target.state.transitProgress = Math.min(1, yearsSinceLaunch / Math.max(0.1, grandTourYears))
      computeVoyagerHelioPos(target.voyagerState, yearsSinceLaunch, target.orbitGroup.position)
      // Orient Voyager's concave high-gain antenna dish (-Z) directly toward the inner Solar System / Earth (0,0,0),
      // placing the decagonal bus (+Z) authentically behind the dish away from the Sun.
      // (In Three.js, Object3D.lookAt aligns +Z toward the target, so looking outward at 2*pos points -Z at the origin.)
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

    const earthYearInSimSeconds = (2 * Math.PI) / 0.5
    const effectiveSimTimePassed = yearsSinceLaunch * earthYearInSimSeconds
    target.orbitGroup.position.x = target.distance + speed * effectiveSimTimePassed
    target.orbitGroup.position.z = speed * 0.5 * effectiveSimTimePassed
    target.mesh.rotation.y = 0.1 * effectiveSimTimePassed
    return
  }

  if (simTimePassed !== undefined) {
    target.orbitGroup.position.x = target.distance + speed * simTimePassed
    target.orbitGroup.position.z = speed * 0.5 * simTimePassed
    target.mesh.rotation.y = 0.1 * simTimePassed
  } else {
    target.orbitGroup.position.x += speed * deltaTime
    target.orbitGroup.position.z += speed * 0.5 * deltaTime
    target.mesh.rotation.y += 0.1 * deltaTime
  }
}
