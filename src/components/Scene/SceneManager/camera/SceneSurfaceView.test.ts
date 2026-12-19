import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Spacecraft } from '../../Spacecraft'
import type { SpacecraftJourneyState } from '../SceneTypes'
import {
  activateSurfaceView,
  attachSurfaceLookControls,
  createSurfaceLookState,
  type SurfaceViewHost,
  updateSurfaceViewCamera,
} from './SceneSurfaceView'

describe('SceneSurfaceView', () => {
  it('attaches surface pointer look controls, updates yaw/clamped pitch, and ignores non-primary or mismatched pointers', () => {
    const lookState = createSurfaceLookState()
    const markRenderDirty = vi.fn()

    // Fallback when domElement is missing
    const noopBindings = attachSurfaceLookControls({
      domElement: undefined,
      lookState,
      hasSurfaceView: () => true,
      markRenderDirty,
    })
    expect(() => noopBindings.onPointerUp()).not.toThrow()

    const canvas = document.createElement('canvas')
    let active = true
    const bindings = attachSurfaceLookControls({
      domElement: canvas,
      lookState,
      hasSurfaceView: () => active,
      markRenderDirty,
    })

    // Non-primary pointer ignored
    bindings.onPointerDown({
      isPrimary: false,
      pointerId: 2,
      clientX: 100,
      clientY: 100,
    } as PointerEvent)
    expect(lookState.isSurfaceDragging).toBe(false)

    // Primary pointer drag updates yaw and clamps pitch to [-0.35, 1.35]
    bindings.onPointerDown({
      isPrimary: true,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    } as PointerEvent)
    expect(lookState.isSurfaceDragging).toBe(true)

    // Wrong pointerId ignored during move
    bindings.onPointerMove({ pointerId: 99, clientX: 200, clientY: 200 } as PointerEvent)
    expect(markRenderDirty).not.toHaveBeenCalled()

    bindings.onPointerMove({ pointerId: 1, clientX: 150, clientY: 2000 } as PointerEvent)
    expect(lookState.surfaceYaw).toBeCloseTo(-0.2, 5)
    expect(lookState.surfacePitch).toBe(1.35)
    expect(markRenderDirty).toHaveBeenCalledTimes(1)

    bindings.onPointerMove({ pointerId: 1, clientX: 150, clientY: -2000 } as PointerEvent)
    expect(lookState.surfacePitch).toBe(-0.35)

    // Secondary pointerup does not cancel primary drag
    bindings.onPointerUp({ pointerId: 99 } as PointerEvent)
    expect(lookState.isSurfaceDragging).toBe(true)

    bindings.onPointerUp({ pointerId: 1 } as PointerEvent)
    expect(lookState.isSurfaceDragging).toBe(false)

    // Inactive surface view ignores pointerdown
    active = false
    bindings.onPointerDown({
      isPrimary: true,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    } as PointerEvent)
    expect(lookState.isSurfaceDragging).toBe(false)

    window.removeEventListener('pointermove', bindings.onPointerMove)
    window.removeEventListener('pointerup', bindings.onPointerUp)
    window.removeEventListener('pointercancel', bindings.onPointerUp)
  })

  it('positions surface camera above planet surface in realistic and schematic modes and handles degenerate zenith', () => {
    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3(), enabled: true } as unknown as OrbitControls
    const lookState = createSurfaceLookState()

    // Missing mesh is a safe no-op
    updateSurfaceViewCamera({
      target: { mesh: null } as unknown as CelestialBody,
      camera,
      controls,
      realisticDistances: false,
      lookState,
    })

    const mesh = new THREE.Mesh()
    mesh.position.set(100, 0, 0)
    const tiltGroup = new THREE.Group()
    tiltGroup.scale.setScalar(2)
    const target = {
      data: { name: 'Earth', radius: 5 },
      mesh,
      tiltGroup,
    } as unknown as CelestialBody

    updateSurfaceViewCamera({
      target,
      camera,
      controls,
      realisticDistances: true,
      lookState,
    })
    expect(controls.target.x).toBeCloseTo(100, 4)
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(5.4, 2)
    expect(camera.up.x).toBeCloseTo(1, 4)

    // Degenerate zero-scale matrix exercises fallback zenith/east vectors
    const degenerateMesh = {
      matrixWorld: new THREE.Matrix4().makeScale(0, 0, 0),
      updateMatrixWorld: vi.fn(),
      getWorldPosition: (out: THREE.Vector3) => out.set(0, 0, 0),
    } as unknown as THREE.Mesh
    updateSurfaceViewCamera({
      target: {
        data: { name: 'Zero', radius: 1 },
        mesh: degenerateMesh,
      } as unknown as CelestialBody,
      camera,
      controls,
      realisticDistances: false,
      lookState,
    })
    expect(camera.up.x).toBe(1)
  })

  it('activates surface view on dwarf planets/moons while stopping journeys and rejecting Sun/unknown targets', () => {
    const moon = {
      data: { name: 'Moon', radius: 0.3 },
      isMoon: true,
      mesh: new THREE.Mesh(),
      moons: [],
    } as unknown as CelestialBody
    const pluto = {
      data: { name: 'Pluto', radius: 0.2, isDwarfPlanet: true },
      isMoon: false,
      mesh: new THREE.Mesh(),
      moons: [moon],
    } as unknown as CelestialBody

    const sc = { setShadowCasting: vi.fn() } as unknown as Spacecraft
    const host: SurfaceViewHost = {
      planets: [pluto],
      spacecrafts: [sc],
      camera: new THREE.PerspectiveCamera(),
      controls: {
        target: new THREE.Vector3(),
        enabled: true,
        autoRotate: true,
      } as unknown as OrbitControls,
      realisticDistances: false,
      tourMode: true,
      showDwarfPlanets: false,
      showMoons: false,
      surfaceViewBody: null,
      focusedBody: pluto,
      previousBodyPosition: new THREE.Vector3(),
      focusedStar: null,
      focusedConstellation: null,
      cameraTransition: null,
      spacecraftJourney: { spacecraftName: 'ISS' } as unknown as SpacecraftJourneyState,
      markRenderDirty: vi.fn(),
      stopSpacecraftJourney: vi.fn(),
      clearSpacecraftFocusedPreviews: vi.fn(),
      toggleDwarfPlanets: vi.fn(),
      toggleMoons: vi.fn(),
    }
    const lookState = createSurfaceLookState()
    lookState.isSurfaceDragging = true

    expect(activateSurfaceView(host, lookState, 'Pluto')).toBe(true)
    expect(host.stopSpacecraftJourney).toHaveBeenCalledWith(true)
    expect(host.toggleDwarfPlanets).toHaveBeenCalledWith(true)
    expect(sc.setShadowCasting).toHaveBeenCalledWith(false)
    expect(lookState.isSurfaceDragging).toBe(false)
    expect(host.controls.enabled).toBe(false)

    expect(activateSurfaceView(host, lookState, 'Moon')).toBe(true)
    expect(host.toggleMoons).toHaveBeenCalledWith(true)

    expect(activateSurfaceView(host, lookState, '')).toBe(false)
    expect(host.controls.enabled).toBe(true)

    expect(activateSurfaceView(host, lookState, 'Missing')).toBe(false)
    expect(host.surfaceViewBody).toBeNull()
  })
})
