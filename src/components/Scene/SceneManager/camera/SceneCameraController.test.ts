import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftJourneyState } from '../SceneTypes'
import {
  adjustCameraAfterDateJump,
  applyCameraViewportFraming,
  type CameraControllerHost,
  capturePreJumpPositions,
  createSceneOrbitControls,
  createViewportFramingState,
  detachSceneCamera,
  rotatePlanarOffsetForJump,
  setCameraViewportFramingOffset,
  stepSceneCamera,
} from './SceneCameraController'
import { createSurfaceLookState } from './SceneSurfaceView'

function createMockCameraHost(): CameraControllerHost {
  const earthMesh = new THREE.Mesh()
  earthMesh.position.set(130, 0, 0)
  const earth = {
    data: { name: 'Earth', radius: 1 },
    mesh: earthMesh,
    orbitGroup: new THREE.Group(),
    moons: [],
    ensureTransformUpToDate: vi.fn(),
  } as unknown as CelestialBody

  const scMesh = new THREE.Mesh()
  scMesh.position.set(135, 2, 0)
  const scBase = new THREE.Group()
  const sc = {
    data: { name: 'ISS', targetBody: 'Earth', escaping: false },
    mesh: scMesh,
    baseGroup: scBase,
    parentCelestialBody: earth,
    getVisualRadius: () => 0.1,
    setShadowCasting: vi.fn(),
    ensureTransformUpToDate: vi.fn(),
  } as unknown as Spacecraft

  const canvas = document.createElement('canvas')
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.01, 10000)
  camera.position.set(130, 10, 20)

  return {
    camera,
    controls: {
      target: new THREE.Vector3(),
      enabled: true,
      autoRotate: false,
      update: vi.fn(),
    } as unknown as OrbitControls,
    renderer: { domElement: canvas } as unknown as THREE.WebGLRenderer,
    planets: [earth],
    comets: [] as Comet[],
    spacecrafts: [sc],
    constellationManager: {
      isVisible: true,
      constellationMeshes: [],
    } as unknown as ConstellationManager,
    simDate: new Date(Date.UTC(2026, 0, 1)),
    realisticDistances: false,
    tourMode: false,
    showSpacecrafts: true,
    showMoons: true,
    showDwarfPlanets: true,
    showComets: true,
    focusedBody: null,
    surfaceViewBody: null,
    focusedStar: null,
    focusedConstellation: null,
    constellationDistance: 20000,
    previousBodyPosition: null,
    cameraTransition: null,
    spacecraftJourney: null,
    markRenderDirty: vi.fn(),
    getSimTimePassed: vi.fn(() => 0),
    stopSpacecraftJourney: vi.fn(),
    clearSpacecraftFocusedPreviews: vi.fn(),
    toggleSpacecrafts: vi.fn(),
    toggleMoons: vi.fn(),
    toggleDwarfPlanets: vi.fn(),
    toggleComets: vi.fn(),
    toggleConstellations: vi.fn(() => true),
    focusOnBody: vi.fn(),
    updateZoomLimits: vi.fn(),
    refreshAllLODs: vi.fn(),
  }
}

describe('SceneCameraController & SceneCameraViewport', () => {
  it('rotates planar camera offset across heliocentric azimuth jumps and skips degenerate origins', () => {
    const offset = new THREE.Vector3(10, 4, 0)
    rotatePlanarOffsetForJump(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 0, 0), offset)
    expect(offset.x).toBe(10)

    rotatePlanarOffsetForJump(new THREE.Vector3(100, 0, 0), new THREE.Vector3(100, 0, 0), offset)
    expect(offset.x).toBe(10)

    // 90 deg jump around Sun: (100,0,0) -> (0,0,100) rotates (10,4,0) -> (0,4,10)
    rotatePlanarOffsetForJump(new THREE.Vector3(100, 0, 0), new THREE.Vector3(0, 0, 100), offset)
    expect(offset.x).toBeCloseTo(0, 5)
    expect(offset.y).toBe(4)
    expect(offset.z).toBeCloseTo(10, 5)
  })

  it('wires OrbitControls start/change listeners to cancel transitions and hand off journey camera', () => {
    const host = createMockCameraHost()
    const sc = host.spacecrafts[0]
    host.focusedBody = sc
    host.cameraTransition = {
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      endTarget: new THREE.Vector3(),
      progress: 0.5,
      duration: 1.2,
    }
    host.spacecraftJourney = {
      spacecraft: sc,
      userTookCamera: false,
    } as unknown as SpacecraftJourneyState

    const controls = createSceneOrbitControls(host)
    controls.dispatchEvent({ type: 'start' } as never)

    expect(host.cameraTransition).toBeNull()
    expect(host.spacecraftJourney.userTookCamera).toBe(true)
    expect(host.previousBodyPosition).not.toBeNull()
    expect(host.markRenderDirty).toHaveBeenCalled()
    expect(host.updateZoomLimits).toHaveBeenCalled()

    controls.dispatchEvent({ type: 'change' } as never)
    expect(host.markRenderDirty).toHaveBeenCalledTimes(2)
    controls.dispose()
  })

  it('captures pre-jump positions and adjusts camera across unlaunched spacecraft, surface view, transitions, and focused bodies', () => {
    const host = createMockCameraHost()
    const lookState = createSurfaceLookState()
    const earth = host.planets[0]
    const sc = host.spacecrafts[0]

    // Unlaunched focused spacecraft falls back to parent body
    sc.baseGroup.visible = false
    host.focusedBody = sc
    adjustCameraAfterDateJump(host, lookState, {
      hasOldFocusedPos: false,
      hasOldTransitionPos: false,
    })
    expect(host.focusOnBody).toHaveBeenCalledWith('Earth', false)

    // Unlaunched transition target falls back smoothly
    host.focusedBody = null
    host.cameraTransition = {
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      endTarget: new THREE.Vector3(),
      targetBody: sc,
      endOffset: new THREE.Vector3(5, 2, 0),
      progress: 0.3,
      duration: 1.2,
    }
    adjustCameraAfterDateJump(host, lookState, {
      hasOldFocusedPos: false,
      hasOldTransitionPos: false,
    })
    expect(host.focusOnBody).toHaveBeenCalledWith('Earth', true)

    // Surface view updates camera directly
    host.cameraTransition = null
    host.surfaceViewBody = earth
    adjustCameraAfterDateJump(host, lookState, {
      hasOldFocusedPos: false,
      hasOldTransitionPos: false,
    })
    expect(host.controls.target.x).toBeCloseTo(130, 3)

    // Active transition rotates offset across jump
    host.surfaceViewBody = null
    host.cameraTransition = {
      startPos: new THREE.Vector3(0, 0, 0),
      endPos: new THREE.Vector3(140, 2, 0),
      startTarget: new THREE.Vector3(0, 0, 0),
      endTarget: new THREE.Vector3(130, 0, 0),
      targetBody: earth,
      endOffset: new THREE.Vector3(10, 2, 0),
      progress: 0.5,
      duration: 1.2,
    }
    const preJumpTrans = capturePreJumpPositions(host)
    expect(preJumpTrans.hasOldTransitionPos).toBe(true)
    earth.mesh!.position.set(0, 0, 130)
    adjustCameraAfterDateJump(host, lookState, preJumpTrans)
    expect(host.cameraTransition.endOffset!.z).toBeCloseTo(10, 4)
    expect(host.controls.update).toHaveBeenCalled()

    // Focused body tracks jump with rotated offset
    host.cameraTransition = null
    host.focusedBody = earth
    host.camera.position.set(0, 5, 140)
    const preJumpFocus = capturePreJumpPositions(host)
    expect(preJumpFocus.hasOldFocusedPos).toBe(true)
    earth.mesh!.position.set(-130, 0, 0)
    adjustCameraAfterDateJump(host, lookState, preJumpFocus)
    expect(host.controls.target.x).toBeCloseTo(-130, 4)
  })

  it('steps camera across surface view, active journey, paused journey, transitions, focused tracking, and free camera', () => {
    const host = createMockCameraHost()
    const lookState = createSurfaceLookState()
    const lastFreeZoomTarget = new THREE.Vector3(0, 0, 0)
    const earth = host.planets[0]
    const sc = host.spacecrafts[0]

    // 1. Surface view
    host.surfaceViewBody = earth
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.016, journeyPlaying: false })
    expect(host.controls.enabled).toBe(false)

    // 2. Active journey playing
    host.surfaceViewBody = null
    host.focusedBody = sc
    host.spacecraftJourney = {
      spacecraft: sc,
      progress: 0.5,
      isPaused: false,
      isComplete: false,
      userTookCamera: false,
    } as unknown as SpacecraftJourneyState
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.016, journeyPlaying: true })
    expect(host.controls.enabled).toBe(true)
    expect(host.previousBodyPosition).not.toBeNull()

    // 3. Paused journey
    host.spacecraftJourney.isPaused = true
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.016, journeyPlaying: false })
    expect(host.controls.update).toHaveBeenCalled()

    // 4. Camera transition completing
    host.spacecraftJourney = null
    host.cameraTransition = {
      startPos: new THREE.Vector3(0, 0, 0),
      endPos: new THREE.Vector3(140, 0, 0),
      startTarget: new THREE.Vector3(0, 0, 0),
      endTarget: new THREE.Vector3(130, 0, 0),
      targetBody: earth,
      endOffset: new THREE.Vector3(10, 0, 0),
      progress: 0.95,
      duration: 1.0,
    }
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.1, journeyPlaying: false })
    expect(host.cameraTransition).toBeNull()
    expect(host.updateZoomLimits).toHaveBeenCalled()

    // 5. Focused body delta tracking
    host.focusedBody = earth
    host.previousBodyPosition = new THREE.Vector3(120, 0, 0)
    host.camera.position.set(125, 0, 0)
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.016, journeyPlaying: false })
    expect(host.camera.position.x).toBeCloseTo(135, 5)
    expect(host.controls.target.x).toBeCloseTo(130, 5)

    // 6. Free camera target movement triggers zoom limit update
    host.focusedBody = null
    host.controls.target.set(5, 0, 0)
    stepSceneCamera({ host, lookState, lastFreeZoomTarget, rawDelta: 0.016, journeyPlaying: false })
    expect(lastFreeZoomTarget.x).toBe(5)
    expect(host.updateZoomLimits).toHaveBeenCalledTimes(2)
  })

  it('detaches camera cleanly and applies/clears smooth viewport framing offsets', () => {
    const host = createMockCameraHost()
    const lookState = createSurfaceLookState()
    host.tourMode = true
    host.spacecraftJourney = {
      spacecraft: host.spacecrafts[0],
    } as unknown as SpacecraftJourneyState
    host.focusedBody = host.planets[0]
    host.focusedStar = new THREE.Mesh()
    host.focusedConstellation = 'Orion'
    lookState.isSurfaceDragging = true

    detachSceneCamera(host, lookState)
    expect(host.stopSpacecraftJourney).toHaveBeenCalledWith(true)
    expect(host.tourMode).toBe(false)
    expect(host.focusedBody).toBeNull()
    expect(host.focusedStar).toBeNull()
    expect(host.focusedConstellation).toBeNull()
    expect(lookState.isSurfaceDragging).toBe(false)
    expect(host.spacecrafts[0].setShadowCasting).toHaveBeenCalledWith(false)

    // Viewport framing smooth convergence, suppression, and clear
    const framing = createViewportFramingState()
    setCameraViewportFramingOffset({
      camera: host.camera,
      framing,
      offsetX: 100,
      offsetY: 50,
      immediate: false,
      suppressOffset: false,
    })
    expect(applyCameraViewportFraming(host.camera, framing, 0.05, false)).toBe(true)
    expect(host.camera.view?.enabled).toBe(true)

    // Non-finite inputs reset to 0 and clear offset when immediate
    setCameraViewportFramingOffset({
      camera: host.camera,
      framing,
      offsetX: Number.NaN,
      offsetY: Infinity,
      immediate: true,
      suppressOffset: false,
    })
    expect(host.camera.view?.enabled).toBe(false)

    // Guard when camera lacks setViewOffset
    expect(applyCameraViewportFraming({} as THREE.PerspectiveCamera, framing, 0.016, false)).toBe(
      false,
    )
  })
})
