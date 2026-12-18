import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'

import type { LineBatcher } from '../../../../utils/rendering/line-batcher'
import {
  isDataSaverEnabled,
  isLowPowerMobileDevice,
  isMobileTextureViewport,
} from '../../../../utils/textures/texture-device'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import { type BootWebGLContext, SOLAR_LIGHT_INTENSITY } from '../SceneTypes'
import { patchPointLightReversedDepthShader } from './ScenePostProcessing'

interface ExtendedWebGLRendererParameters extends THREE.WebGLRendererParameters {
  reversedDepthBuffer?: boolean
}

export interface DeviceRenderProfile {
  isMobile: boolean
  isLowPowerMobile: boolean
  isDataSaver: boolean
  dpr: number
  isIntelD3D11: boolean
  supportsReversedDepth: boolean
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

export function detectMobileViewport(): boolean {
  return isMobileTextureViewport()
}

export function getMaxDevicePixelRatio(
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
  const supportsReversedDepth = !isIntelD3D11 && Boolean(glCtx?.getExtension?.('EXT_clip_control'))

  return { isMobile, isLowPowerMobile, isDataSaver, dpr, isIntelD3D11, supportsReversedDepth }
}

export function syncLineBatcherWithCamera(
  lineBatcher: LineBatcher | null,
  camera: THREE.PerspectiveCamera | undefined,
  controls: OrbitControls | undefined,
): void {
  if (!lineBatcher || !camera || !controls) {
    return
  }
  const rebaseDistance = Math.max(1e-4, camera.position.distanceTo(controls.target) * 0.25)
  lineBatcher.sync(camera.position, rebaseDistance)
}

export function createCameraAndRenderer(
  container: HTMLElement,
  bootWebGL: BootWebGLContext | null,
  profile: DeviceRenderProfile,
): { camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer } {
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

  const rendererParams: ExtendedWebGLRendererParameters = {
    canvas: bootWebGL?.canvas,
    context: bootWebGL?.context,
    antialias: false,
    powerPreference: 'high-performance',
    reversedDepthBuffer: profile.supportsReversedDepth,
    logarithmicDepthBuffer: !profile.supportsReversedDepth,
  }
  const renderer = new THREE.WebGLRenderer(rendererParams as THREE.WebGLRendererParameters)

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
  const ambientLight = new THREE.AmbientLight(
    0xffffff,
    realisticLighting
      ? SOLAR_LIGHT_INTENSITY.ambientRealistic
      : SOLAR_LIGHT_INTENSITY.ambientSchematic,
  )
  ambientLight.matrixAutoUpdate = false
  ambientLight.updateMatrix?.()
  scene.add(ambientLight)
  ambientLight.updateMatrixWorld?.(true)
  ambientLight.matrixWorldAutoUpdate = false

  const pointLight = new THREE.PointLight(
    0xfffcf5,
    realisticLighting ? SOLAR_LIGHT_INTENSITY.pointRealistic : SOLAR_LIGHT_INTENSITY.pointSchematic,
    0,
    0,
  )
  pointLight.castShadow = true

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
 * Compile all visible layer-0 scene shader programs ahead of the first frame using `compileAsync`.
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
    syncLineBatcherWithCamera(lineBatcher, camera, controls)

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
