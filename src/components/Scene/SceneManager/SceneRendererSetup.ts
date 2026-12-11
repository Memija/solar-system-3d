import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import type { StarfieldHandle } from '../../../utils/rendering/belt-builder'
import type { EnvironmentMapHandle } from '../../../utils/rendering/environment-map-generator'
import type { LineBatcher } from '../../../utils/rendering/line-batcher'
import {
  isDataSaverEnabled,
  isLowPowerMobileDevice,
  isMobileTextureViewport,
} from '../../../utils/textures/texture-device'
import { TextureGenerator } from '../../../utils/textures/texture-generator'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import { patchPointLightReversedDepthShader, syncBloomResolution } from './ScenePostProcessing'
import type { BootWebGLContext } from './SceneTypes'

interface ExtendedWebGLRendererParameters extends THREE.WebGLRendererParameters {
  reversedDepthBuffer?: boolean
}

interface DisposableObject extends THREE.Object3D {
  geometry?: THREE.BufferGeometry
  material?: THREE.Material | THREE.Material[]
}

interface TexturedMaterial extends THREE.Material {
  map?: THREE.Texture | null
}

export interface DeviceRenderProfile {
  isMobile: boolean
  isLowPowerMobile: boolean
  isDataSaver: boolean
  dpr: number
  isIntelD3D11: boolean
  supportsReversedDepth: boolean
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

export interface PrecompileShadersParams {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer | undefined
  composer: EffectComposer | undefined
  controls: OrbitControls
  clock: THREE.Clock
  lineBatcher: LineBatcher | null
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  showComets: boolean
  showSpacecrafts: boolean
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

export function detectMobileViewport(): boolean {
  return isMobileTextureViewport()
}

function getMaxDevicePixelRatio(
  isMobile: boolean,
  isLowPowerMobile: boolean,
  isDataSaver: boolean,
): number {
  if (isDataSaver) {
    return 1
  }
  if (isLowPowerMobile) {
    return 1.25
  }
  return isMobile ? 1.5 : 2
}

export function detectDeviceRenderProfile(bootWebGL: BootWebGLContext | null): DeviceRenderProfile {
  const isMobile = detectMobileViewport()
  const isDataSaver = isDataSaverEnabled()
  const isLowPowerMobile = isMobile && isLowPowerMobileDevice()
  const maxDPR = getMaxDevicePixelRatio(isMobile, isLowPowerMobile, isDataSaver)
  const dpr = Math.min(window.devicePixelRatio || 1, maxDPR)

  const glCtx = bootWebGL?.context
  const dbgExt = glCtx?.getExtension?.('WEBGL_debug_renderer_info')
  const unmaskedRenderer = (dbgExt && glCtx?.getParameter?.(dbgExt.UNMASKED_RENDERER_WEBGL)) || ''
  const isIntelD3D11 =
    /Intel/i.test(String(unmaskedRenderer)) && /D3D11/i.test(String(unmaskedRenderer))
  // On Intel D3D11 GPUs, clearDepth(0.0) under EXT_clip_control bypasses hardware Hi-Z fast depth clear
  // on the 8192x4096 PointLightShadow atlas and 4x MSAA target (~3 ms/frame slower than logarithmicDepthBuffer).
  const supportsReversedDepth = !isIntelD3D11 && Boolean(glCtx?.getExtension?.('EXT_clip_control'))

  return { isMobile, isLowPowerMobile, isDataSaver, dpr, isIntelD3D11, supportsReversedDepth }
}

export function createCameraAndRenderer(
  container: HTMLElement,
  bootWebGL: BootWebGLContext | null,
  profile: DeviceRenderProfile,
): { camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer } {
  // Reversed-Z (EXT_clip_control) or logarithmic depth buffer + 1e-4 near plane allows seamless zoom
  // from 50,000-unit skybox right down to 0.0055-unit realistic-scale planets and spacecraft without
  // clipping or Z-fighting. Prefer reversed-Z when supported so fragment shaders do not write gl_FragDepth
  // and hardware early-Z remains enabled.
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.0001,
    100000,
  )
  camera.position.set(0, 100, 400)

  if (profile.supportsReversedDepth) {
    patchPointLightReversedDepthShader()
  }

  // Canvas-level MSAA is disabled: every frame is drawn through the EffectComposer, whose
  // multisampled HalfFloat render target performs the anti-aliasing. A multisampled default
  // framebuffer would only add memory and resolve bandwidth for the final fullscreen quad.
  // Adopt the context created by the boot WebGL probe (if any) instead of creating a second one.
  const rendererParams: ExtendedWebGLRendererParameters = {
    canvas: bootWebGL?.canvas,
    context: bootWebGL?.context,
    antialias: false,
    powerPreference: 'high-performance',
    reversedDepthBuffer: profile.supportsReversedDepth,
    logarithmicDepthBuffer: !profile.supportsReversedDepth,
  }
  const renderer = new THREE.WebGLRenderer(rendererParams as THREE.WebGLRendererParameters)

  // Avoid synchronous program/shader info-log round-trips to the GPU process in production builds
  if (import.meta.env.PROD && renderer.debug) {
    renderer.debug.checkShaderErrors = false
  }
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(profile.dpr)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  if (renderer.info) {
    renderer.info.autoReset = false
  }
  container.appendChild(renderer.domElement)

  const rawMaxAniso = renderer.capabilities?.getMaxAnisotropy?.() ?? 16
  TextureGenerator.setMaxAnisotropy(profile.isMobile ? Math.min(rawMaxAniso, 4) : rawMaxAniso)

  return { camera, renderer }
}

export function createSolarLights(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  realisticLighting: boolean,
  profile: DeviceRenderProfile,
): { ambientLight: THREE.AmbientLight; pointLight: THREE.PointLight } {
  const ambientLight = new THREE.AmbientLight(0xffffff, realisticLighting ? 0.04 : 0.16)
  ambientLight.matrixAutoUpdate = false
  ambientLight.updateMatrix?.()
  scene.add(ambientLight)
  ambientLight.updateMatrixWorld?.(true)
  ambientLight.matrixWorldAutoUpdate = false

  const pointLight = new THREE.PointLight(0xfffcf5, realisticLighting ? 3.45 : 3.1, 0, 0)
  pointLight.castShadow = true

  // Point-light shadows are packed into a 4x2 atlas of cube faces, so the backing texture is
  // (4 * mapSize) x (2 * mapSize) plus an equally sized depth buffer. 2048 on discrete GPUs,
  // 1024 on Intel D3D11 (75% less fill-rate), and 512 on mobile (94% less VRAM & fill-rate).
  const shadowMapSize = profile.isMobile ? 512 : profile.isIntelD3D11 ? 1024 : 2048
  pointLight.shadow.mapSize.width = shadowMapSize
  pointLight.shadow.mapSize.height = shadowMapSize
  pointLight.shadow.camera.near = 10
  pointLight.shadow.camera.far = 2000
  pointLight.shadow.bias = -0.0001
  pointLight.shadow.normalBias = 0.05
  pointLight.matrixAutoUpdate = false
  pointLight.updateMatrix?.()
  scene.add(pointLight)
  pointLight.updateMatrixWorld?.(true)
  pointLight.matrixWorldAutoUpdate = false

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  return { ambientLight, pointLight }
}

function isRenderableObject(node: THREE.Object3D): boolean {
  return (
    (node as THREE.Mesh).isMesh === true ||
    (node as THREE.Points).isPoints === true ||
    (node as THREE.Line).isLine === true ||
    (node as THREE.Sprite).isSprite === true
  )
}

/**
 * Compile all scene shader programs ahead of the first frame using the renderer's
 * non-blocking `compileAsync` (backed by KHR_parallel_shader_compile where available).
 * Without this, ~30 programs are linked synchronously during the first render, freezing
 * the main thread for several seconds on integrated GPUs.
 */
export async function precompileSceneShaders(params: PrecompileShadersParams): Promise<void> {
  const {
    scene,
    camera,
    renderer,
    composer,
    controls,
    clock,
    lineBatcher,
    planets,
    comets,
    spacecrafts,
    showComets,
    showSpacecrafts,
  } = params

  if (!renderer || typeof renderer.compileAsync !== 'function') {
    return
  }

  try {
    // Sync the line batcher first so merged LineSegments meshes are present on layer 0
    // and individual source orbit/trail lines are already moved to layer 31.
    scene.updateMatrixWorld?.()
    const camPos = camera.position
    for (let i = 0; i < planets.length; i++) {
      planets[i].updateLOD?.(camPos, false)
    }
    if (showComets) {
      for (let i = 0; i < comets.length; i++) {
        comets[i].updateLOD?.(camPos, false)
      }
    }
    if (showSpacecrafts) {
      for (let i = 0; i < spacecrafts.length; i++) {
        spacecrafts[i].updateLOD?.(camPos, false)
      }
    }
    if (lineBatcher) {
      const rebaseDistance = Math.max(1e-4, camera.position.distanceTo(controls.target) * 0.25)
      lineBatcher.sync(camera.position, rebaseDistance)
    }

    // WebGLPrograms.getParameters only checks `currentRenderTarget === null` (offscreen vs screen
    // toneMapping / outputColorSpace). Bind the 1x1 non-MSAA stub writeBuffer instead of the
    // full-res MSAA readBuffer so precompilation doesn't block on MSAA FBO + Depth24 allocation.
    const previousTarget = renderer.getRenderTarget()
    renderer.setRenderTarget(composer?.writeBuffer ?? composer?.readBuffer ?? null)

    const origTraverse = scene.traverse
    const cameraLayers = camera.layers
    scene.traverse = (cb: (obj: THREE.Object3D) => unknown) => {
      const walkVisibleLayer0 = (node: THREE.Object3D) => {
        if (!node.visible) {
          return
        }
        if (isRenderableObject(node) && !node.layers.test(cameraLayers)) {
          return
        }
        cb(node)
        const children = node.children
        for (let i = 0, l = children.length; i < l; i++) {
          walkVisibleLayer0(children[i])
        }
      }
      walkVisibleLayer0(scene)
    }

    let pending: Promise<unknown>
    try {
      pending = renderer.compileAsync(scene, camera)
    } finally {
      scene.traverse = origTraverse
      renderer.setRenderTarget(previousTarget)
    }
    await pending
    clock?.getDelta?.()
  } catch {
    // Programs will compile lazily on first render instead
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

export function disposeSceneObject(scene: THREE.Scene, obj: THREE.Object3D | null): void {
  if (!obj) {
    return
  }
  const disposable = obj as DisposableObject
  disposable.geometry?.dispose?.()
  if (Array.isArray(disposable.material)) {
    disposable.material.forEach((m) => m?.dispose?.())
  } else if (disposable.material) {
    const textured = disposable.material as TexturedMaterial
    textured.map?.dispose?.()
    textured.dispose?.()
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
    if (renderer.domElement && renderer.domElement.parentElement) {
      renderer.domElement.parentElement.removeChild(renderer.domElement)
    }
  }

  TextureGenerator.dispose()
}
