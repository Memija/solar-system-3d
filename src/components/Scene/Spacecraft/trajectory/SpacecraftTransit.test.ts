import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createOrbitLine, createTransitLine, resolveMissionMilestones } from './SpacecraftOrbit'
import {
  type OrbitalMotionTarget,
  type OrbitalStepParams,
  stepOrbitalSpacecraft,
} from './SpacecraftTransit'

function createMotionTarget(
  name: string,
  launchDate: string,
  endDate?: string,
): OrbitalMotionTarget {
  const milestones = resolveMissionMilestones(name)
  const baseGroup = new THREE.Group()
  const orbitGroup = new THREE.Group()
  const mesh = new THREE.Group()
  const orbitLine = createOrbitLine(5, 0, true)
  const transitLine = createTransitLine()
  baseGroup.add(orbitGroup, orbitLine, transitLine)
  orbitGroup.add(mesh)

  return {
    data: {
      name,
      distance: 5,
      period: 0.2,
      baseLongitude: 0.2,
      launchDate,
      endDate,
      color: 0xffffff,
    },
    launchTimestamp: new Date(launchDate).getTime(),
    arrivalTimestamp: milestones.arrivalTimestamp,
    returnStartTimestamp: milestones.returnStartTimestamp,
    endTimestamp: endDate ? new Date(endDate).getTime() : null,
    realisticDistances: false,
    isOutsideMissionWindow: false,
    spacecraftEnabled: true,
    journeyAngleOverride: null,
    journeyLaunchAscent: null,
    baseGroup,
    orbitGroup,
    mesh,
    orbitLine,
    transitLine,
    angle: 0,
    isInTransit: false,
    isReturning: false,
    transitProgress: 1,
  }
}

function disposeMotionTarget(t: OrbitalMotionTarget): void {
  t.orbitLine?.geometry.dispose()
  ;(t.orbitLine?.material as THREE.Material | undefined)?.dispose()
  t.transitLine?.geometry.dispose()
  ;(t.transitLine?.material as THREE.Material | undefined)?.dispose()
}

describe('SpacecraftTransit', () => {
  it('computes Apollo 11 outbound TLI arc, lunar orbit, and TEI figure-8 return leg', () => {
    const target = createMotionTarget('Apollo 11', '1969-07-16T13:32:00Z', '1969-07-24T16:50:35Z')
    target.baseGroup.position.set(136, 0, 0)
    target.baseGroup.updateMatrixWorld(true)

    const callbacks = {
      getEarthWorldPosition: (out: THREE.Vector3) => {
        out.set(130, 0, 0)
        return true
      },
      getTargetBodyWorldPosition: (out: THREE.Vector3) => {
        out.set(136, 0, 0)
        return true
      },
    }

    // Outbound TLI midway between launch and Lunar Orbit Insertion
    const midOutboundMs = Date.UTC(1969, 6, 18, 0, 0, 0)
    const params: OrbitalStepParams = {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(midOutboundMs),
      simMs: midOutboundMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 1.4,
      orbitEnabled: true,
      callbacks,
    }
    stepOrbitalSpacecraft(target, params)
    expect(target.isInTransit).toBe(true)
    expect(target.isReturning).toBe(false)
    expect(target.transitProgress).toBeGreaterThan(0.3)
    expect(target.transitProgress).toBeLessThan(0.7)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.orbitLine?.visible).toBe(false)

    // In lunar orbit between arrival and TEI return start
    const lunarOrbitMs = Date.UTC(1969, 6, 20, 20, 17, 0)
    params.simDate = new Date(lunarOrbitMs)
    params.simMs = lunarOrbitMs
    stepOrbitalSpacecraft(target, params)
    expect(target.isInTransit).toBe(false)
    expect(target.isReturning).toBe(false)
    expect(target.transitLine?.visible).toBe(false)
    expect(target.orbitLine?.visible).toBe(true)

    // Return TEI figure-8 leg toward Earth splashdown
    const midReturnMs = Date.UTC(1969, 6, 23, 12, 0, 0)
    params.simDate = new Date(midReturnMs)
    params.simMs = midReturnMs
    stepOrbitalSpacecraft(target, params)
    expect(target.isInTransit).toBe(true)
    expect(target.isReturning).toBe(true)
    expect(target.transitProgress).toBeGreaterThan(0.4)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.orbitLine?.visible).toBe(false)

    // Missing callbacks gracefully fall back to standard local orbit
    params.callbacks = {}
    stepOrbitalSpacecraft(target, params)
    expect(target.isInTransit).toBe(false)

    disposeMotionTarget(target)
  })

  it('computes JWST outward L2 halo transfer and switches to orbit after arrival', () => {
    const target = createMotionTarget('James Webb Space Telescope', '2021-12-25T12:20:00Z')
    const midTransferMs = Date.UTC(2022, 0, 9, 12, 0, 0)

    stepOrbitalSpacecraft(target, {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(midTransferMs),
      simMs: midTransferMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 6.5,
      orbitEnabled: true,
      callbacks: {},
    })

    expect(target.isInTransit).toBe(true)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.orbitGroup.position.y).toBeGreaterThan(0)
    expect(target.orbitLine?.visible).toBe(false)

    // Late transfer (>85%) fades orbit line back in
    const lateTransferMs = Date.UTC(2022, 0, 23, 12, 0, 0)
    stepOrbitalSpacecraft(target, {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(lateTransferMs),
      simMs: lateTransferMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 6.5,
      orbitEnabled: true,
      callbacks: {},
    })
    expect(target.orbitLine?.visible).toBe(true)

    disposeMotionTarget(target)
  })

  it('computes Cassini heliocentric intercept spiral with exact arrival lookup and live fallback', () => {
    const target = createMotionTarget('Cassini', '1997-10-15T08:43:00Z', '2017-09-15T11:55:00Z')
    target.baseGroup.position.set(280, 0, 50)
    target.baseGroup.updateMatrixWorld(true)

    const midCruiseMs = Date.UTC(2001, 2, 1, 0, 0, 0)

    // With getTargetPositionAtDate (exact arrival point) and small angular delta triggering full-turn wrap
    stepOrbitalSpacecraft(target, {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(midCruiseMs),
      simMs: midCruiseMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 16,
      orbitEnabled: true,
      callbacks: {
        getEarthPositionAtDate: (_ms, out) => {
          out.set(130, 0, 10)
          return true
        },
        getTargetPositionAtDate: (_ms, out) => {
          out.set(280, 5, 20)
          return true
        },
      },
    })
    expect(target.isInTransit).toBe(true)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.transitLine?.geometry.drawRange.count).toBeGreaterThan(0)

    // Without getTargetPositionAtDate falls back to getTargetBodyWorldPosition
    stepOrbitalSpacecraft(target, {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(midCruiseMs),
      simMs: midCruiseMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 16,
      orbitEnabled: true,
      callbacks: {
        getEarthPositionAtDate: (_ms, out) => {
          out.set(130, 0, 0)
          return true
        },
        getTargetBodyWorldPosition: (out) => {
          out.set(-280, 0, -50)
          return true
        },
      },
    })
    expect(target.isInTransit).toBe(true)

    // Missing target lookup gracefully falls back to normal orbit
    stepOrbitalSpacecraft(target, {
      deltaTime: 0.016,
      simTimePassed: 1,
      simDate: new Date(midCruiseMs),
      simMs: midCruiseMs,
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 16,
      orbitEnabled: true,
      callbacks: {
        getEarthPositionAtDate: (_ms, out) => {
          out.set(130, 0, 0)
          return true
        },
      },
    })
    expect(target.isInTransit).toBe(false)

    disposeMotionTarget(target)
  })
})
