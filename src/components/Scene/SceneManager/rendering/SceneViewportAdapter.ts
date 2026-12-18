import type * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { PreferencesManager } from '../../../../store'
import type { StarfieldHandle } from '../../../../utils/rendering/belt-builder'
import type { EnvironmentMapHandle } from '../../../../utils/rendering/environment-map-generator'
import type { LineBatcher } from '../../../../utils/rendering/line-batcher'
import {
  isDataSaverEnabled,
  isLowPowerMobileDevice,
} from '../../../../utils/textures/texture-device'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { ConstellationManager } from '../../Constellations'
import type { Spacecraft } from '../../Spacecraft'
import { syncBloomResolution } from './ScenePostProcessing'
import { detectMobileViewport, getMaxDevicePixelRatio } from './SceneRendererSetup'

interface DisposableObject extends THREE.Object3D {
  geometry?: THREE.BufferGeometry
  material?: THREE.Material | THREE.Material[]
}

interface TexturedMaterial extends THREE.Material {
  map?: THREE.Texture | null
}

export interface AdaptiveResolutionState {
  basePixelRatio: number
  currentPixelRatio: number
  isMobileDevice: boolean
  smoothedFrameMs: number
  adaptiveSampleCount: number
  adaptiveCooldownFrames: number
  adaptiveStepUpFrames: number
}

export interface DisposeSceneResourcesParams {
  scene: THREE.Scene
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  constellationManager: ConstellationManager
  starfieldHandle: StarfieldHandle | null
  envMapHandle: EnvironmentMapHandle | null
  lineBatcher: LineBatcher | null
  asteroidBelt: THREE.InstancedMesh | null
  kuiperBelt: THREE.InstancedMesh | null
  habitableZoneMesh: THREE.Mesh | null
  eclipticGridMesh: THREE.PolarGridHelper | null
  measureLine: THREE.Line | null
  measureLabel: THREE.Sprite | null
  pointLight: THREE.PointLight | undefined
  outputPass: OutputPass | undefined
  bloomPass: UnrealBloomPass | undefined
  controls: OrbitControls | undefined
  composer: EffectComposer | undefined
  renderer: THREE.WebGLRenderer | undefined
}

export function createAdaptiveResolutionState(): AdaptiveResolutionState {
  return {
    basePixelRatio: 1,
    currentPixelRatio: 1,
    isMobileDevice: false,
    smoothedFrameMs: 16.67,
    adaptiveSampleCount: 0,
    adaptiveCooldownFrames: 0,
    adaptiveStepUpFrames: 0,
  }
}

export function applyAdaptivePixelRatio(
  state: AdaptiveResolutionState,
  renderer: THREE.WebGLRenderer,
  composer: EffectComposer | undefined,
  bloomPass: UnrealBloomPass | undefined,
  nextDpr: number,
): boolean {
  const clamped = Math.max(0.75, Math.min(state.basePixelRatio, nextDpr))
  if (Math.abs(clamped - state.currentPixelRatio) < 0.01) {
    return false
  }
  state.currentPixelRatio = clamped
  renderer.setPixelRatio(clamped)
  if (composer && typeof composer.setPixelRatio === 'function') {
    composer.setPixelRatio(clamped)
  } else {
    composer?.setSize(window.innerWidth, window.innerHeight)
  }
  syncBloomResolution(bloomPass, state.isMobileDevice)
  return true
}

export function toggleAdaptiveResolutionPreference(params: {
  state: AdaptiveResolutionState
  enabled: boolean
  renderer: THREE.WebGLRenderer
  composer: EffectComposer | undefined
  bloomPass: UnrealBloomPass | undefined
}): boolean {
  const { state, enabled, renderer, composer, bloomPass } = params
  const nextEnabled = Boolean(enabled)
  PreferencesManager.set('adaptiveResolution', nextEnabled)
  if (!nextEnabled && state.currentPixelRatio !== state.basePixelRatio) {
    return applyAdaptivePixelRatio(state, renderer, composer, bloomPass, state.basePixelRatio)
  }
  return false
}

export function stepAdaptiveResolution(
  state: AdaptiveResolutionState,
  renderer: THREE.WebGLRenderer,
  composer: EffectComposer | undefined,
  bloomPass: UnrealBloomPass | undefined,
  frameMs: number,
): boolean {
  if (state.adaptiveCooldownFrames > 0) {
    state.adaptiveCooldownFrames--
    state.smoothedFrameMs = 16.67
    return false
  }
  const clampedMs = Math.min(frameMs, 60)
  state.smoothedFrameMs = state.smoothedFrameMs * 0.92 + clampedMs * 0.08

  const minRatio = state.isMobileDevice ? 0.75 : 0.85
  const stepDownThreshold = state.currentPixelRatio > 1.0 ? 28.0 : 38.0
  const slowSamplesRequired = state.isMobileDevice ? 45 : 120
  const cooldownFrames = state.isMobileDevice ? 120 : 240
  if (state.smoothedFrameMs > stepDownThreshold && state.currentPixelRatio > minRatio) {
    state.adaptiveSampleCount++
    state.adaptiveStepUpFrames = 0
    if (state.adaptiveSampleCount >= slowSamplesRequired) {
      state.adaptiveSampleCount = 0
      state.adaptiveCooldownFrames = cooldownFrames
      const next = Math.max(minRatio, Math.round((state.currentPixelRatio - 0.25) * 100) / 100)
      return applyAdaptivePixelRatio(state, renderer, composer, bloomPass, next)
    }
  } else if (state.smoothedFrameMs < 13.0 && state.currentPixelRatio < state.basePixelRatio) {
    state.adaptiveStepUpFrames++
    state.adaptiveSampleCount = 0
    if (state.adaptiveStepUpFrames >= 300) {
      state.adaptiveStepUpFrames = 0
      state.adaptiveCooldownFrames = cooldownFrames
      const next = Math.min(
        state.basePixelRatio,
        Math.round((state.currentPixelRatio + 0.25) * 100) / 100,
      )
      return applyAdaptivePixelRatio(state, renderer, composer, bloomPass, next)
    }
  } else {
    state.adaptiveSampleCount = 0
    state.adaptiveStepUpFrames = 0
  }
  return false
}

export function resizeSceneViewport(
  state: AdaptiveResolutionState,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  composer: EffectComposer,
  bloomPass: UnrealBloomPass,
): void {
  const isMobile = detectMobileViewport()
  state.isMobileDevice = isMobile
  const maxDPR = getMaxDevicePixelRatio(
    isMobile,
    isMobile && isLowPowerMobileDevice(),
    isDataSaverEnabled(),
  )
  state.basePixelRatio = Math.min(window.devicePixelRatio || 1, maxDPR)
  state.currentPixelRatio = state.basePixelRatio

  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(state.currentPixelRatio)
  renderer.setSize(window.innerWidth, window.innerHeight)
  composer.setSize(window.innerWidth, window.innerHeight)
  syncBloomResolution(bloomPass, isMobile)
  if (renderer?.shadowMap) {
    renderer.shadowMap.needsUpdate = true
  }
}

function disposeSingleMaterial(material: THREE.Material | undefined): void {
  if (!material) {
    return
  }
  const textured = material as TexturedMaterial
  textured.map?.dispose?.()
  textured.dispose?.()
}

export function disposeSceneObject(scene: THREE.Scene, obj: THREE.Object3D | null): void {
  if (!obj) {
    return
  }
  const disposable = obj as DisposableObject
  disposable.geometry?.dispose?.()
  if (Array.isArray(disposable.material)) {
    disposable.material.forEach((m) => disposeSingleMaterial(m))
  } else {
    disposeSingleMaterial(disposable.material)
  }
  scene.remove(obj)
}

export function disposeSceneResources(params: DisposeSceneResourcesParams): void {
  const {
    scene,
    planets,
    comets,
    spacecrafts,
    constellationManager,
    starfieldHandle,
    envMapHandle,
    lineBatcher,
    asteroidBelt,
    kuiperBelt,
    habitableZoneMesh,
    eclipticGridMesh,
    measureLine,
    measureLabel,
    pointLight,
    outputPass,
    bloomPass,
    controls,
    composer,
    renderer,
  } = params

  comets.forEach((comet) => comet.dispose?.())
  spacecrafts.forEach((sc) => sc.dispose?.())
  planets.forEach((planet) => planet.dispose?.())

  constellationManager.dispose()
  starfieldHandle?.dispose()
  envMapHandle?.dispose()
  lineBatcher?.dispose()

  disposeSceneObject(scene, asteroidBelt)
  disposeSceneObject(scene, kuiperBelt)
  disposeSceneObject(scene, habitableZoneMesh)
  disposeSceneObject(scene, eclipticGridMesh)
  disposeSceneObject(scene, measureLine)
  disposeSceneObject(scene, measureLabel)

  pointLight?.shadow?.map?.dispose?.()
  outputPass?.dispose?.()
  bloomPass?.dispose?.()
  controls?.dispose?.()
  composer?.dispose?.()

  if (renderer) {
    renderer.dispose()
    renderer.domElement?.parentElement?.removeChild(renderer.domElement)
  }

  TextureGenerator.dispose()
}
