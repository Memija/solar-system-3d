import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { SpacecraftData } from '../../../../types'
import {
  AU_SCENE_UNITS,
  computeOrbitalAngleStep,
  computeOrbitalLocalPosition,
  computeSpacecraftAngleAtDate,
  computeVisualOrbitSemiMajorAxis,
  createOrbitLine,
  createTransitLine,
  normalizeAngle,
  resolveMissionMilestones,
  smoothstep,
  TAU,
  unwrapProgradeDelta,
  YEAR_MS,
} from './SpacecraftOrbit'

describe('SpacecraftOrbit', () => {
  it('normalizes angles, unwraps prograde deltas, and evaluates smoothstep accurately', () => {
    expect(normalizeAngle(-Math.PI / 2)).toBeCloseTo(1.5 * Math.PI, 6)
    expect(normalizeAngle(TAU * 2.25)).toBeCloseTo(Math.PI / 2, 6)

    expect(unwrapProgradeDelta(Math.PI / 2)).toBeCloseTo(-1.5 * Math.PI, 6)
    expect(unwrapProgradeDelta(-TAU - 0.5)).toBeCloseTo(-0.5, 6)
    expect(unwrapProgradeDelta(-Math.PI)).toBeCloseTo(-Math.PI, 6)

    expect(smoothstep(0)).toBe(0)
    expect(smoothstep(0.5)).toBe(0.5)
    expect(smoothstep(1)).toBe(1)
  })

  it('resolves historical mission milestones for Apollo 11, Cassini, JWST, and generic orbiters', () => {
    const apollo = resolveMissionMilestones('Apollo 11')
    expect(apollo.arrivalTimestamp).toBe(Date.UTC(1969, 6, 19, 17, 21, 0))
    expect(apollo.returnStartTimestamp).toBe(Date.UTC(1969, 6, 22, 4, 55, 42))

    const cassini = resolveMissionMilestones('Cassini')
    expect(cassini.arrivalTimestamp).toBe(Date.UTC(2004, 6, 1, 2, 48, 0))
    expect(cassini.returnStartTimestamp).toBeNull()

    const jwst = resolveMissionMilestones('James Webb Space Telescope')
    expect(jwst.arrivalTimestamp).toBe(Date.UTC(2022, 0, 24, 19, 0, 0))
    expect(jwst.returnStartTimestamp).toBeNull()

    const iss = resolveMissionMilestones('ISS')
    expect(iss.arrivalTimestamp).toBeNull()
    expect(iss.returnStartTimestamp).toBeNull()
  })

  it('computes visual orbit semi-major axis in schematic and realistic modes with parent clearance', () => {
    const data: SpacecraftData = {
      name: 'ISS',
      distance: 2.6,
      distanceAU: 0.000045,
      eccentricity: 0.1,
      period: 0.05,
      color: 0xffffff,
    }

    // Schematic mode returns nominal distance
    expect(computeVisualOrbitSemiMajorAxis(data, false, undefined, 1, 0.2)).toBe(2.6)

    // Realistic mode without parent returns raw AU * 130
    expect(computeVisualOrbitSemiMajorAxis(data, true, undefined, 1, 0.2)).toBeCloseTo(
      data.distanceAU! * AU_SCENE_UNITS,
      6,
    )

    // Realistic mode with parent enforces clearance above parent body surface
    const clearanceA = computeVisualOrbitSemiMajorAxis(
      data,
      true,
      { data: { radius: 2, displayRadius: 2.2 } },
      1.0,
      0.01,
    )
    expect(clearanceA).toBeGreaterThan(data.distanceAU! * AU_SCENE_UNITS)
  })

  it('creates orbit and transit line objects with expected geometry attributes and visibility', () => {
    const orbit = createOrbitLine(10, 0.2, true)
    expect(orbit.visible).toBe(true)
    expect(orbit.geometry.getAttribute('position').count).toBe(65)
    orbit.geometry.dispose()
    ;(orbit.material as THREE.Material).dispose()

    const transit = createTransitLine()
    expect(transit.visible).toBe(false)
    expect(transit.geometry.drawRange.count).toBe(0)
    transit.geometry.dispose()
    ;(transit.material as THREE.Material).dispose()
  })

  it('computes spacecraft angles across date, override, epoch-freeze, simTime, and deltaTime modes', () => {
    const launch = Date.UTC(2000, 0, 1)
    const end = Date.UTC(2002, 0, 1)

    // Zero period or null launchTimestamp returns baseLongitude
    expect(computeSpacecraftAngleAtDate(0.75, 0, launch, launch + YEAR_MS)).toBe(0.75)
    expect(computeSpacecraftAngleAtDate(0.75, 1, null, launch + YEAR_MS)).toBe(0.75)
    expect(computeSpacecraftAngleAtDate(0.25, 1, launch, launch + YEAR_MS / 2)).toBeCloseTo(
      0.25 + Math.PI,
      4,
    )

    // Journey angle override
    expect(
      computeOrbitalAngleStep({
        currentAngle: 0,
        baseLongitude: 0.1,
        period: 1,
        deltaTime: 1,
        simTimePassed: 5,
        simDate: new Date(launch + YEAR_MS),
        launchTimestamp: launch,
        endTimestamp: end,
        journeyAngleOverride: 2.34,
        isOutsideMissionWindow: false,
        isBeforeLaunch: false,
        isAfterEnd: false,
      }).angle,
    ).toBe(2.34)

    // Pre-launch and post-end focused preview freezes at boundary epoch
    const frozenBefore = computeOrbitalAngleStep({
      currentAngle: 0,
      baseLongitude: 0.4,
      period: 1,
      deltaTime: 1,
      simTimePassed: 10,
      simDate: new Date(launch - YEAR_MS),
      launchTimestamp: launch,
      endTimestamp: end,
      journeyAngleOverride: null,
      isOutsideMissionWindow: true,
      isBeforeLaunch: true,
      isAfterEnd: false,
    })
    expect(frozenBefore.angle).toBeCloseTo(0.4, 5)

    const frozenAfter = computeOrbitalAngleStep({
      currentAngle: 0,
      baseLongitude: 0.4,
      period: 2,
      deltaTime: 1,
      simTimePassed: 10,
      simDate: new Date(end + YEAR_MS * 5),
      launchTimestamp: launch,
      endTimestamp: end,
      journeyAngleOverride: null,
      isOutsideMissionWindow: true,
      isBeforeLaunch: false,
      isAfterEnd: true,
    })
    expect(frozenAfter.angle).toBeCloseTo(computeSpacecraftAngleAtDate(0.4, 2, launch, end), 5)

    // simTimePassed without launchTimestamp
    const simTimeStep = computeOrbitalAngleStep({
      currentAngle: 0,
      baseLongitude: 0.2,
      period: 1,
      deltaTime: 1,
      simTimePassed: 2,
      simDate: undefined,
      launchTimestamp: null,
      endTimestamp: null,
      journeyAngleOverride: null,
      isOutsideMissionWindow: false,
      isBeforeLaunch: false,
      isAfterEnd: false,
    })
    expect(simTimeStep.angle).toBeCloseTo(1.2, 5)

    // deltaTime incremental fallback
    const deltaStep = computeOrbitalAngleStep({
      currentAngle: 1.0,
      baseLongitude: 0,
      period: 1,
      deltaTime: 0.5,
      simTimePassed: undefined,
      simDate: undefined,
      launchTimestamp: null,
      endTimestamp: null,
      journeyAngleOverride: null,
      isOutsideMissionWindow: false,
      isBeforeLaunch: false,
      isAfterEnd: false,
    })
    expect(deltaStep.angle).toBeCloseTo(1.25, 5)
  })

  it('computes orbital local position with launch ascent ramp, Sputnik atmospheric decay, and Kepler eccentricity', () => {
    // Low-Earth launch ascent ramp eases radius upward from parking altitude
    const ascentStart = computeOrbitalLocalPosition({
      name: 'ISS',
      semiMajorAxis: 3.0,
      eccentricity: 0,
      realisticDistances: false,
      angle: 0,
      isOutsideMissionWindow: false,
      arrivalTimestamp: null,
      endTimestamp: null,
      journeyLaunchAscent: 0,
      simMs: Date.UTC(1998, 10, 20),
    })
    const ascentMid = computeOrbitalLocalPosition({
      name: 'ISS',
      semiMajorAxis: 3.0,
      eccentricity: 0,
      realisticDistances: false,
      angle: 0,
      isOutsideMissionWindow: false,
      arrivalTimestamp: null,
      endTimestamp: null,
      journeyLaunchAscent: 0.5,
      simMs: Date.UTC(1998, 10, 20),
    })
    expect(ascentStart.a).toBeCloseTo(2.24, 5)
    expect(ascentMid.a).toBeGreaterThan(ascentStart.a)
    expect(ascentMid.a).toBeLessThan(3.0)

    // Sputnik atmospheric decay reduces semi-major axis in its final 4 days
    const reentryMs = Date.UTC(1958, 0, 4)
    const decaying = computeOrbitalLocalPosition({
      name: 'Sputnik 1',
      semiMajorAxis: 2.5,
      eccentricity: 0,
      realisticDistances: false,
      angle: 0,
      isOutsideMissionWindow: false,
      arrivalTimestamp: null,
      endTimestamp: reentryMs,
      journeyLaunchAscent: null,
      simMs: reentryMs - 1 * 86_400_000,
    })
    expect(decaying.a).toBeLessThan(2.5)

    // Realistic eccentric orbit uses Kepler solver (periapsis < a, apoapsis > a)
    const eccentric = computeOrbitalLocalPosition({
      name: 'Cassini',
      semiMajorAxis: 20,
      eccentricity: 0.5,
      realisticDistances: true,
      angle: Math.PI / 2,
      isOutsideMissionWindow: false,
      arrivalTimestamp: null,
      endTimestamp: null,
      journeyLaunchAscent: null,
      simMs: Date.UTC(2006, 0, 1),
    })
    expect(Math.hypot(eccentric.x, eccentric.z)).toBeGreaterThan(0)
    expect(eccentric.z).toBeLessThan(0)
  })
})
