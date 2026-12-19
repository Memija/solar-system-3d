import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Spacecraft } from '../../Spacecraft'
import { applyJourneyCamera } from './SceneJourneyCamera'
import { createInitialJourneyState } from './SceneJourneyMath'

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
    computeAngleAtDate: vi.fn(() => 0),
    setJourneyOrbitalOverride: vi.fn(),
    ...overrides,
  } as unknown as Spacecraft
}

function makePlanet(name: string, x: number, y: number, z: number): CelestialBody {
  const orbitGroup = new THREE.Group()
  orbitGroup.position.set(x, y, z)
  return { data: { name }, orbitGroup } as unknown as CelestialBody
}

function makeJourney(sc: Spacecraft, progress: number) {
  const journey = createInitialJourneyState({
    sc,
    spacecraftName: sc.data.name,
    launchDate: new Date(Date.UTC(2000, 0, 1)),
    endDate: new Date(Date.UTC(2020, 0, 1)),
    savedScale: 1,
  })
  journey.progress = progress
  return journey
}

describe('SceneJourneyCamera', () => {
  it('returns early when spacecraft mesh, camera, or controls are missing and handles degenerate origin fallback', () => {
    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3(9, 9, 9) } as unknown as OrbitControls
    const setPrev = vi.fn()

    const noMeshSc = makeSpacecraft({ mesh: null })
    applyJourneyCamera({
      journey: makeJourney(noMeshSc, 0.5),
      planets: [],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: setPrev,
      rawDelta: 0.016,
      immediate: true,
    })
    expect(setPrev).not.toHaveBeenCalled()
    expect(controls.target.x).toBe(9)

    // Spacecraft at exact origin (planarDistSq <= 1e-4) uses fallback azimuth offset and missing host planet guard
    const originMesh = new THREE.Mesh()
    originMesh.position.set(0, 0, 0)
    const originSc = makeSpacecraft({
      data: { name: 'ISS', targetBody: 'Earth', escaping: false },
      mesh: originMesh,
    })
    applyJourneyCamera({
      journey: makeJourney(originSc, 0.5),
      planets: [], // Earth missing -> hits !body guard in blendTargetWithPlanet
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: setPrev,
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.length()).toBe(0)
    expect(camera.position.x).toBeGreaterThan(0)
    expect(camera.position.x).toBeCloseTo(camera.position.z, 5)
    expect(setPrev).toHaveBeenCalledTimes(1)
  })

  it('frames Apollo 11 with Earth-blended transit pullback and lunar-orbit parent lock', () => {
    const earth = makePlanet('Earth', 130, 0, 0)
    const moon = makePlanet('Moon', 140, 0, 0)
    const apolloMesh = new THREE.Mesh()
    apolloMesh.position.set(136, 0, 0)

    const apollo = makeSpacecraft({
      data: { name: 'Apollo 11', targetBody: 'Moon', escaping: false },
      mesh: apolloMesh,
      isInTransit: true,
      transitProgress: 0.5,
      parentCelestialBody: moon,
    })

    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3() } as unknown as OrbitControls
    let prevPos: THREE.Vector3 | null = null

    // Mid-transit blends look target partway toward Earth (130) from Apollo (136)
    applyJourneyCamera({
      journey: makeJourney(apollo, 0.3),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: (p) => {
        prevPos = p
      },
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeLessThan(136)
    expect(controls.target.x).toBeGreaterThan(130)
    const transitDist = camera.position.distanceTo(controls.target)

    // Realistic transit scales framing tightly
    applyJourneyCamera({
      journey: makeJourney(apollo, 0.3),
      planets: [earth],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(camera.position.distanceTo(controls.target)).toBeLessThan(transitDist)

    // Lunar orbit locks directly onto parent Moon orbitGroup position
    apollo.isInTransit = false
    applyJourneyCamera({
      journey: makeJourney(apollo, 0.5),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(140, 4)

    // Realistic lunar orbit without parent orbitGroup keeps spacecraft position as target
    apollo.parentCelestialBody = undefined
    applyJourneyCamera({
      journey: makeJourney(apollo, 0.5),
      planets: [earth],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(136, 4)
  })

  it('frames Cassini wide during cruise, anchors on Saturn during early orbit, and swoops in near finale', () => {
    const saturn = makePlanet('Saturn', 500, 0, 0)
    const cassiniMesh = new THREE.Mesh()
    cassiniMesh.position.set(520, 0, 0)
    const cassini = makeSpacecraft({
      data: { name: 'Cassini', targetBody: 'Saturn', escaping: false },
      mesh: cassiniMesh,
      arrivalTimestamp: Date.UTC(2008, 0, 1),
      isInTransit: true,
      transitProgress: 0.5,
    })

    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3() } as unknown as OrbitControls

    // Wide cruise framing (schematic & realistic)
    applyJourneyCamera({
      journey: makeJourney(cassini, 0.3),
      planets: [saturn],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(camera.position.distanceTo(controls.target)).toBeGreaterThan(200)

    applyJourneyCamera({
      journey: makeJourney(cassini, 0.3),
      planets: [saturn],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(camera.position.distanceTo(controls.target)).toBeGreaterThan(600)

    // Early post-arrival orbit (postU < 0.72) anchors calmly on Saturn
    cassini.isInTransit = false
    applyJourneyCamera({
      journey: makeJourney(cassini, 0.65),
      planets: [saturn],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(500, 4)
    const saturnOrbitDist = camera.position.distanceTo(controls.target)

    // Final close-up (progress = 1.0) shifts target onto Cassini itself at close range
    applyJourneyCamera({
      journey: makeJourney(cassini, 1.0),
      planets: [saturn],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(520, 4)
    expect(camera.position.distanceTo(controls.target)).toBeLessThan(saturnOrbitDist)
  })

  it('frames escaping Voyagers, JWST L2 transition, and damped Earth-orbiter stabilization cleanly', () => {
    const earth = makePlanet('Earth', 130, 0, 0)
    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3() } as unknown as OrbitControls

    // Escaping Voyager scales pullback in both schematic and realistic distances
    const voyagerMesh = new THREE.Mesh()
    voyagerMesh.position.set(1000, 100, 0)
    const voyager = makeSpacecraft({
      data: { name: 'Voyager 1', escaping: true },
      mesh: voyagerMesh,
    })
    applyJourneyCamera({
      journey: makeJourney(voyager, 0.5),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(camera.position.distanceTo(controls.target)).toBeGreaterThan(300)

    applyJourneyCamera({
      journey: makeJourney(voyager, 0.5),
      planets: [earth],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(camera.position.distanceTo(controls.target)).toBeGreaterThan(200)

    // JWST blends toward Earth early (p < 0.72) and centers strictly on JWST late (p >= 0.72)
    const jwstMesh = new THREE.Mesh()
    jwstMesh.position.set(150, 0, 0)
    const jwst = makeSpacecraft({
      data: { name: 'James Webb Space Telescope', targetBody: 'Earth', escaping: false },
      mesh: jwstMesh,
    })
    applyJourneyCamera({
      journey: makeJourney(jwst, 0.36),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeLessThan(150)
    expect(controls.target.x).toBeGreaterThan(130)

    applyJourneyCamera({
      journey: makeJourney(jwst, 0.85),
      planets: [earth],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: null,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(150, 4)

    // Earth orbiter (ISS) tests early (<0.12), mid-cruise (0.5 -> anchored on Earth), late (>0.78),
    // and damped translation with both null and existing previousBodyPosition
    const issMesh = new THREE.Mesh()
    issMesh.position.set(134, 1, 0)
    const iss = makeSpacecraft({
      data: { name: 'ISS', targetBody: 'Earth', escaping: false },
      mesh: issMesh,
    })

    // Damped call with null previousBodyPosition initializes prevPos via setter
    let prevPos: THREE.Vector3 | null = null
    applyJourneyCamera({
      journey: makeJourney(iss, 0.05),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: (p) => {
        prevPos = p
      },
      rawDelta: 0.016,
      immediate: false,
    })
    expect(prevPos).not.toBeNull()

    // Mid-cruise anchors directly on Earth when immediate
    applyJourneyCamera({
      journey: makeJourney(iss, 0.5),
      planets: [earth],
      camera,
      controls,
      realisticDistances: true,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.016,
      immediate: true,
    })
    expect(controls.target.x).toBeCloseTo(130, 4)

    // Late glide-in with existing previousBodyPosition translates camera smoothly with target delta
    const camBefore = camera.position.clone()
    earth.orbitGroup.position.set(140, 0, 0)
    issMesh.position.set(144, 1, 0)
    applyJourneyCamera({
      journey: makeJourney(iss, 0.9),
      planets: [earth],
      camera,
      controls,
      realisticDistances: false,
      previousBodyPosition: prevPos,
      setPreviousBodyPosition: vi.fn(),
      rawDelta: 0.05,
      immediate: false,
    })
    expect(camera.position.x).toBeGreaterThan(camBefore.x + 5)
    expect(prevPos!.x).toBeGreaterThan(140)
  })
})
