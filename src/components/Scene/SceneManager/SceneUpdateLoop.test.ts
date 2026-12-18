import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EventBus } from '../../../store'
import type { LineBatcher } from '../../../utils/rendering/line-batcher'
import { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { Spacecraft } from '../Spacecraft'
import { createInitialRuntimeState } from './SceneLifecycle'
import type { SpacecraftJourneyState } from './SceneTypes'
import { runSceneUpdateFrame, type SceneUpdateHost } from './SceneUpdateLoop'

function createUpdateHost(delta: number = 0.016): SceneUpdateHost {
  const planet = {
    data: { name: 'Earth', radius: 1, distance: 130 },
    mesh: new THREE.Mesh(),
    orbitGroup: new THREE.Group(),
    moons: [],
    update: vi.fn(),
  } as unknown as CelestialBody

  const comet = {
    data: { name: "Halley's Comet" },
    mesh: new THREE.Mesh(),
    update: vi.fn(),
  } as unknown as Comet

  const sc = {
    data: { name: 'Voyager 1', escaping: true, targetBody: 'Earth', period: 0 },
    mesh: new THREE.Mesh(),
    isInTransit: true,
    isReturning: false,
    arrivalTimestamp: null,
    endTimestamp: null,
    getVisualRadius: () => 0.1,
    computeAngleAtDate: () => 0,
    setJourneyOrbitalOverride: vi.fn(),
    update: vi.fn(),
  } as unknown as Spacecraft

  const hzMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
  })
  const habitableZoneMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hzMat)

  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.01, 10000)
  camera.position.set(0, 100, 400)

  let dirty = true

  return {
    scene: new THREE.Scene(),
    camera,
    renderer: {
      setPixelRatio: vi.fn(),
      shadowMap: { needsUpdate: false },
      info: { reset: vi.fn() },
    } as unknown as THREE.WebGLRenderer,
    composer: {
      render: vi.fn(),
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
    } as unknown as EffectComposer,
    bloomPass: { enabled: true, setSize: vi.fn() } as unknown as UnrealBloomPass,
    controls: {
      target: new THREE.Vector3(),
      enabled: true,
      autoRotate: false,
      update: vi.fn(),
    } as unknown as OrbitControls,
    clock: { getDelta: vi.fn(() => delta) } as unknown as THREE.Clock,
    lineBatcher: { sync: vi.fn() } as unknown as LineBatcher,
    planets: [planet],
    comets: [comet],
    spacecrafts: [sc],
    habitableZoneMesh,
    showHabitableZone: true,
    showComets: true,
    showSpacecrafts: true,
    simDate: new Date(Date.UTC(2026, 0, 1)),
    baseDate: new Date(Date.UTC(2000, 0, 1, 12, 0, 0)),
    timeScale: 0,
    realisticDistances: false,
    tourMode: false,
    tourTargets: ['Sun', 'Earth', 'Mars'],
    tourIndex: 0,
    tourTimer: 0,
    tourInterval: 10,
    adaptiveResolution: false,
    focusedBody: null,
    surfaceViewBody: null,
    focusedStar: null,
    focusedConstellation: null,
    constellationDistance: 20000,
    previousBodyPosition: null,
    cameraTransition: null,
    spacecraftJourney: null,
    onTimeScaleChange: vi.fn(),
    onJourneyStateChange: vi.fn(),
    isRenderDirty: () => dirty,
    setRenderDirty: (next: boolean) => {
      dirty = next
    },
    markRenderDirty: () => {
      dirty = true
    },
    getSimTimePassed: () => 100,
    syncBelts: vi.fn(),
    updateMeasurement: vi.fn(),
    refreshAllLODs: vi.fn(),
    updateZoomLimits: vi.fn(),
    focusOnBody: vi.fn(),
  } as unknown as SceneUpdateHost
}

describe('SceneUpdateLoop', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('throttles idle paused frames below 0.25s and triggers keep-alive render once threshold is reached', () => {
    const host = createUpdateHost(0.05)
    const rt = createInitialRuntimeState(null)
    rt.lastUpdatedSimTime = 100
    rt.lastUpdatedRealisticDistances = false
    rt.lastRenderedCamPos.copy(host.camera.position)
    rt.lastRenderedCamQuat.copy(host.camera.quaternion)
    host.setRenderDirty(false)

    // First 4 ticks (0.20s total) skip composer.render()
    for (let i = 0; i < 4; i++) {
      runSceneUpdateFrame(host, rt)
    }
    expect(host.composer.render).not.toHaveBeenCalled()

    // 5th tick reaches 0.25s -> renders once
    runSceneUpdateFrame(host, rt)
    expect(host.composer.render).toHaveBeenCalledTimes(1)
    expect(host.lineBatcher!.sync).toHaveBeenCalledTimes(1)
    expect(host.renderer.info.reset).toHaveBeenCalledTimes(1)
  })

  it('updates ephemeris, habitable zone shader time, belts, and comets/spacecrafts when active', () => {
    const host = createUpdateHost(0.05)
    host.timeScale = 1
    const rt = createInitialRuntimeState(null)

    const initialMs = host.simDate.getTime()
    runSceneUpdateFrame(host, rt)

    expect(host.simDate.getTime()).toBeGreaterThan(initialMs)
    expect(host.planets[0].update).toHaveBeenCalled()
    expect(host.comets[0].update).toHaveBeenCalled()
    expect(host.spacecrafts[0].update).toHaveBeenCalled()
    expect(host.syncBelts).toHaveBeenCalled()
    const hzMat = host.habitableZoneMesh!.material as THREE.ShaderMaterial
    expect(hzMat.uniforms.time.value).toBeCloseTo(0.015, 5)
    expect(CelestialBody.journeySmoothSpin).toBe(false)
  })

  it('advances tour mode and emits tour-focus when tourInterval elapses', () => {
    const host = createUpdateHost(0.1)
    host.tourMode = true
    host.tourTimer = 9.95
    host.tourInterval = 10
    const rt = createInitialRuntimeState(null)
    const emitSpy = vi.spyOn(EventBus, 'emit')

    runSceneUpdateFrame(host, rt)

    expect(host.tourIndex).toBe(1)
    expect(host.tourTimer).toBe(0)
    expect(host.focusOnBody).toHaveBeenCalledWith('Earth')
    expect(emitSpy).toHaveBeenCalledWith('tour-focus', 'Earth')
  })

  it('advances spacecraft journey playback, completes it, restores clock, and clears override', () => {
    const host = createUpdateHost(0.1)
    const rt = createInitialRuntimeState(null)
    const sc = host.spacecrafts[0]
    const journey: SpacecraftJourneyState = {
      spacecraftName: 'Voyager 1',
      spacecraft: sc,
      startMs: Date.UTC(1977, 8, 5),
      endMs: Date.UTC(2026, 0, 1),
      endsAtMissionEnd: false,
      calmSolarFrame: false,
      splitMs: null,
      splitProgress: 0,
      holdDuration: 0.5,
      duration: 1.0,
      elapsed: 0.45,
      progress: 0,
      isPaused: false,
      isComplete: false,
      restoreTimeScale: 0.25,
      userTookCamera: false,
      phase: 'launch',
    }
    host.spacecraftJourney = journey
    host.focusedBody = sc

    // Still inside holdDuration -> progress stays 0
    runSceneUpdateFrame(host, rt)
    expect(journey.progress).toBeGreaterThan(0)
    expect(journey.isComplete).toBe(false)

    // Push past completion
    journey.elapsed = 1.45
    runSceneUpdateFrame(host, rt)
    expect(journey.isComplete).toBe(true)
    expect(journey.phase).toBe('arrived')
    expect(sc.setJourneyOrbitalOverride).toHaveBeenLastCalledWith(null, null)
    expect(host.timeScale).toBe(0.25)
    expect(host.onTimeScaleChange).toHaveBeenCalledWith(0.25)
    expect(host.onJourneyStateChange).toHaveBeenCalledWith(journey)
  })

  it('marks render dirty when adaptive resolution changes pixel ratio on sustained slow frames', () => {
    const host = createUpdateHost(0.05) // 50ms frame
    host.timeScale = 1
    host.adaptiveResolution = true
    const rt = createInitialRuntimeState(null)
    rt.adaptiveState.basePixelRatio = 2
    rt.adaptiveState.currentPixelRatio = 2
    rt.adaptiveState.smoothedFrameMs = 45
    rt.adaptiveState.adaptiveSampleCount = 119

    runSceneUpdateFrame(host, rt)

    expect(rt.adaptiveState.currentPixelRatio).toBe(1.75)
    expect(host.isRenderDirty()).toBe(true)
  })
})
