import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Spacecraft } from '../../Spacecraft'
import {
  VOYAGER1_SATURN_MS,
  VOYAGER2_NEPTUNE_MS,
} from '../../Spacecraft/trajectory/SpacecraftVoyagerMath'
import { YEAR_MS } from '../SceneTypes'
import { applyJourneyCamera } from './SceneJourneyCamera'
import {
  applyJourneySpacecraftPacing,
  computeJourneyDateMs,
  computeJourneyPhase,
  computeJourneyVisualDateMs,
  createInitialJourneyState,
  getMissionRelevantBodies,
} from './SceneJourneyMath'

function makeSpacecraft(overrides: Partial<Record<string, unknown>> = {}): Spacecraft {
  const mesh = new THREE.Mesh()
  mesh.position.set(130, 5, 10)
  return {
    data: {
      name: 'ISS',
      targetBody: 'Earth',
      escaping: false,
      period: 0.00017,
      ...((overrides.data as Record<string, unknown>) || {}),
    },
    mesh,
    arrivalTimestamp: null,
    endTimestamp: null,
    isInTransit: false,
    isReturning: false,
    transitProgress: 0.5,
    parentCelestialBody: undefined,
    getVisualRadius: () => 0.1,
    computeAngleAtDate: vi.fn((ms: number) => (ms / 1e7) % (Math.PI * 2)),
    setJourneyOrbitalOverride: vi.fn(),
    ...overrides,
  } as unknown as Spacecraft
}

describe('SceneJourneyMath & SceneJourneyCamera', () => {
  it('creates initial journey state with mission-specific split timestamps and durations', () => {
    const launch = new Date(Date.UTC(1977, 8, 5))
    const end = new Date(Date.UTC(2026, 0, 1))

    const v1 = createInitialJourneyState({
      sc: makeSpacecraft({ data: { name: 'Voyager 1', escaping: true } }),
      spacecraftName: 'Voyager 1',
      launchDate: launch,
      endDate: end,
      savedScale: 0.5,
    })
    expect(v1.splitMs).toBe(VOYAGER1_SATURN_MS)
    expect(v1.duration).toBe(13.5)
    expect(v1.calmSolarFrame).toBe(false)

    const v2 = createInitialJourneyState({
      sc: makeSpacecraft({ data: { name: 'Voyager 2', escaping: true } }),
      spacecraftName: 'Voyager 2',
      launchDate: launch,
      endDate: end,
      savedScale: 0.5,
    })
    expect(v2.splitMs).toBe(VOYAGER2_NEPTUNE_MS)
    expect(v2.duration).toBe(14.5)

    const cassiniArrival = Date.UTC(2004, 6, 1)
    const cassiniEnd = Date.UTC(2017, 8, 15)
    const cassini = createInitialJourneyState({
      sc: makeSpacecraft({
        data: { name: 'Cassini', targetBody: 'Saturn', escaping: false },
        arrivalTimestamp: cassiniArrival,
        endTimestamp: cassiniEnd,
      }),
      spacecraftName: 'Cassini',
      launchDate: new Date(Date.UTC(1997, 9, 15)),
      endDate: new Date(Date.UTC(2026, 0, 1)),
      savedScale: 0.5,
    })
    expect(cassini.endsAtMissionEnd).toBe(true)
    expect(cassini.endMs).toBe(cassiniEnd)
    expect(cassini.splitMs).toBe(cassiniArrival)

    const jwstArrival = Date.UTC(2022, 0, 24)
    const jwst = createInitialJourneyState({
      sc: makeSpacecraft({
        data: { name: 'James Webb Space Telescope', targetBody: 'Earth', escaping: false },
        arrivalTimestamp: jwstArrival,
      }),
      spacecraftName: 'James Webb Space Telescope',
      launchDate: new Date(Date.UTC(2021, 11, 25)),
      endDate: new Date(Date.UTC(2026, 0, 1)),
      savedScale: 0.5,
    })
    expect(jwst.calmSolarFrame).toBe(true)
    expect(jwst.splitMs).toBe(jwstArrival)

    const apollo = createInitialJourneyState({
      sc: makeSpacecraft({ data: { name: 'Apollo 11', targetBody: 'Moon', escaping: false } }),
      spacecraftName: 'Apollo 11',
      launchDate: new Date(Date.UTC(1969, 6, 16)),
      endDate: new Date(Date.UTC(1969, 6, 24)),
      savedScale: 0.5,
    })
    expect(apollo.splitMs).toBeNull()
    expect(apollo.duration).toBe(11.5)
  })

  it('computes journey date, calm visual date, pacing overrides, phases, and relevant bodies', () => {
    const jwstSc = makeSpacecraft({
      data: { name: 'James Webb Space Telescope', targetBody: 'Earth', escaping: false, period: 1 },
      arrivalTimestamp: Date.UTC(2022, 0, 24),
    })
    const jwst = createInitialJourneyState({
      sc: jwstSc,
      spacecraftName: 'James Webb Space Telescope',
      launchDate: new Date(Date.UTC(2021, 11, 25)),
      endDate: new Date(Date.UTC(2026, 0, 1)),
      savedScale: 1,
    })

    expect(computeJourneyDateMs(jwst, 0)).toBe(jwst.startMs)
    expect(computeJourneyDateMs(jwst, 1)).toBe(jwst.endMs)
    expect(computeJourneyDateMs(jwst, 0.1)).toBeGreaterThan(jwst.startMs)
    expect(computeJourneyDateMs(jwst, 0.8)).toBeGreaterThan(jwst.splitMs!)

    const visPre = computeJourneyVisualDateMs(jwst, 0.2)
    const visPost = computeJourneyVisualDateMs(jwst, 0.8)
    expect(visPost).toBeGreaterThan(visPre)
    expect(computeJourneyVisualDateMs(jwst, 1)).toBe(jwst.endMs)

    applyJourneySpacecraftPacing(jwst, 0.5, visPost)
    expect(jwstSc.setJourneyOrbitalOverride).toHaveBeenCalledWith(expect.any(Number), null)

    // ISS calm solar frame + orbiter ascent pacing
    const issSc = makeSpacecraft({
      data: { name: 'ISS', targetBody: 'Earth', escaping: false, period: 0.00017 },
    })
    const iss = createInitialJourneyState({
      sc: issSc,
      spacecraftName: 'ISS',
      launchDate: new Date(Date.UTC(1998, 10, 20)),
      endDate: new Date(Date.UTC(2026, 0, 1)),
      savedScale: 1,
    })
    const issVisual = computeJourneyVisualDateMs(iss, 0.5)
    expect(Math.abs(iss.endMs - issVisual)).toBeLessThan(YEAR_MS)
    applyJourneySpacecraftPacing(iss, 0.07, issVisual)
    expect(issSc.setJourneyOrbitalOverride).toHaveBeenCalledWith(
      expect.any(Number),
      expect.closeTo(0.5, 4),
    )

    // Cassini post-split pacing
    const cassiniSc = makeSpacecraft({
      data: { name: 'Cassini', targetBody: 'Saturn', escaping: false, period: 0.05 },
      arrivalTimestamp: Date.UTC(2004, 6, 1),
    })
    const cassini = createInitialJourneyState({
      sc: cassiniSc,
      spacecraftName: 'Cassini',
      launchDate: new Date(Date.UTC(1997, 9, 15)),
      endDate: new Date(Date.UTC(2017, 8, 15)),
      savedScale: 1,
    })
    applyJourneySpacecraftPacing(cassini, 0.8, cassini.endMs)
    expect(cassiniSc.setJourneyOrbitalOverride).toHaveBeenCalledWith(expect.any(Number), null)

    // Escaping clears override
    const v1Sc = makeSpacecraft({ data: { name: 'Voyager 1', escaping: true }, isInTransit: true })
    const v1 = createInitialJourneyState({
      sc: v1Sc,
      spacecraftName: 'Voyager 1',
      launchDate: new Date(Date.UTC(1977, 8, 5)),
      endDate: new Date(Date.UTC(2026, 0, 1)),
      savedScale: 1,
    })
    applyJourneySpacecraftPacing(v1, 0.5, v1.endMs)
    expect(v1Sc.setJourneyOrbitalOverride).toHaveBeenCalledWith(null, null)

    // Phases
    expect(computeJourneyPhase({ ...v1, progress: 0.01 })).toBe('launch')
    expect(computeJourneyPhase({ ...v1, progress: 0.4 })).toBe('cruise')
    v1Sc.isInTransit = false
    expect(computeJourneyPhase({ ...v1, progress: 0.8 })).toBe('interstellar')
    expect(computeJourneyPhase({ ...v1, progress: 1, isComplete: true })).toBe('arrived')
    expect(
      computeJourneyPhase({ ...v1, progress: 1, isComplete: true, endsAtMissionEnd: true }),
    ).toBe('ended')

    const apolloSc = makeSpacecraft({
      data: { name: 'Apollo 11', targetBody: 'Moon', escaping: false },
      isInTransit: true,
    })
    const apollo = createInitialJourneyState({
      sc: apolloSc,
      spacecraftName: 'Apollo 11',
      launchDate: new Date(Date.UTC(1969, 6, 16)),
      endDate: new Date(Date.UTC(1969, 6, 24)),
      savedScale: 1,
    })
    expect(computeJourneyPhase({ ...apollo, progress: 0.2 })).toBe('transfer')
    apolloSc.isReturning = true
    expect(computeJourneyPhase({ ...apollo, progress: 0.8 })).toBe('return')
    apolloSc.isReturning = false
    apolloSc.isInTransit = false
    expect(computeJourneyPhase({ ...apollo, progress: 0.5 })).toBe('orbit')

    // Mission relevant bodies
    expect(getMissionRelevantBodies(v1Sc).planets.has('Saturn')).toBe(true)
    expect(
      getMissionRelevantBodies(makeSpacecraft({ data: { name: 'Voyager 2' } })).planets.has(
        'Neptune',
      ),
    ).toBe(true)
    expect(getMissionRelevantBodies(cassiniSc).planets.has('Saturn')).toBe(true)
    expect(getMissionRelevantBodies(apolloSc).moons.has('Moon')).toBe(true)
    expect(
      getMissionRelevantBodies(
        makeSpacecraft({
          data: { name: 'LunarProbe', targetBody: 'Moon' },
          parentCelestialBody: { isMoon: true },
        }),
      ).moons.has('Moon'),
    ).toBe(true)
  })

  it('frames journey camera across Apollo 11, Cassini, Voyager, JWST, and Earth orbiters (immediate and damped)', () => {
    const earth = {
      data: { name: 'Earth' },
      orbitGroup: new THREE.Group(),
    } as unknown as CelestialBody
    earth.orbitGroup.position.set(130, 0, 0)
    const saturn = {
      data: { name: 'Saturn' },
      orbitGroup: new THREE.Group(),
    } as unknown as CelestialBody
    saturn.orbitGroup.position.set(300, 0, 0)
    const moon = {
      data: { name: 'Moon' },
      orbitGroup: new THREE.Group(),
    } as unknown as CelestialBody
    moon.orbitGroup.position.set(135, 0, 0)

    const planets = [earth, saturn]
    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3() } as unknown as OrbitControls
    let prevPos: THREE.Vector3 | null = null
    const setPrev = (p: THREE.Vector3) => {
      prevPos = p
    }

    const runMissionCamera = (
      sc: Spacecraft,
      progress: number,
      immediate: boolean,
      realisticDistances = false,
    ) => {
      const journey = createInitialJourneyState({
        sc,
        spacecraftName: sc.data.name,
        launchDate: new Date(Date.UTC(2000, 0, 1)),
        endDate: new Date(Date.UTC(2020, 0, 1)),
        savedScale: 1,
      })
      journey.progress = progress
      applyJourneyCamera({
        journey,
        planets,
        camera,
        controls,
        realisticDistances,
        previousBodyPosition: prevPos,
        setPreviousBodyPosition: setPrev,
        rawDelta: 0.016,
        immediate,
      })
    }

    // Apollo 11 transit & lunar orbit
    const apollo = makeSpacecraft({
      data: { name: 'Apollo 11', targetBody: 'Moon', escaping: false },
      isInTransit: true,
      parentCelestialBody: moon,
    })
    runMissionCamera(apollo, 0.3, true)
    expect(prevPos).not.toBeNull()
    apollo.isInTransit = false
    runMissionCamera(apollo, 0.5, false, true)

    // Cassini transit & Saturn orbit
    const cassini = makeSpacecraft({
      data: { name: 'Cassini', targetBody: 'Saturn', escaping: false },
      arrivalTimestamp: Date.UTC(2008, 0, 1),
      isInTransit: true,
    })
    runMissionCamera(cassini, 0.3, false)
    cassini.isInTransit = false
    runMissionCamera(cassini, 0.9, false)

    // Voyager escaping
    const voyager = makeSpacecraft({ data: { name: 'Voyager 1', escaping: true } })
    runMissionCamera(voyager, 0.5, false, true)

    // JWST
    const jwst = makeSpacecraft({
      data: { name: 'James Webb Space Telescope', targetBody: 'Earth', escaping: false },
    })
    runMissionCamera(jwst, 0.4, false)

    // Earth orbiter early/mid/late phases
    const iss = makeSpacecraft({ data: { name: 'ISS', targetBody: 'Earth', escaping: false } })
    runMissionCamera(iss, 0.05, false)
    runMissionCamera(iss, 0.5, false)
    runMissionCamera(iss, 0.9, false)
    expect(Number.isFinite(camera.position.x)).toBe(true)
  })
})
