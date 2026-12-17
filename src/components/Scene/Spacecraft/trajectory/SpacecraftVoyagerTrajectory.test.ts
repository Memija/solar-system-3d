import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  computeVoyagerHelioPos,
  createEscapeTrajectoryLine,
  ESCAPE_LINE_SAMPLES,
  type EscapingStepTarget,
  getVoyagerGrandTourWaypoints,
  stepEscapingSpacecraft,
  updateEscapeTrajectoryLine,
  type VoyagerTrajectoryState,
} from './SpacecraftVoyagerTrajectory'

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

describe('SpacecraftVoyagerTrajectory', () => {
  it('computes and caches Voyager 1 and Voyager 2 Grand Tour waypoints with monotonic azimuths', () => {
    const v1State: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: false,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }

    const v1Points = getVoyagerGrandTourWaypoints(v1State)
    expect(v1Points).toHaveLength(3)
    expect(v1Points![1].theta).toBeLessThanOrEqual(v1Points![0].theta)
    expect(v1Points![2].theta).toBeLessThanOrEqual(v1Points![1].theta)

    // Subsequent call returns cached array directly
    expect(getVoyagerGrandTourWaypoints(v1State)).toBe(v1Points)

    // Voyager 2 visits all 4 outer giant planets (5 waypoints total)
    const v2State: VoyagerTrajectoryState = {
      name: 'Voyager 2',
      realisticDistances: true,
      launchTimestamp: Date.UTC(1977, 7, 20, 14, 29, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }
    const v2Points = getVoyagerGrandTourWaypoints(v2State)
    expect(v2Points).toHaveLength(5)

    // Missing lookup callback or missing planet returns null
    expect(
      getVoyagerGrandTourWaypoints({
        name: 'Voyager 1',
        realisticDistances: false,
        launchTimestamp: null,
        waypointsCache: null,
      }),
    ).toBeNull()
    expect(
      getVoyagerGrandTourWaypoints({
        name: 'Voyager 1',
        realisticDistances: false,
        launchTimestamp: Date.UTC(1977, 8, 5),
        waypointsCache: null,
        getBodyPositionAtDate: (body, _ms, out) => {
          if (body === 'Saturn') {
            return false
          }
          return mockGetBodyPositionAtDate(body, _ms, out)
        },
      }),
    ).toBeNull()
  })

  it('evaluates Grand Tour legs, schematic & realistic hyperbolic escape, and Earth-only/asymptote fallbacks', () => {
    const out = new THREE.Vector3()
    const v1State: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: false,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }

    // Leg 0 (Earth -> Jupiter) and post-Saturn hyperbolic escape (schematic)
    computeVoyagerHelioPos(v1State, 0.8, out)
    const rEarly = out.length()
    computeVoyagerHelioPos(v1State, 20, out)
    const rLate = out.length()
    expect(rLate).toBeGreaterThan(rEarly)
    expect(out.y).toBeGreaterThan(0) // Voyager 1 escapes northward (+35 deg)

    // Realistic hyperbolic escape for Voyager 2 (southward -38.45 deg)
    const v2RealState: VoyagerTrajectoryState = {
      name: 'Voyager 2',
      realisticDistances: true,
      launchTimestamp: Date.UTC(1977, 7, 20, 14, 29, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }
    computeVoyagerHelioPos(v2RealState, 35, out)
    expect(out.y).toBeLessThan(0)

    // Earth-only fallback cruise during early mission & asymptote beyond cruiseYears
    const earthOnlyState: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: false,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getEarthPositionAtDate: (_ms, target) => {
        target.set(130, 0, 0)
        return true
      },
    }
    computeVoyagerHelioPos(earthOnlyState, 4, out)
    expect(out.length()).toBeGreaterThan(100)
    computeVoyagerHelioPos(earthOnlyState, 30, out)
    expect(out.y).toBeGreaterThan(0)
  })

  it('creates and updates Voyager escape trajectory lines and steps Voyager vs generic escaping probes', () => {
    expect(createEscapeTrajectoryLine('Pioneer 10', true)).toBeNull()

    const line = createEscapeTrajectoryLine('Voyager 1', true)!
    expect(line).not.toBeNull()
    expect(line.visible).toBe(true)

    const voyagerState: VoyagerTrajectoryState = {
      name: 'Voyager 1',
      realisticDistances: false,
      launchTimestamp: Date.UTC(1977, 8, 5, 12, 56, 0),
      waypointsCache: null,
      getBodyPositionAtDate: mockGetBodyPositionAtDate,
    }

    // Undefined yearsSinceLaunch updates endpoint directly
    updateEscapeTrajectoryLine(voyagerState, line, new THREE.Vector3(200, 30, -50))
    expect(line.geometry.drawRange.count).toBe(2)

    // Tiny yearsSinceLaunch hides drawRange
    updateEscapeTrajectoryLine(voyagerState, line, new THREE.Vector3(130, 0, 0), 0)
    expect(line.geometry.drawRange.count).toBe(0)

    // Early Grand Tour and post-flyby full sampling
    updateEscapeTrajectoryLine(voyagerState, line, new THREE.Vector3(160, 0, -40), 1.5)
    expect(line.geometry.drawRange.count).toBe(ESCAPE_LINE_SAMPLES + 1)
    updateEscapeTrajectoryLine(voyagerState, line, new THREE.Vector3(400, 150, -100), 25)
    expect(line.geometry.drawRange.count).toBe(ESCAPE_LINE_SAMPLES + 1)

    // stepEscapingSpacecraft for Voyager 1 sets transitProgress and orients dish
    const target: EscapingStepTarget = {
      data: { name: 'Voyager 1', distance: 130, speed: 1 },
      launchTimestamp: voyagerState.launchTimestamp,
      voyagerState,
      orbitGroup: new THREE.Group(),
      mesh: new THREE.Group(),
      escapeLine: line,
      isInTransit: false,
      transitProgress: 0,
    }
    stepEscapingSpacecraft(target, 0.016, 10, new Date('1979-03-05T12:05:00Z'))
    expect(target.isInTransit).toBe(true)
    expect(target.transitProgress).toBeGreaterThan(0.4)

    // Generic escaping probe across dated, simTimePassed, and deltaTime modes
    const generic: EscapingStepTarget = {
      data: { name: 'New Horizons', distance: 100, speed: 2 },
      launchTimestamp: Date.UTC(2006, 0, 19),
      voyagerState,
      orbitGroup: new THREE.Group(),
      mesh: new THREE.Group(),
      escapeLine: null,
      isInTransit: false,
      transitProgress: 1,
    }
    stepEscapingSpacecraft(generic, 0.016, 1, new Date('2010-01-19T00:00:00Z'))
    expect(generic.orbitGroup.position.x).toBeGreaterThan(100)

    stepEscapingSpacecraft(generic, 0.016, 5)
    expect(generic.orbitGroup.position.x).toBeCloseTo(150, 5)

    stepEscapingSpacecraft(generic, 1)
    expect(generic.orbitGroup.position.x).toBeCloseTo(160, 5)

    line.geometry.dispose()
    ;(line.material as THREE.Material).dispose()
  })
})
