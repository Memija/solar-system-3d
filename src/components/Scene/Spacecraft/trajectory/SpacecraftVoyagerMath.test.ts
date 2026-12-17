import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  computeVoyagerHelioPos,
  getVoyagerGrandTourWaypoints,
  getVoyagerSpec,
  type VoyagerTrajectoryState,
} from './SpacecraftVoyagerMath'

const PLANET_POSITIONS: Record<string, [number, number, number]> = {
  Earth: [130, 0, 0],
  Jupiter: [-180, 3, -140],
  Saturn: [-280, -4, 90],
  Uranus: [220, 2, 260],
  Neptune: [340, -6, 180],
}

function mockGetBodyPositionAtDate(bodyName: string, _dateMs: number, out: THREE.Vector3): boolean {
  const coords = PLANET_POSITIONS[bodyName]
  if (!coords) {
    return false
  }
  out.set(coords[0], coords[1], coords[2])
  return true
}

describe('SpacecraftVoyagerMath', () => {
  it('selects calibrated Voyager 1 and Voyager 2 probe specifications', () => {
    const v1 = getVoyagerSpec('Voyager 1')
    const v2 = getVoyagerSpec('Voyager 2')

    expect(v1.auPerYear).toBeCloseTo(3.483, 3)
    expect(v1.elevationRad).toBeGreaterThan(0)
    expect(v1.milestones).toHaveLength(3)

    expect(v2.auPerYear).toBeCloseTo(2.914, 3)
    expect(v2.elevationRad).toBeLessThan(0)
    expect(v2.milestones).toHaveLength(5)
  })

  it('computes, unwraps, and caches Grand Tour waypoints and returns null on missing lookups', () => {
    const v1State: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: false,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }

    const waypoints = getVoyagerGrandTourWaypoints(v1State)
    expect(waypoints).toHaveLength(3)
    expect(waypoints![1].theta).toBeLessThanOrEqual(waypoints![0].theta)
    expect(waypoints![2].theta).toBeLessThanOrEqual(waypoints![1].theta)
    expect(getVoyagerGrandTourWaypoints(v1State)).toBe(waypoints)

    expect(
      getVoyagerGrandTourWaypoints({
        name: 'Voyager 2',
        realisticDistances: true,
        launchTimestamp: Date.UTC(1977, 7, 20, 14, 29, 0),
        waypointsCache: null,
        getBodyPositionAtDate: (body, ms, out) =>
          body === 'Neptune' ? false : mockGetBodyPositionAtDate(body, ms, out),
      }),
    ).toBeNull()
  })

  it('evaluates Grand Tour legs, hyperbolic escape, and Earth-only/asymptote fallbacks accurately', () => {
    const out = new THREE.Vector3()
    const v2RealState: VoyagerTrajectoryState = {
      name: 'Voyager 2',
      realisticDistances: true,
      launchTimestamp: Date.UTC(1977, 7, 20, 14, 29, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }

    // Inner leg (Jupiter -> Saturn) and post-Neptune hyperbolic escape
    computeVoyagerHelioPos(v2RealState, 2.5, out)
    const rLeg = out.length()
    computeVoyagerHelioPos(v2RealState, 35, out)
    expect(out.length()).toBeGreaterThan(rLeg)
    expect(out.y).toBeLessThan(0)

    // Earth-only fallback cruise (small delta triggering full prograde turn) & far asymptote
    const earthOnly: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: true,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getEarthPositionAtDate: (_ms, target) => {
        target.set(-30, 0, 126) // azimuth near V1 asymptote (1.8059 rad)
        return true
      },
    }
    computeVoyagerHelioPos(earthOnly, 2, out)
    expect(out.length()).toBeGreaterThan(100)

    computeVoyagerHelioPos(earthOnly, 25, out)
    expect(out.y).toBeGreaterThan(0)
  })
})
