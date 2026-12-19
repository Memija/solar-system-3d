import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftJourneyState } from '../SceneTypes'
import type { CameraControllerHost } from './SceneCameraController'
import {
  applyCameraViewportFraming,
  createViewportFramingState,
  detachSceneCamera,
  setCameraViewportFramingOffset,
} from './SceneCameraViewport'
import { createSurfaceLookState } from './SceneSurfaceView'

describe('SceneCameraViewport', () => {
  const origWidth = window.innerWidth
  const origHeight = window.innerHeight

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: origWidth, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: origHeight, configurable: true })
  })

  it('detaches camera, stops active journey and tour, clears focus/surface/shadow state, and refreshes zoom limits', () => {
    const sc = { setShadowCasting: vi.fn() } as unknown as Spacecraft
    const host = {
      camera: new THREE.PerspectiveCamera(),
      controls: { enabled: false, autoRotate: true } as unknown as OrbitControls,
      spacecrafts: [sc],
      tourMode: true,
      focusedBody: { data: { name: 'Earth' } } as unknown as CelestialBody,
      surfaceViewBody: { data: { name: 'Earth' } } as unknown as CelestialBody,
      previousBodyPosition: new THREE.Vector3(1, 2, 3),
      focusedStar: new THREE.Mesh(),
      focusedConstellation: 'Orion',
      cameraTransition: {
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        startTarget: new THREE.Vector3(),
        endTarget: new THREE.Vector3(),
        progress: 0.5,
        duration: 1.2,
      },
      spacecraftJourney: { spacecraft: sc } as unknown as SpacecraftJourneyState,
      stopSpacecraftJourney: vi.fn(),
      clearSpacecraftFocusedPreviews: vi.fn(),
      markRenderDirty: vi.fn(),
      updateZoomLimits: vi.fn(),
    } as unknown as CameraControllerHost
    host.camera.up.set(1, 0, 0)

    const lookState = createSurfaceLookState()
    lookState.isSurfaceDragging = true

    detachSceneCamera(host, lookState)

    expect(host.stopSpacecraftJourney).toHaveBeenCalledWith(true)
    expect(host.tourMode).toBe(false)
    expect(host.clearSpacecraftFocusedPreviews).toHaveBeenCalled()
    expect(host.focusedBody).toBeNull()
    expect(host.surfaceViewBody).toBeNull()
    expect(lookState.isSurfaceDragging).toBe(false)
    expect(host.previousBodyPosition).toBeNull()
    expect(host.focusedStar).toBeNull()
    expect(host.focusedConstellation).toBeNull()
    expect(host.camera.up).toEqual(new THREE.Vector3(0, 1, 0))
    expect(host.controls.enabled).toBe(true)
    expect(host.controls.autoRotate).toBe(false)
    expect(host.cameraTransition).toBeNull()
    expect(sc.setShadowCasting).toHaveBeenCalledWith(false)
    expect(host.markRenderDirty).toHaveBeenCalled()
    expect(host.updateZoomLimits).toHaveBeenCalled()
  })

  it('converges viewport framing smoothly, skips redundant updates once settled, and responds to viewport resize', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true })

    const camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.01, 10000)
    const setOffsetSpy = vi.spyOn(camera, 'setViewOffset')
    const clearOffsetSpy = vi.spyOn(camera, 'clearViewOffset')
    const framing = createViewportFramingState()

    // Guard when camera lacks view-offset methods
    expect(applyCameraViewportFraming({} as THREE.PerspectiveCamera, framing, 0.016, false)).toBe(
      false,
    )

    // Zero offset with no active view returns false without touching camera
    expect(applyCameraViewportFraming(camera, framing, 0.016, false)).toBe(false)
    expect(setOffsetSpy).not.toHaveBeenCalled()

    // Deferred target converges smoothly over positive rawDelta
    setCameraViewportFramingOffset({
      camera,
      framing,
      offsetX: 0,
      offsetY: 120,
      immediate: false,
      suppressOffset: false,
    })
    expect(applyCameraViewportFraming(camera, framing, 0.05, false)).toBe(true)
    expect(framing.currentY).toBeGreaterThan(0)
    expect(framing.currentY).toBeLessThan(120)
    expect(camera.view?.enabled).toBe(true)

    // Snap with rawDelta = 0 converges in a single step, then subsequent frame is a no-op
    expect(applyCameraViewportFraming(camera, framing, 0, false)).toBe(true)
    expect(framing.currentY).toBe(120)
    expect(applyCameraViewportFraming(camera, framing, 0.016, false)).toBe(false)

    // Resizing window reapplies offset with updated dimensions
    Object.defineProperty(window, 'innerWidth', { value: 844, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true })
    expect(applyCameraViewportFraming(camera, framing, 0.016, false)).toBe(true)
    expect(framing.appliedWidth).toBe(844)
    expect(framing.appliedHeight).toBe(390)

    // Suppressing offset (e.g. surface view) clears view offset once converged to 0
    expect(applyCameraViewportFraming(camera, framing, 0, true)).toBe(true)
    expect(clearOffsetSpy).toHaveBeenCalled()
    expect(camera.view?.enabled).toBe(false)
    expect(framing.appliedWidth).toBe(0)
  })

  it('sanitizes non-finite framing offsets and clears offset when viewport dimensions are zero', () => {
    const camera = new THREE.PerspectiveCamera()
    const framing = createViewportFramingState()

    setCameraViewportFramingOffset({
      camera,
      framing,
      offsetX: 100,
      offsetY: 40,
      immediate: true,
      suppressOffset: false,
    })
    expect(camera.view?.enabled).toBe(true)

    // Zero viewport width clears active view offset
    Object.defineProperty(window, 'innerWidth', { value: 0, configurable: true })
    expect(applyCameraViewportFraming(camera, framing, 0, false)).toBe(true)
    expect(camera.view?.enabled).toBe(false)

    // Non-finite inputs reset cleanly to (0, 0)
    setCameraViewportFramingOffset({
      camera,
      framing,
      offsetX: Number.NaN,
      offsetY: Infinity,
      immediate: true,
      suppressOffset: false,
    })
    expect(framing.targetX).toBe(0)
    expect(framing.targetY).toBe(0)
    expect(framing.currentX).toBe(0)
    expect(framing.currentY).toBe(0)
  })
})
