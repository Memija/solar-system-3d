import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockBloomState = {
  lastInstance: null as Record<string, unknown> | null,
  lastOutputInstance: null as Record<string, unknown> | null,
  lastComposerInstance: null as Record<string, unknown> | null,
  origOutputRender: vi.fn(),
}

vi.mock('three/examples/jsm/postprocessing/UnrealBloomPass.js', () => {
  const createRT = () => ({
    depthBuffer: true,
    texture: { name: 'rt-tex' },
    dispose: vi.fn(),
    setSize: vi.fn(),
  })
  const createBlurMat = () => ({
    depthTest: true,
    depthWrite: true,
    uniforms: {
      colorTexture: { value: null },
      direction: { value: null },
    },
    dispose: vi.fn(),
  })

  class MockUnrealBloomPass {
    static BlurDirectionX = new THREE.Vector2(1, 0)
    static BlurDirectionY = new THREE.Vector2(0, 1)

    enabled = true
    needsSwap = false
    strength: number
    radius: number
    threshold: number
    nMips = 5
    resolution: THREE.Vector2
    renderTargetBright = createRT()
    renderTargetsHorizontal = Array.from({ length: 5 }, createRT)
    renderTargetsVertical = Array.from({ length: 5 }, createRT)
    materialHighPassFilter = { depthTest: true, depthWrite: true }
    separableBlurMaterials = Array.from({ length: 5 }, createBlurMat)
    compositeMaterial = {
      depthTest: true,
      depthWrite: true,
      defines: {},
      fragmentShader: '',
      needsUpdate: false,
      uniforms: {
        bloomFactors: { value: [1, 0.8, 0.6, 0.4, 0.2] },
        bloomTintColors: { value: [] as THREE.Vector3[] },
        bloomStrength: { value: 1 },
        bloomRadius: { value: 0 },
        blurTexture4: { value: null },
        blurTexture5: { value: null },
      },
    }
    bloomTintColors = Array.from({ length: 5 }, () => new THREE.Vector3(1, 1, 1))
    blendMaterial = { dispose: vi.fn() }
    highPassUniforms = {
      tDiffuse: { value: null },
      luminosityThreshold: { value: 0 },
    }
    _fsQuad = {
      material: null as unknown,
      render: vi.fn(),
    }
    setSize = vi.fn()
    dispose = vi.fn()
    render = vi.fn()

    constructor(resolution: THREE.Vector2, strength: number, radius: number, threshold: number) {
      this.resolution = resolution
      this.strength = strength
      this.radius = radius
      this.threshold = threshold
      mockBloomState.lastInstance = this as unknown as Record<string, unknown>
    }
  }

  return { UnrealBloomPass: MockUnrealBloomPass }
})

vi.mock('three/examples/jsm/postprocessing/OutputPass.js', () => {
  class MockOutputPass {
    enabled = true
    needsSwap = true
    material = {
      depthTest: true,
      depthWrite: true,
      defines: {},
      fragmentShader: '',
      needsUpdate: false,
    }
    uniforms: Record<string, { value: unknown }> = {}
    _outputColorSpace = ''
    _toneMapping = 0
    setSize = vi.fn()
    dispose = vi.fn()
    render = (...args: unknown[]) => mockBloomState.origOutputRender(...args)

    constructor() {
      mockBloomState.lastOutputInstance = this as unknown as Record<string, unknown>
    }
  }
  return { OutputPass: MockOutputPass }
})

vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => {
  const makeRT = () => ({
    texture: { name: '' },
    setSize: vi.fn(),
    dispose: vi.fn(),
  })
  class MockEffectComposer {
    renderTarget1 = makeRT()
    renderTarget2 = makeRT()
    writeBuffer = this.renderTarget1
    readBuffer = this.renderTarget2
    passes: { setSize: ReturnType<typeof vi.fn> }[] = []
    copyPass = { dispose: vi.fn() }
    _width = 800
    _height = 600
    _pixelRatio = 2
    swapBuffers = vi.fn()
    addPass = vi.fn((pass: { setSize: ReturnType<typeof vi.fn> }) => {
      this.passes.push(pass)
    })
    setSize = vi.fn()
    render = vi.fn()
    dispose = vi.fn()

    constructor() {
      mockBloomState.lastComposerInstance = this as unknown as Record<string, unknown>
    }
  }
  return { EffectComposer: MockEffectComposer }
})

import {
  createPostProcessingPipeline,
  patchPointLightReversedDepthShader,
  syncBloomResolution,
} from './ScenePostProcessing'
import {
  FUSED_OUTPUT_PASS_FRAG,
  resetReversedDepthPatchStateForTest,
  THREE_MIP_BLOOM_COMPOSITE_FRAG,
} from './ScenePostProcessingShaders'

describe('ScenePostProcessing & Shaders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetReversedDepthPatchStateForTest()
  })

  it('patches point light shaders for reversed depth idempotently', () => {
    const origDist = THREE.ShaderChunk.distanceRGBA_frag
    const origShadow = THREE.ShaderChunk.shadowmap_pars_fragment
    const origLibDist = THREE.ShaderLib.distanceRGBA?.fragmentShader

    try {
      THREE.ShaderChunk.distanceRGBA_frag = 'void main() { dist = saturate( dist ); }'
      THREE.ShaderChunk.shadowmap_pars_fragment = 'float f() { dp += shadowBias; }'

      patchPointLightReversedDepthShader()
      expect(THREE.ShaderChunk.distanceRGBA_frag).toContain('USE_REVERSED_DEPTH_BUFFER')
      expect(THREE.ShaderChunk.distanceRGBA_frag).toContain('dist = 1.0 - dist;')
      expect(THREE.ShaderLib.distanceRGBA.fragmentShader).toBe(THREE.ShaderChunk.distanceRGBA_frag)
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('dp = 1.0 - dp;')

      // Calling a second time is a no-op
      const patchedDist = THREE.ShaderChunk.distanceRGBA_frag
      patchPointLightReversedDepthShader()
      expect(THREE.ShaderChunk.distanceRGBA_frag).toBe(patchedDist)
    } finally {
      THREE.ShaderChunk.distanceRGBA_frag = origDist
      THREE.ShaderChunk.shadowmap_pars_fragment = origShadow
      if (THREE.ShaderLib.distanceRGBA && origLibDist !== undefined) {
        THREE.ShaderLib.distanceRGBA.fragmentShader = origLibDist
      }
    }
  })

  it('trims bloom mip chain to 3 mips, installs fused bloom/output renderers, and configures MSAA composer', () => {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.01, 10000)
    const renderer = {
      autoClear: true,
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.ACESFilmicToneMapping,
      setRenderTarget: vi.fn(),
      state: { buffers: { stencil: { setTest: vi.fn() } } },
    } as unknown as THREE.WebGLRenderer

    const { composer, bloomPass, outputPass } = createPostProcessingPipeline({
      scene,
      camera,
      renderer,
      dpr: 1.5,
      isMobile: false,
      isIntelD3D11: false,
      enableBloom: true,
    })

    const bloom = mockBloomState.lastInstance as Record<string, unknown>
    expect(bloom.nMips).toBe(3)
    expect((bloom.renderTargetsHorizontal as unknown[]).length).toBe(3)
    expect((bloom.renderTargetsVertical as unknown[]).length).toBe(3)
    expect((bloom.separableBlurMaterials as unknown[]).length).toBe(3)
    expect((bloom.bloomTintColors as unknown[]).length).toBe(3)
    expect((bloom.renderTargetBright as { depthBuffer: boolean }).depthBuffer).toBe(false)
    expect((bloom.compositeMaterial as { fragmentShader: string }).fragmentShader).toBe(
      THREE_MIP_BLOOM_COMPOSITE_FRAG,
    )
    expect(
      (bloom.blendMaterial as { dispose: ReturnType<typeof vi.fn> }).dispose,
    ).toHaveBeenCalled()

    // Execute fused bloom render with maskActive = true
    const readRT = { texture: { name: 'scene-tex' } } as unknown as THREE.WebGLRenderTarget
    const writeRT = {} as unknown as THREE.WebGLRenderTarget
    ;(
      bloom.render as (
        r: THREE.WebGLRenderer,
        w: THREE.WebGLRenderTarget,
        rd: THREE.WebGLRenderTarget,
        dt: number,
        mask: boolean,
      ) => void
    )(renderer, writeRT, readRT, 0.016, true)

    expect(renderer.state.buffers.stencil.setTest).toHaveBeenCalledWith(false)
    expect(renderer.state.buffers.stencil.setTest).toHaveBeenCalledWith(true)
    expect(renderer.autoClear).toBe(true)
    // 1 bright pass + 3 mips * 2 blurs + 1 composite = 8 fsQuad renders
    expect((bloom._fsQuad as { render: ReturnType<typeof vi.fn> }).render).toHaveBeenCalledTimes(8)

    // OutputPass uses fused shader and respects bloomPass.enabled toggle
    const output = mockBloomState.lastOutputInstance as Record<string, unknown>
    expect(outputPass.needsSwap).toBe(false)
    expect((output.material as { fragmentShader: string }).fragmentShader).toBe(
      FUSED_OUTPUT_PASS_FRAG,
    )
    ;(
      output.render as (
        r: THREE.WebGLRenderer,
        w: THREE.WebGLRenderTarget,
        rd: THREE.WebGLRenderTarget,
        dt: number,
        mask: boolean,
      ) => void
    )(renderer, writeRT, readRT, 0.016, false)
    expect((output.uniforms as Record<string, { value: unknown }>).bloomMix.value).toBe(1.0)

    bloomPass.enabled = false
    ;(
      output.render as (
        r: THREE.WebGLRenderer,
        w: THREE.WebGLRenderTarget,
        rd: THREE.WebGLRenderTarget,
        dt: number,
        mask: boolean,
      ) => void
    )(renderer, writeRT, readRT, 0.016, false)
    expect((output.uniforms as Record<string, { value: unknown }>).bloomMix.value).toBe(0.0)
    expect(mockBloomState.origOutputRender).toHaveBeenCalledTimes(2)

    // Composer uses 4x MSAA on desktop and resizes readBuffer + all passes via custom setSize
    const comp = mockBloomState.lastComposerInstance as Record<string, unknown>
    const rt2 = comp.renderTarget2 as THREE.WebGLRenderTarget
    expect(rt2.samples).toBe(4)
    const rt2SetSizeSpy = vi.spyOn(rt2, 'setSize')
    composer.setSize(1280, 720)
    expect(rt2SetSizeSpy).toHaveBeenCalledWith(2560, 1440)
    expect(bloomPass.setSize).toHaveBeenCalledWith(2560, 1440)
    expect(outputPass.setSize).toHaveBeenCalledWith(2560, 1440)
  })

  it('uses 2x MSAA on mobile/Intel D3D11 and handles null bloomPass in syncBloomResolution', () => {
    expect(() => syncBloomResolution(null, false)).not.toThrow()
    expect(() => syncBloomResolution(undefined, true)).not.toThrow()

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera()
    const renderer = {
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.ACESFilmicToneMapping,
    } as unknown as THREE.WebGLRenderer

    const { bloomPass } = createPostProcessingPipeline({
      scene,
      camera,
      renderer,
      dpr: 1,
      isMobile: true,
      isIntelD3D11: true,
      enableBloom: false,
    })

    const comp = mockBloomState.lastComposerInstance as Record<string, unknown>
    expect((comp.renderTarget2 as THREE.WebGLRenderTarget).samples).toBe(2)
    expect(bloomPass.enabled).toBe(false)

    syncBloomResolution(bloomPass, false)
    expect(bloomPass.resolution.x).toBe(Math.max(1, Math.floor(window.innerWidth / 2)))
  })
})
