import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { CelestialBodyData, CometData, SpacecraftData } from '../../../../types'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import { AU_SCENE_UNITS } from '../SceneTypes'
import {
  type AstronomicalContext,
  getAstronomicalPositionAU,
  getPlanetPositionAtDate,
} from './SceneAstronomy'

function createBaseContext(): AstronomicalContext {
  const sun = {
    data: { name: 'Sun', distance: 0, distanceAU: 0, period: 0 } as CelestialBodyData,
    angle: 0,
    moons: [],
  } as unknown as CelestialBody

  const moon = {
    data: {
      name: 'Moon',
      distance: 5,
      distanceAU: 0.00257,
      eccentricity: 0.0549,
      inclination: 5.145,
      retrograde: false,
    } as CelestialBodyData,
    angle: 0.5,
    moons: [],
  } as unknown as CelestialBody

  const earth = {
    data: {
      name: 'Earth',
      distance: 130,
      distanceAU: 1.0,
      eccentricity: 0.0167,
      period: 1.0,
      baseLongitude: 1.75,
    } as CelestialBodyData,
    angle: 0,
    moons: [moon],
  } as unknown as CelestialBody

  const venusRetro = {
    data: {
      name: 'Venus',
      distance: 95,
      distanceAU: 0.723,
      eccentricity: 0.0067,
      period: 0.615,
      retrograde: true,
    } as CelestialBodyData,
    angle: 1.0,
    moons: [],
  } as unknown as CelestialBody

  const halley = {
    data: {
      name: "Halley's Comet",
      distanceAU: 17.834,
      semiMajorAxis: 180,
      eccentricity: 0.967,
      inclination: 162.2,
      argumentOfPeriapsis: 111.3,
      longitudeOfAscendingNode: 58.4,
    } as CometData,
    e: 0.967,
    angle: Math.PI,
  } as unknown as Comet

  const planarComet = {
    data: {
      name: 'PlanarComet',
      distanceAU: 0,
      semiMajorAxis: 26,
      eccentricity: 0,
      inclination: 0,
      argumentOfPeriapsis: 0,
      longitudeOfAscendingNode: 0,
    } as CometData,
    e: 0,
    angle: 0,
  } as unknown as Comet

  const voyager1 = {
    data: {
      name: 'Voyager 1',
      escaping: true,
      launchDate: '1977-09-05T12:56:00Z',
      distance: 2,
      speed: 1.5,
    } as SpacecraftData,
    angle: 0,
  } as unknown as Spacecraft

  const genericEscaperWithLaunch = {
    data: {
      name: 'Pioneer 10',
      escaping: true,
      launchDate: '1972-03-03T01:49:00Z',
      distance: 130,
      speed: 1.2,
      inclination: 15,
    } as SpacecraftData,
    angle: 0,
  } as unknown as Spacecraft

  const genericEscaperNoLaunch = {
    data: {
      name: 'DeepProbe',
      escaping: true,
      distance: 65,
      speed: 1.0,
    } as SpacecraftData,
    angle: 0,
  } as unknown as Spacecraft

  const eccentricOrbiter = {
    data: {
      name: 'EccentricSat',
      targetBody: 'Earth',
      distanceAU: 0.01,
      eccentricity: 0.3,
      inclination: 30,
    } as SpacecraftData,
    angle: 1.0,
  } as unknown as Spacecraft

  const circularOrbiter = {
    data: {
      name: 'CircularSat',
      targetBody: 'MissingPlanet',
      distance: 13,
      eccentricity: 0,
      inclination: 0,
    } as SpacecraftData,
    angle: 0,
  } as unknown as Spacecraft

  return {
    planets: [sun, earth, venusRetro],
    comets: [halley, planarComet],
    spacecrafts: [
      voyager1,
      genericEscaperWithLaunch,
      genericEscaperNoLaunch,
      eccentricOrbiter,
      circularOrbiter,
    ],
    simDate: new Date(Date.UTC(2026, 0, 1)),
    baseDate: new Date(Date.UTC(2000, 0, 1, 12, 0, 0)),
  }
}

describe('SceneAstronomy', () => {
  it('computes planet positions at arbitrary dates in schematic and realistic modes', () => {
    const ctx = createBaseContext()
    const out = new THREE.Vector3()

    expect(
      getPlanetPositionAtDate({
        planets: ctx.planets,
        baseDate: ctx.baseDate,
        realisticDistances: false,
        bodyName: 'Sun',
        dateMs: ctx.simDate.getTime(),
        out,
      }),
    ).toBe(false)

    expect(
      getPlanetPositionAtDate({
        planets: ctx.planets,
        baseDate: ctx.baseDate,
        realisticDistances: false,
        bodyName: 'Unknown',
        dateMs: ctx.simDate.getTime(),
        out,
      }),
    ).toBe(false)

    expect(
      getPlanetPositionAtDate({
        planets: ctx.planets,
        baseDate: ctx.baseDate,
        realisticDistances: false,
        bodyName: 'Earth',
        dateMs: ctx.simDate.getTime(),
        out,
      }),
    ).toBe(true)
    expect(out.length()).toBeCloseTo(130, 1)

    expect(
      getPlanetPositionAtDate({
        planets: ctx.planets,
        baseDate: ctx.baseDate,
        realisticDistances: true,
        bodyName: 'Venus',
        dateMs: ctx.simDate.getTime(),
        out,
      }),
    ).toBe(true)
    expect(out.length()).toBeCloseTo(0.723 * AU_SCENE_UNITS, 0)

    // Zero-period body and body without data are handled safely
    const staticPlanet = {
      data: { name: 'Stationary', distance: 50, period: 0 },
    } as unknown as CelestialBody
    const datalessPlanet = {} as unknown as CelestialBody
    expect(
      getPlanetPositionAtDate({
        planets: [datalessPlanet, staticPlanet],
        baseDate: ctx.baseDate,
        realisticDistances: false,
        bodyName: 'Stationary',
        dateMs: ctx.simDate.getTime(),
        out,
      }),
    ).toBe(true)
    expect(out.x).toBeCloseTo(50, 5)
  })

  it('resolves AU positions for null, Sun, planets, moons, inclined/planar comets, escaping/orbital spacecraft, and fallback objects', () => {
    const ctx = createBaseContext()
    const out = new THREE.Vector3()

    expect(getAstronomicalPositionAU(ctx, null, out).length()).toBe(0)
    expect(getAstronomicalPositionAU(ctx, ctx.planets[0], out).length()).toBe(0)

    // Body with zero distance returns origin cleanly
    const zeroBody = {
      data: { name: 'ZeroWorld', distance: 0, distanceAU: 0 },
      angle: 0,
      moons: [],
    } as unknown as CelestialBody
    expect(getAstronomicalPositionAU({ ...ctx, planets: [zeroBody] }, zeroBody, out).length()).toBe(
      0,
    )

    // Planet, Moon, and lookup by plain { name } descriptor
    const earthPos = getAstronomicalPositionAU(ctx, ctx.planets[1], new THREE.Vector3())
    expect(earthPos.length()).toBeCloseTo(1.0, 1)
    expect(
      getAstronomicalPositionAU(ctx, { name: 'Earth' }, new THREE.Vector3()).distanceTo(earthPos),
    ).toBeLessThan(1e-6)
    const moonPos = getAstronomicalPositionAU(ctx, ctx.planets[1].moons[0], new THREE.Vector3())
    expect(moonPos.distanceTo(earthPos)).toBeCloseTo(0.00257, 3)

    // Inclined comet with ascending node, inclined comet without ascending node, & planar comet
    const halleyPos = getAstronomicalPositionAU(ctx, ctx.comets[0], new THREE.Vector3())
    expect(halleyPos.length()).toBeCloseTo(17.834 * 1.967, 2)
    const inclinedNoNodeComet = {
      data: {
        name: 'NoNodeComet',
        distanceAU: 10,
        semiMajorAxis: 100,
        eccentricity: 0.5,
        inclination: 30,
        argumentOfPeriapsis: 45,
        longitudeOfAscendingNode: 0,
      } as CometData,
      e: 0.5,
      angle: Math.PI / 2,
    } as unknown as Comet
    const noNodePos = getAstronomicalPositionAU(
      { ...ctx, comets: [inclinedNoNodeComet] },
      inclinedNoNodeComet,
      new THREE.Vector3(),
    )
    expect(Math.abs(noNodePos.y)).toBeGreaterThan(0)
    const planarPos = getAstronomicalPositionAU(ctx, ctx.comets[1], new THREE.Vector3())
    expect(planarPos.x).toBeCloseTo(2, 5)
    expect(planarPos.y).toBe(0)

    // Voyager 1 & Voyager 2 escaping, generic escaper with launch + inclination, generic escaper without launch
    const v1Pos = getAstronomicalPositionAU(ctx, ctx.spacecrafts[0], new THREE.Vector3())
    expect(v1Pos.length()).toBeGreaterThan(165)

    const voyager2 = {
      data: {
        name: 'Voyager 2',
        escaping: true,
        launchDate: '1977-08-20T14:29:00Z',
        distance: 2,
        speed: 1.5,
      } as SpacecraftData,
      angle: 0,
    } as unknown as Spacecraft
    const v2Pos = getAstronomicalPositionAU(
      { ...ctx, spacecrafts: [voyager2] },
      voyager2,
      new THREE.Vector3(),
    )
    expect(v2Pos.length()).toBeGreaterThan(140)
    expect(v2Pos.y).toBeLessThan(0)

    const p10Pos = getAstronomicalPositionAU(ctx, ctx.spacecrafts[1], new THREE.Vector3())
    expect(p10Pos.length()).toBeGreaterThan(1)
    expect(Math.abs(p10Pos.y)).toBeGreaterThan(0)

    const noLaunchPos = getAstronomicalPositionAU(ctx, ctx.spacecrafts[2], new THREE.Vector3())
    expect(noLaunchPos.length()).toBeGreaterThan(1)

    // Eccentric inclined orbiter & circular fallback orbiter
    const eccPos = getAstronomicalPositionAU(ctx, ctx.spacecrafts[3], new THREE.Vector3())
    expect(eccPos.distanceTo(earthPos)).toBeGreaterThan(0.005)
    expect(eccPos.distanceTo(earthPos)).toBeLessThan(0.015)

    const circPos = getAstronomicalPositionAU(ctx, ctx.spacecrafts[4], new THREE.Vector3())
    expect(circPos.x).toBeCloseTo(13 / AU_SCENE_UNITS, 6)

    // Raw fallback targets (mesh, orbitGroup, empty)
    const rawMesh = new THREE.Mesh()
    rawMesh.position.set(AU_SCENE_UNITS * 2, 0, 0)
    expect(getAstronomicalPositionAU(ctx, { mesh: rawMesh }, out).x).toBeCloseTo(2, 5)

    const rawGroup = new THREE.Group()
    rawGroup.position.set(0, AU_SCENE_UNITS * 3, 0)
    expect(getAstronomicalPositionAU(ctx, { orbitGroup: rawGroup }, out).y).toBeCloseTo(3, 5)

    expect(getAstronomicalPositionAU(ctx, {}, out).length()).toBe(0)
  })
})
