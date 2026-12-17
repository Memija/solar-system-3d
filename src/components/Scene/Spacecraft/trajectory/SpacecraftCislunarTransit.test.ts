import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  setTransitLinePointWorld,
  tryUpdateApolloOutbound,
  tryUpdateApolloReturn,
  updateJwstTransfer,
} from './SpacecraftCislunarTransit'
import { createOrbitLine, createTransitLine, resolveMissionMilestones } from './SpacecraftOrbit'
import type { OrbitalMotionTarget, OrbitalStepParams } from './SpacecraftTransit'

function createTarget(name: string, launchDate: string, endDate?: string): OrbitalMotionTarget {
  const milestones = resolveMissionMilestones(name)
  const baseGroup = new THREE.Group()
  const orbitGroup = new THREE.Group()
  const mesh = new THREE.Group()
  const orbitLine = createOrbitLine(5, 0, true)
  const transitLine = createTransitLine()
  baseGroup.add(orbitGroup, orbitLine, transitLine)
  orbitGroup.add(mesh)

  return {
    data: { name, distance: 5, period: 0.2, launchDate, endDate, color: 0xffffff },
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
    angle: 0.3,
    isInTransit: false,
    isReturning: false,
    transitProgress: 1,
  }
}

function disposeTarget(t: OrbitalMotionTarget): void {
  t.orbitLine?.geometry.dispose()
  ;(t.orbitLine?.material as THREE.Material | undefined)?.dispose()
  t.transitLine?.geometry.dispose()
  ;(t.transitLine?.material as THREE.Material | undefined)?.dispose()
}

describe('SpacecraftCislunarTransit', () => {
  it('converts world coordinates into baseGroup local space for transit line vertices', () => {
    const baseGroup = new THREE.Group()
    baseGroup.position.set(10, 2, -5)
    baseGroup.updateMatrixWorld(true)

    const arr = new Float32Array(6)
    setTransitLinePointWorld(baseGroup, arr, 1, new THREE.Vector3(14, 5, -2))
    expect(arr[3]).toBeCloseTo(4, 5)
    expect(arr[4]).toBeCloseTo(3, 5)
    expect(arr[5]).toBeCloseTo(3, 5)
  })

  it('evaluates Apollo 11 outbound TLI and TEI return curves and rejects incomplete callbacks', () => {
    const target = createTarget('Apollo 11', '1969-07-16T13:32:00Z', '1969-07-24T16:50:35Z')
    target.baseGroup.position.set(136, 0, 0)
    target.baseGroup.updateMatrixWorld(true)

    const params: OrbitalStepParams = {
      deltaTime: 0.016,
      simMs: Date.UTC(1969, 6, 23, 12, 0, 0),
      isBeforeLaunch: false,
      isAfterEnd: false,
      semiMajorAxis: 1.4,
      orbitEnabled: true,
      callbacks: {},
    }

    // Missing world position callbacks return false safely
    expect(tryUpdateApolloOutbound(target, params, 1.2, 0.3, 0.5)).toBe(false)
    expect(tryUpdateApolloReturn(target, params, 1.2, 0.3)).toBe(false)

    // With Earth & Moon callbacks, outbound TLI and return TEI compute curved paths
    params.callbacks = {
      getEarthWorldPosition: (out) => {
        out.set(130, 0, 0)
        return true
      },
      getTargetBodyWorldPosition: (out) => {
        out.set(136, 0, 0)
        return true
      },
    }

    expect(tryUpdateApolloOutbound(target, params, 1.2, 0.3, 0.5)).toBe(true)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.orbitLine?.visible).toBe(false)

    expect(tryUpdateApolloReturn(target, params, 1.2, 0.3)).toBe(true)
    expect(target.isReturning).toBe(true)
    expect(target.transitLine?.visible).toBe(true)

    disposeTarget(target)
  })

  it('evaluates JWST L2 ballistic outward transfer across early and near-arrival progress', () => {
    const target = createTarget('James Webb Space Telescope', '2021-12-25T12:20:00Z')

    updateJwstTransfer(target, true, 6.5, 0.4)
    expect(target.orbitGroup.position.y).toBeGreaterThan(0)
    expect(target.transitLine?.visible).toBe(true)
    expect(target.orbitLine?.visible).toBe(false)

    updateJwstTransfer(target, true, 6.5, 0.92)
    expect(target.orbitLine?.visible).toBe(true)

    disposeTarget(target)
  })
})
