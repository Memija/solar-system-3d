import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { describe, expect, it, vi } from 'vitest'

import type { LineBatcher } from '../../../../utils/rendering/line-batcher'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import { type BootWebGLContext, SOLAR_LIGHT_INTENSITY } from '../SceneTypes'
import {
  createCameraAndRenderer,
  createSolarLights,
  detectDeviceRenderProfile,
  type DeviceRenderProfile,
  getMaxDevicePixelRatio,
  precompileSceneShaders,
  syncLineBatcherWithCamera,
} from './SceneRendererSetup'

describe('SceneRendererSetup', () => {
  it('computes max device pixel ratio across Data-Saver, low-power mobile, mobile, and desktop', () => {
    expect(getMaxDevicePixelRatio(false, false, true)).toBe(1)
    expect(getMaxDevicePixelRatio(true, true, false)).toBe(1.25)
    expect(getMaxDevicePixelRatio(true, false, false)).toBe(1.5)
    expect(getMaxDevicePixelRatio(false, false, false)).toBe(2)
  })

  it('detects Intel D3D11 and EXT_clip_control reversed depth capability from bootWebGL', () => {
    const intelBoot = {
      canvas: document.createElement('canvas'),
      context: {
        getExtension: vi.fn((name: string) =>
          name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : {},
        ),
        getParameter: vi.fn(
          () => 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
        ),
      },
    } as unknown as BootWebGLContext

    const intelProfile = detectDeviceRenderProfile(intelBoot)
    expect(intelProfile.isIntelD3D11).toBe(true)
    expect(intelProfile.supportsReversedDepth).toBe(false)

    const nvidiaBoot = {
      canvas: document.createElement('canvas'),
      context: {
        getExtension: vi.fn((name: string) => {
          if (name === 'WEBGL_debug_renderer_info') {
            return { UNMASKED_RENDERER_WEBGL: 0x9246 }
          }
          if (name === 'EXT_clip_control') {
            return {}
          }
          return null
        }),
        getParameter: vi.fn(() => 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)'),
      },
    } as unknown as BootWebGLContext

    const nvidiaProfile = detectDeviceRenderProfile(nvidiaBoot)
    expect(nvidiaProfile.isIntelD3D11).toBe(false)
    expect(nvidiaProfile.supportsReversedDepth).toBe(true)
  })

  it('syncs line batcher with camera and guards null inputs', () => {
    const lineBatcher = { sync: vi.fn() } as unknown as LineBatcher
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(0, 0, 100)
    const controls = { target: new THREE.Vector3(0, 0, 0) } as unknown as OrbitControls

    syncLineBatcherWithCamera(null, camera, controls)
    syncLineBatcherWithCamera(lineBatcher, undefined, controls)
    expect(lineBatcher.sync).not.toHaveBeenCalled()

    syncLineBatcherWithCamera(lineBatcher, camera, controls)
    expect(lineBatcher.sync).toHaveBeenCalledWith(camera.position, 25)
  })

  it('creates camera, renderer, and caps mobile anisotropy', () => {
    const container = document.createElement('div')
    const anisoSpy = vi.spyOn(TextureGenerator, 'setMaxAnisotropy')
    const profile: DeviceRenderProfile = {
      isMobile: true,
      isLowPowerMobile: false,
      isDataSaver: false,
      dpr: 1.5,
      isIntelD3D11: false,
      supportsReversedDepth: true,
    }

    const { camera, renderer } = createCameraAndRenderer(container, null, profile)
    expect(camera.fov).toBe(60)
    expect(container.contains(renderer.domElement)).toBe(true)
    expect(renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping)
    expect(anisoSpy).toHaveBeenCalledWith(4)
  })

  it('creates solar lights with profile-appropriate shadow sizes and realistic/schematic intensities', () => {
    const baseProfile: DeviceRenderProfile = {
      isMobile: false,
      isLowPowerMobile: false,
      isDataSaver: false,
      dpr: 2,
      isIntelD3D11: false,
      supportsReversedDepth: false,
    }
    const renderer = {
      shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false },
    } as unknown as THREE.WebGLRenderer

    const desktop = createSolarLights(new THREE.Scene(), renderer, true, baseProfile)
    expect(desktop.ambientLight.intensity).toBe(SOLAR_LIGHT_INTENSITY.ambientRealistic)
    expect(desktop.pointLight.intensity).toBe(SOLAR_LIGHT_INTENSITY.pointRealistic)
    expect(desktop.pointLight.shadow.mapSize.width).toBe(2048)
    expect(renderer.shadowMap.autoUpdate).toBe(false)

    const intel = createSolarLights(new THREE.Scene(), renderer, false, {
      ...baseProfile,
      isIntelD3D11: true,
    })
    expect(intel.ambientLight.intensity).toBe(SOLAR_LIGHT_INTENSITY.ambientSchematic)
    expect(intel.pointLight.intensity).toBe(SOLAR_LIGHT_INTENSITY.pointSchematic)
    expect(intel.pointLight.shadow.mapSize.width).toBe(1024)

    const mobile = createSolarLights(new THREE.Scene(), renderer, false, {
      ...baseProfile,
      isMobile: true,
    })
    expect(mobile.pointLight.shadow.mapSize.width).toBe(512)
  })

  it('precompiles visible layer-0 shaders, restores traverse & renderTarget, and handles errors', async () => {
    const scene = new THREE.Scene()
    const visibleMesh = new THREE.Mesh()
    const hiddenMesh = new THREE.Mesh()
    hiddenMesh.visible = false
    const layer1Mesh = new THREE.Mesh()
    layer1Mesh.layers.set(1)
    scene.add(visibleMesh, hiddenMesh, layer1Mesh)

    const camera = new THREE.PerspectiveCamera()
    const visited: THREE.Object3D[] = []
    const prevTarget = { name: 'prev' } as unknown as THREE.WebGLRenderTarget
    const writeBuffer = { name: 'write' } as unknown as THREE.WebGLRenderTarget
    const renderer = {
      getRenderTarget: vi.fn(() => prevTarget),
      setRenderTarget: vi.fn(),
      compileAsync: vi.fn(async (s: THREE.Scene) => {
        s.traverse((obj) => visited.push(obj))
      }),
    } as unknown as THREE.WebGLRenderer
    const composer = { writeBuffer } as unknown as EffectComposer
    const controls = { target: new THREE.Vector3() } as unknown as OrbitControls
    const clock = { getDelta: vi.fn() } as unknown as THREE.Clock
    const lineBatcher = { sync: vi.fn() } as unknown as LineBatcher
    const planet = { updateLOD: vi.fn() } as unknown as CelestialBody
    const comet = { updateLOD: vi.fn() } as unknown as Comet
    const sc = { updateLOD: vi.fn() } as unknown as Spacecraft

    // Guard when compileAsync is absent
    await precompileSceneShaders({
      scene,
      camera,
      renderer: {} as THREE.WebGLRenderer,
      composer,
      controls,
      clock,
      lineBatcher,
      planets: [planet],
      comets: [comet],
      spacecrafts: [sc],
      showComets: true,
      showSpacecrafts: true,
    })
    expect(planet.updateLOD).not.toHaveBeenCalled()

    const origTraverse = scene.traverse
    await precompileSceneShaders({
      scene,
      camera,
      renderer,
      composer,
      controls,
      clock,
      lineBatcher,
      planets: [planet],
      comets: [comet],
      spacecrafts: [sc],
      showComets: true,
      showSpacecrafts: true,
    })

    expect(planet.updateLOD).toHaveBeenCalled()
    expect(comet.updateLOD).toHaveBeenCalled()
    expect(sc.updateLOD).toHaveBeenCalled()
    expect(visited).toContain(visibleMesh)
    expect(visited).not.toContain(hiddenMesh)
    expect(visited).not.toContain(layer1Mesh)
    expect(scene.traverse).toBe(origTraverse)
    expect(renderer.setRenderTarget).toHaveBeenNthCalledWith(1, writeBuffer)
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(prevTarget)
    expect(clock.getDelta).toHaveBeenCalled()

    // Swallows compileAsync errors cleanly
    renderer.compileAsync = vi.fn().mockRejectedValue(new Error('GPU busy'))
    await expect(
      precompileSceneShaders({
        scene,
        camera,
        renderer,
        composer,
        controls,
        clock,
        lineBatcher,
        planets: [],
        comets: [],
        spacecrafts: [],
        showComets: false,
        showSpacecrafts: false,
      }),
    ).resolves.toBeUndefined()
  })
})
