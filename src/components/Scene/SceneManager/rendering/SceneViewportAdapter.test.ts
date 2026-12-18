import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PreferencesManager } from '../../../../store'
import type { StarfieldHandle } from '../../../../utils/rendering/belt-builder'
import type { EnvironmentMapHandle } from '../../../../utils/rendering/environment-map-generator'
import type { LineBatcher } from '../../../../utils/rendering/line-batcher'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import {
  applyAdaptivePixelRatio,
  createAdaptiveResolutionState,
  disposeSceneObject,
  disposeSceneResources,
  resizeSceneViewport,
  stepAdaptiveResolution,
  toggleAdaptiveResolutionPreference,
} from './SceneViewportAdapter'

describe('SceneViewportAdapter', () => {
  beforeEach(() => {
    PreferencesManager.reset()
    vi.restoreAllMocks()
  })

  it('applies adaptive pixel ratio with clamping, no-op threshold, and setSize fallback', () => {
    const state = createAdaptiveResolutionState()
    state.basePixelRatio = 2
    state.currentPixelRatio = 2
    const renderer = { setPixelRatio: vi.fn() } as unknown as THREE.WebGLRenderer
    const composerWithDpr = {
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
    } as unknown as EffectComposer
    const bloomPass = { setSize: vi.fn() } as unknown as UnrealBloomPass

    // No-op when delta < 0.01
    expect(applyAdaptivePixelRatio(state, renderer, composerWithDpr, bloomPass, 2.005)).toBe(false)
    expect(renderer.setPixelRatio).not.toHaveBeenCalled()

    // Applies clamped DPR via composer.setPixelRatio
    expect(applyAdaptivePixelRatio(state, renderer, composerWithDpr, bloomPass, 0.5)).toBe(true)
    expect(state.currentPixelRatio).toBe(0.75)
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(0.75)
    expect(composerWithDpr.setPixelRatio).toHaveBeenCalledWith(0.75)
    expect(bloomPass.setSize).toHaveBeenCalled()

    // Fallback to composer.setSize when composer.setPixelRatio is absent
    const composerFallback = { setSize: vi.fn() } as unknown as EffectComposer
    expect(applyAdaptivePixelRatio(state, renderer, composerFallback, bloomPass, 1.5)).toBe(true)
    expect(composerFallback.setSize).toHaveBeenCalledWith(window.innerWidth, window.innerHeight)
  })

  it('steps adaptive resolution down on sustained slow frames, respects cooldown, and steps back up on fast frames', () => {
    const state = createAdaptiveResolutionState()
    state.basePixelRatio = 2
    state.currentPixelRatio = 2
    state.isMobileDevice = true
    const renderer = { setPixelRatio: vi.fn() } as unknown as THREE.WebGLRenderer
    const composer = { setPixelRatio: vi.fn() } as unknown as EffectComposer
    const bloomPass = { setSize: vi.fn() } as unknown as UnrealBloomPass

    // Cooldown frames decrement without stepping
    state.adaptiveCooldownFrames = 2
    expect(stepAdaptiveResolution(state, renderer, composer, bloomPass, 50)).toBe(false)
    expect(state.adaptiveCooldownFrames).toBe(1)
    expect(stepAdaptiveResolution(state, renderer, composer, bloomPass, 50)).toBe(false)
    expect(state.adaptiveCooldownFrames).toBe(0)

    // Sustained slow frames trigger step-down on mobile (45 samples)
    state.smoothedFrameMs = 45
    let steppedDown = false
    for (let i = 0; i < 45; i++) {
      steppedDown = stepAdaptiveResolution(state, renderer, composer, bloomPass, 45)
    }
    expect(steppedDown).toBe(true)
    expect(state.currentPixelRatio).toBe(1.75)
    expect(state.adaptiveCooldownFrames).toBe(120)

    // Neutral frame resets counters
    state.adaptiveCooldownFrames = 0
    state.smoothedFrameMs = 16
    state.adaptiveSampleCount = 10
    state.adaptiveStepUpFrames = 10
    expect(stepAdaptiveResolution(state, renderer, composer, bloomPass, 16)).toBe(false)
    expect(state.adaptiveSampleCount).toBe(0)
    expect(state.adaptiveStepUpFrames).toBe(0)

    // Sustained fast frames (< 13ms) step back up after 300 samples
    state.smoothedFrameMs = 8
    let steppedUp = false
    for (let i = 0; i < 300; i++) {
      steppedUp = stepAdaptiveResolution(state, renderer, composer, bloomPass, 8)
    }
    expect(steppedUp).toBe(true)
    expect(state.currentPixelRatio).toBe(2)
  })

  it('toggles adaptive resolution preference and restores base DPR when disabling', () => {
    const state = createAdaptiveResolutionState()
    state.basePixelRatio = 2
    state.currentPixelRatio = 1.5
    const renderer = { setPixelRatio: vi.fn() } as unknown as THREE.WebGLRenderer
    const composer = { setPixelRatio: vi.fn() } as unknown as EffectComposer
    const bloomPass = { setSize: vi.fn() } as unknown as UnrealBloomPass

    expect(
      toggleAdaptiveResolutionPreference({
        state,
        enabled: true,
        renderer,
        composer,
        bloomPass,
      }),
    ).toBe(false)
    expect(PreferencesManager.get('adaptiveResolution')).toBe(true)

    expect(
      toggleAdaptiveResolutionPreference({
        state,
        enabled: false,
        renderer,
        composer,
        bloomPass,
      }),
    ).toBe(true)
    expect(state.currentPixelRatio).toBe(2)
    expect(PreferencesManager.get('adaptiveResolution')).toBe(false)
  })

  it('resizes viewport camera, renderer, composer, bloom, and flags shadow update', () => {
    const state = createAdaptiveResolutionState()
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000)
    const updateProjSpy = vi.spyOn(camera, 'updateProjectionMatrix')
    const renderer = {
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      shadowMap: { needsUpdate: false },
    } as unknown as THREE.WebGLRenderer
    const composer = { setSize: vi.fn() } as unknown as EffectComposer
    const bloomPass = { setSize: vi.fn() } as unknown as UnrealBloomPass

    resizeSceneViewport(state, camera, renderer, composer, bloomPass)

    expect(updateProjSpy).toHaveBeenCalled()
    expect(renderer.setSize).toHaveBeenCalledWith(window.innerWidth, window.innerHeight)
    expect(composer.setSize).toHaveBeenCalledWith(window.innerWidth, window.innerHeight)
    expect(bloomPass.setSize).toHaveBeenCalled()
    expect(renderer.shadowMap.needsUpdate).toBe(true)
  })

  it('disposes single-material and multi-material scene objects including texture maps, and full scene resources', () => {
    const scene = new THREE.Scene()
    expect(() => disposeSceneObject(scene, null)).not.toThrow()

    const singleTex = new THREE.Texture()
    const singleTexDispose = vi.spyOn(singleTex, 'dispose')
    const singleMat = new THREE.MeshBasicMaterial({ map: singleTex })
    const singleMatDispose = vi.spyOn(singleMat, 'dispose')
    const singleMesh = new THREE.Mesh(new THREE.BoxGeometry(), singleMat)
    const singleGeomDispose = vi.spyOn(singleMesh.geometry, 'dispose')
    scene.add(singleMesh)

    disposeSceneObject(scene, singleMesh)
    expect(singleGeomDispose).toHaveBeenCalled()
    expect(singleTexDispose).toHaveBeenCalled()
    expect(singleMatDispose).toHaveBeenCalled()
    expect(scene.children).not.toContain(singleMesh)

    // Array material disposal (including texture map on each element)
    const texA = new THREE.Texture()
    const texB = new THREE.Texture()
    const texADispose = vi.spyOn(texA, 'dispose')
    const texBDispose = vi.spyOn(texB, 'dispose')
    const matA = new THREE.MeshBasicMaterial({ map: texA })
    const matB = new THREE.MeshBasicMaterial({ map: texB })
    const matADispose = vi.spyOn(matA, 'dispose')
    const matBDispose = vi.spyOn(matB, 'dispose')
    const multiMesh = new THREE.Mesh(new THREE.BoxGeometry(), [matA, matB])
    scene.add(multiMesh)

    disposeSceneObject(scene, multiMesh)
    expect(texADispose).toHaveBeenCalled()
    expect(texBDispose).toHaveBeenCalled()
    expect(matADispose).toHaveBeenCalled()
    expect(matBDispose).toHaveBeenCalled()

    // Full resource disposal
    const parentEl = document.createElement('div')
    const canvas = document.createElement('canvas')
    parentEl.appendChild(canvas)
    const texGenDispose = vi.spyOn(TextureGenerator, 'dispose')
    const shadowMapDispose = vi.fn()
    const planetDispose = vi.fn()
    const cometDispose = vi.fn()
    const scDispose = vi.fn()
    const constDispose = vi.fn()
    const starDispose = vi.fn()
    const envDispose = vi.fn()
    const batchDispose = vi.fn()
    const outDispose = vi.fn()
    const bloomDispose = vi.fn()
    const ctrlDispose = vi.fn()
    const compDispose = vi.fn()
    const renDispose = vi.fn()

    disposeSceneResources({
      scene,
      planets: [{ dispose: planetDispose } as unknown as CelestialBody],
      comets: [{ dispose: cometDispose } as unknown as Comet],
      spacecrafts: [{ dispose: scDispose } as unknown as Spacecraft],
      constellationManager: { dispose: constDispose } as unknown as ConstellationManager,
      starfieldHandle: { dispose: starDispose } as unknown as StarfieldHandle,
      envMapHandle: { dispose: envDispose } as unknown as EnvironmentMapHandle,
      lineBatcher: { dispose: batchDispose } as unknown as LineBatcher,
      asteroidBelt: null,
      kuiperBelt: null,
      habitableZoneMesh: null,
      eclipticGridMesh: null,
      measureLine: null,
      measureLabel: null,
      pointLight: { shadow: { map: { dispose: shadowMapDispose } } } as unknown as THREE.PointLight,
      outputPass: { dispose: outDispose } as unknown as OutputPass,
      bloomPass: { dispose: bloomDispose } as unknown as UnrealBloomPass,
      controls: { dispose: ctrlDispose } as unknown as OrbitControls,
      composer: { dispose: compDispose } as unknown as EffectComposer,
      renderer: { dispose: renDispose, domElement: canvas } as unknown as THREE.WebGLRenderer,
    })

    expect(planetDispose).toHaveBeenCalled()
    expect(cometDispose).toHaveBeenCalled()
    expect(scDispose).toHaveBeenCalled()
    expect(constDispose).toHaveBeenCalled()
    expect(starDispose).toHaveBeenCalled()
    expect(envDispose).toHaveBeenCalled()
    expect(batchDispose).toHaveBeenCalled()
    expect(shadowMapDispose).toHaveBeenCalled()
    expect(outDispose).toHaveBeenCalled()
    expect(bloomDispose).toHaveBeenCalled()
    expect(ctrlDispose).toHaveBeenCalled()
    expect(compDispose).toHaveBeenCalled()
    expect(renDispose).toHaveBeenCalled()
    expect(parentEl.contains(canvas)).toBe(false)
    expect(texGenDispose).toHaveBeenCalled()
  })
})
