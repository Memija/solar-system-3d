import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import {
  applySceneTraceVisibility,
  finalizeJourneyStepInUpdate,
  type JourneyControllerHost,
  replaySceneSpacecraftJourney,
  seekSceneSpacecraftJourney,
  setSceneSpacecraftJourneyPaused,
  startSceneSpacecraftJourney,
  stopSceneSpacecraftJourney,
} from './SceneJourneyController'

function createJourneyHost(): JourneyControllerHost {
  const moon = {
    data: { name: 'Moon', isDwarfPlanet: false },
    isMoon: true,
    orbitGroup: new THREE.Group(),
    toggleOrbit: vi.fn(),
  } as unknown as CelestialBody

  const earth = {
    data: { name: 'Earth', isDwarfPlanet: false },
    orbitGroup: new THREE.Group(),
    moons: [moon],
    toggleOrbit: vi.fn(),
    toggleTrails: vi.fn(),
    clearTrail: vi.fn(),
  } as unknown as CelestialBody

  const pluto = {
    data: { name: 'Pluto', isDwarfPlanet: true },
    orbitGroup: new THREE.Group(),
    moons: [],
    toggleOrbit: vi.fn(),
    toggleTrails: vi.fn(),
    clearTrail: vi.fn(),
  } as unknown as CelestialBody

  const comet = {
    data: { name: "Halley's Comet" },
    toggleOrbit: vi.fn(),
  } as unknown as Comet

  const issMesh = new THREE.Mesh()
  issMesh.position.set(132, 0, 0)
  const iss = {
    data: { name: 'ISS', targetBody: 'Earth', escaping: false, period: 0.00017 },
    mesh: issMesh,
    parentCelestialBody: earth,
    arrivalTimestamp: null,
    endTimestamp: null,
    isInTransit: false,
    isReturning: false,
    getVisualRadius: () => 0.1,
    computeAngleAtDate: () => 0,
    ensureModelBuilt: vi.fn(),
    setFocusedPreview: vi.fn(),
    setJourneyHighlight: vi.fn(),
    setJourneyOrbitalOverride: vi.fn(),
    setShadowCasting: vi.fn(),
    toggleOrbit: vi.fn(),
  } as unknown as Spacecraft

  const apolloMesh = new THREE.Mesh()
  apolloMesh.position.set(135, 0, 0)
  const apollo = {
    data: { name: 'Apollo 11', targetBody: 'Moon', escaping: false, period: 0.0002 },
    mesh: apolloMesh,
    parentCelestialBody: moon,
    arrivalTimestamp: Date.UTC(1969, 6, 19),
    endTimestamp: Date.UTC(1969, 6, 24),
    isInTransit: true,
    isReturning: false,
    transitProgress: 0.5,
    getVisualRadius: () => 0.08,
    computeAngleAtDate: () => 0,
    ensureModelBuilt: vi.fn(),
    setFocusedPreview: vi.fn(),
    setJourneyHighlight: vi.fn(),
    setJourneyOrbitalOverride: vi.fn(),
    setShadowCasting: vi.fn(),
    toggleOrbit: vi.fn(),
  } as unknown as Spacecraft

  const host: JourneyControllerHost = {
    planets: [earth, pluto],
    comets: [comet],
    spacecrafts: [iss, apollo],
    camera: new THREE.PerspectiveCamera(),
    controls: {
      target: new THREE.Vector3(),
      enabled: true,
      autoRotate: true,
    } as unknown as OrbitControls,
    simDate: new Date(Date.UTC(2026, 0, 1)),
    timeScale: 0.5,
    realisticDistances: false,
    tourMode: true,
    showOrbits: true,
    showTrails: true,
    showDwarfPlanets: false,
    showComets: true,
    showSpacecrafts: false,
    showMoons: false,
    focusedBody: null,
    surfaceViewBody: null,
    focusedStar: null,
    focusedConstellation: null,
    cameraTransition: null,
    previousBodyPosition: null,
    spacecraftJourney: null,
    onTimeScaleChange: vi.fn(),
    onJourneyStateChange: vi.fn(),
    setInternalJourneySync: vi.fn(),
    markRenderDirty: vi.fn(),
    toggleSpacecrafts: vi.fn(() => {
      host.showSpacecrafts = true
    }),
    toggleMoons: vi.fn(() => {
      host.showMoons = true
    }),
    clearSpacecraftFocusedPreviews: vi.fn(),
    syncEphemeris: vi.fn(),
    syncEphemerisAtVisualDate: vi.fn(),
    finalizeEphemerisSync: vi.fn(),
    updateZoomLimits: vi.fn(),
    refreshAllLODs: vi.fn(),
    replaySpacecraftJourney: vi.fn(),
  }

  return host
}

describe('SceneJourneyController', () => {
  it('applies trace visibility normally and scopes orbit/trail visibility during an active journey', () => {
    const host = createJourneyHost()
    applySceneTraceVisibility(host)
    expect(host.planets[0].toggleOrbit).toHaveBeenCalledWith(true)
    expect(host.planets[1].toggleOrbit).toHaveBeenCalledWith(false) // dwarf hidden
    expect(host.planets[0].toggleTrails).toHaveBeenCalledWith(true)
    expect(host.comets[0].toggleOrbit).toHaveBeenCalledWith(true)

    const started = startSceneSpacecraftJourney(
      host,
      'Apollo 11',
      new Date(Date.UTC(1969, 6, 16)),
      new Date(Date.UTC(1969, 6, 24)),
    )
    expect(started).toBe(true)
    expect(host.toggleSpacecrafts).toHaveBeenCalledWith(true)
    expect(host.toggleMoons).toHaveBeenCalledWith(true)
    expect(host.planets[0].toggleTrails).toHaveBeenLastCalledWith(false)
    expect(host.planets[0].moons[0].toggleOrbit).toHaveBeenCalledWith(true)
    expect(host.comets[0].toggleOrbit).toHaveBeenLastCalledWith(false)
    expect(host.spacecrafts[0].toggleOrbit).toHaveBeenLastCalledWith(false)
    expect(host.spacecrafts[1].toggleOrbit).toHaveBeenLastCalledWith(true)
  })

  it('rejects unknown spacecraft or invalid launch date, replaces existing journey, and supports pause/seek/replay/stop', () => {
    const host = createJourneyHost()
    expect(
      startSceneSpacecraftJourney(host, 'Unknown', new Date(Date.UTC(2020, 0, 1)), new Date()),
    ).toBe(false)
    expect(startSceneSpacecraftJourney(host, 'ISS', new Date('invalid'), new Date())).toBe(false)

    // No-ops when no journey active
    setSceneSpacecraftJourneyPaused(host, true)
    seekSceneSpacecraftJourney(host, 0.5)
    replaySceneSpacecraftJourney(host)
    stopSceneSpacecraftJourney(host, true)

    // Start calmSolarFrame ISS journey
    expect(
      startSceneSpacecraftJourney(
        host,
        'ISS',
        new Date(Date.UTC(1998, 10, 20)),
        new Date(Date.UTC(2026, 0, 1)),
        0.75,
      ),
    ).toBe(true)
    expect(host.spacecraftJourney?.calmSolarFrame).toBe(true)
    expect(host.syncEphemerisAtVisualDate).toHaveBeenCalled()
    expect(host.timeScale).toBe(0)

    // Pause & unpause (and unpause when complete delegates to replay)
    setSceneSpacecraftJourneyPaused(host, true)
    expect(host.spacecraftJourney!.isPaused).toBe(true)

    seekSceneSpacecraftJourney(host, 0.5)
    expect(host.spacecraftJourney!.progress).toBe(0.5)
    expect(host.spacecraftJourney!.isComplete).toBe(false)

    seekSceneSpacecraftJourney(host, 1.2)
    expect(host.spacecraftJourney!.progress).toBe(1)
    expect(host.spacecraftJourney!.isComplete).toBe(true)

    setSceneSpacecraftJourneyPaused(host, false)
    expect(host.replaySpacecraftJourney).toHaveBeenCalled()

    // Direct replay resets state
    replaySceneSpacecraftJourney(host)
    expect(host.spacecraftJourney!.progress).toBe(0)
    expect(host.spacecraftJourney!.isComplete).toBe(false)
    expect(host.spacecraftJourney!.phase).toBe('launch')

    // Replacing active journey clears previous highlight
    expect(
      startSceneSpacecraftJourney(
        host,
        'Apollo 11',
        new Date(Date.UTC(1969, 6, 16)),
        new Date(Date.UTC(1969, 6, 24)),
      ),
    ).toBe(true)
    expect(host.spacecrafts[0].setJourneyHighlight).toHaveBeenCalledWith(false)

    // Finalize step emits phase change and completion state
    const journey = host.spacecraftJourney!
    journey.progress = 0.4
    finalizeJourneyStepInUpdate(host, journey, false)
    expect(journey.phase).toBe('transfer')

    journey.progress = 1
    journey.isComplete = true
    finalizeJourneyStepInUpdate(host, journey, true)
    expect(journey.phase).toBe('ended')

    // Restart ISS (calmFrame) and stop mid-journey -> syncs ephemeris and restores clock
    startSceneSpacecraftJourney(
      host,
      'ISS',
      new Date(Date.UTC(1998, 10, 20)),
      new Date(Date.UTC(2026, 0, 1)),
      0.8,
    )
    stopSceneSpacecraftJourney(host, true)
    expect(host.spacecraftJourney).toBeNull()
    expect(host.syncEphemeris).toHaveBeenCalledWith(true)
    expect(host.timeScale).toBe(0.8)
    expect(host.controls.autoRotate).toBe(true)
    expect(host.onJourneyStateChange).toHaveBeenLastCalledWith(null)
  })
})
