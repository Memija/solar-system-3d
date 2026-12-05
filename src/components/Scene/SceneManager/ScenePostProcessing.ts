import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

interface BloomPassInternals {
  enabled: boolean
  strength: number
  radius: number
  threshold: number
  nMips: number
  resolution?: THREE.Vector2
  renderTargetBright?: THREE.WebGLRenderTarget
  renderTargetsHorizontal?: THREE.WebGLRenderTarget[]
  renderTargetsVertical?: THREE.WebGLRenderTarget[]
  materialHighPassFilter?: THREE.ShaderMaterial
  separableBlurMaterials?: THREE.ShaderMaterial[]
  compositeMaterial?: THREE.ShaderMaterial
  bloomTintColors?: THREE.Vector3[]
  blendMaterial?: THREE.ShaderMaterial
  highPassUniforms?: {
    tDiffuse: THREE.IUniform<THREE.Texture | null>
    luminosityThreshold: THREE.IUniform<number>
  }
  _fsQuad?: FullScreenQuad
  render: (
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ) => void
}

interface BloomPassConstructorStatics {
  BlurDirectionX?: THREE.Vector2
  BlurDirectionY?: THREE.Vector2
}

interface OutputPassInternals {
  material?: THREE.ShaderMaterial
  uniforms?: Record<string, THREE.IUniform<unknown>>
  _outputColorSpace?: string
  _toneMapping?: THREE.ToneMapping
  render?: (
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ) => void
}

interface ComposerInternals {
  renderTarget1?: THREE.WebGLRenderTarget
  renderTarget2?: THREE.WebGLRenderTarget
  readBuffer: THREE.WebGLRenderTarget
  passes?: Pass[]
  copyPass?: { dispose?: () => void }
  _width: number
  _height: number
  _pixelRatio: number
  swapBuffers: () => void
  setSize: (width: number, height: number) => void
}

export interface PostProcessingSetupParams {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  dpr: number
  isMobile: boolean
  isIntelD3D11: boolean
  enableBloom: boolean
}

export interface PostProcessingPipeline {
  composer: EffectComposer
  bloomPass: UnrealBloomPass
  outputPass: OutputPass
}

const THREE_MIP_BLOOM_COMPOSITE_FRAG = `varying vec2 vUv;
  uniform sampler2D blurTexture1;
  uniform sampler2D blurTexture2;
  uniform sampler2D blurTexture3;
  uniform float bloomStrength;
  uniform float bloomRadius;
  uniform float bloomFactors[NUM_MIPS];
  uniform vec3 bloomTintColors[NUM_MIPS];
  float lerpBloomFactor(const in float factor) {
    float mirrorFactor = 1.2 - factor;
    return mix(factor, mirrorFactor, bloomRadius);
  }
  void main() {
    gl_FragColor = (bloomStrength * 1.6667) * (
      lerpBloomFactor(bloomFactors[0]) * vec4(bloomTintColors[0], 1.0) * texture2D(blurTexture1, vUv) +
      lerpBloomFactor(bloomFactors[1]) * vec4(bloomTintColors[1], 1.0) * texture2D(blurTexture2, vUv) +
      lerpBloomFactor(bloomFactors[2]) * vec4(bloomTintColors[2], 1.0) * texture2D(blurTexture3, vUv)
    );
  }`

const FUSED_OUTPUT_PASS_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform float bloomMix;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D( tDiffuse, vUv );
    if ( bloomMix > 0.0 ) {
      vec4 bloomSample = texture2D( tBloom, vUv );
      gl_FragColor.rgb += bloomSample.rgb * bloomSample.a * bloomMix;
    }
    #ifdef LINEAR_TONE_MAPPING
      gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
    #elif defined( REINHARD_TONE_MAPPING )
      gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
    #elif defined( CINEON_TONE_MAPPING )
      gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
    #elif defined( ACES_FILMIC_TONE_MAPPING )
      gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
    #elif defined( AGX_TONE_MAPPING )
      gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
    #elif defined( NEUTRAL_TONE_MAPPING )
      gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
    #elif defined( CUSTOM_TONE_MAPPING )
      gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
    #endif
    #ifdef SRGB_TRANSFER
      gl_FragColor = sRGBTransferOETF( gl_FragColor );
    #endif
  }`

let pointLightReversedDepthPatched = false

/**
 * Three.js r181 flips `texture2DCompare` and clears shadow maps to 0 when `reversedDepthBuffer`
 * is active, but `MeshDistanceMaterial` (`distanceRGBA_frag`) and `getPointShadow` still encode
 * linear distance as `0 = near, 1 = far`. Inverting `dist` and `dp` under `#ifdef USE_REVERSED_DEPTH_BUFFER`
 * keeps `PointLightShadow` working identically under both reversed-Z and standard/logarithmic depth.
 */
export function patchPointLightReversedDepthShader(): void {
  if (pointLightReversedDepthPatched) {
    return
  }
  pointLightReversedDepthPatched = true

  const chunk = THREE.ShaderChunk
  const lib = THREE.ShaderLib

  if (
    chunk &&
    typeof chunk.distanceRGBA_frag === 'string' &&
    !chunk.distanceRGBA_frag.includes('USE_REVERSED_DEPTH_BUFFER')
  ) {
    const patched = chunk.distanceRGBA_frag.replace(
      'dist = saturate( dist );',
      'dist = saturate( dist );\n\t#ifdef USE_REVERSED_DEPTH_BUFFER\n\tdist = 1.0 - dist;\n\t#endif',
    )
    chunk.distanceRGBA_frag = patched
    if (lib?.distanceRGBA) {
      lib.distanceRGBA.fragmentShader = patched
    }
  }

  if (
    chunk &&
    typeof chunk.shadowmap_pars_fragment === 'string' &&
    !chunk.shadowmap_pars_fragment.includes('dp = 1.0 - dp;')
  ) {
    chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(
      'dp += shadowBias;',
      'dp += shadowBias;\n\t\t\t#ifdef USE_REVERSED_DEPTH_BUFFER\n\t\t\tdp = 1.0 - dp;\n\t\t\t#endif',
    )
  }
}

function disableBloomDepthBuffers(bloom: BloomPassInternals): void {
  if (bloom.renderTargetBright) {
    bloom.renderTargetBright.depthBuffer = false
  }
  bloom.renderTargetsHorizontal?.forEach((rt) => {
    rt.depthBuffer = false
  })
  bloom.renderTargetsVertical?.forEach((rt) => {
    rt.depthBuffer = false
  })
  if (bloom.materialHighPassFilter) {
    bloom.materialHighPassFilter.depthTest = false
    bloom.materialHighPassFilter.depthWrite = false
  }
  bloom.separableBlurMaterials?.forEach((mat) => {
    mat.depthTest = false
    mat.depthWrite = false
  })
  if (bloom.compositeMaterial) {
    bloom.compositeMaterial.depthTest = false
    bloom.compositeMaterial.depthWrite = false
  }
}

function trimBloomMipChain(bloom: BloomPassInternals): void {
  if (!Array.isArray(bloom.renderTargetsHorizontal) || bloom.renderTargetsHorizontal.length <= 3) {
    return
  }
  for (let i = 3; i < bloom.renderTargetsHorizontal.length; i++) {
    bloom.renderTargetsHorizontal[i]?.dispose?.()
    bloom.renderTargetsVertical?.[i]?.dispose?.()
    bloom.separableBlurMaterials?.[i]?.dispose?.()
  }
  bloom.renderTargetsHorizontal.length = 3
  if (Array.isArray(bloom.renderTargetsVertical)) {
    bloom.renderTargetsVertical.length = 3
  }
  if (Array.isArray(bloom.separableBlurMaterials)) {
    bloom.separableBlurMaterials.length = 3
  }
  bloom.nMips = 3
  if (Array.isArray(bloom.bloomTintColors)) {
    bloom.bloomTintColors.length = 3
  }
  if (bloom.compositeMaterial?.uniforms) {
    bloom.compositeMaterial.defines = { NUM_MIPS: 3 }
    bloom.compositeMaterial.uniforms.bloomFactors.value = [1.0, 0.6, 0.2]
    bloom.compositeMaterial.uniforms.bloomTintColors.value = bloom.bloomTintColors
    delete bloom.compositeMaterial.uniforms.blurTexture4
    delete bloom.compositeMaterial.uniforms.blurTexture5
    bloom.compositeMaterial.fragmentShader = THREE_MIP_BLOOM_COMPOSITE_FRAG
    bloom.compositeMaterial.needsUpdate = true
  }
}

function installFusedBloomRender(bloomPass: UnrealBloomPass, bloom: BloomPassInternals): void {
  const fsQuad = bloom._fsQuad
  const horiz = bloom.renderTargetsHorizontal
  const vert = bloom.renderTargetsVertical
  const blurMats = bloom.separableBlurMaterials
  const highPassMat = bloom.materialHighPassFilter
  const highPassUniforms = bloom.highPassUniforms
  const brightTarget = bloom.renderTargetBright
  const compositeMat = bloom.compositeMaterial

  if (
    !fsQuad ||
    !Array.isArray(horiz) ||
    horiz.length === 0 ||
    !Array.isArray(vert) ||
    !Array.isArray(blurMats) ||
    !highPassMat ||
    !highPassUniforms ||
    !brightTarget ||
    !compositeMat
  ) {
    return
  }

  // Bloom composition is fused directly into OutputPass, eliminating UnrealBloomPass's final
  // CopyShader additive pass into the full-res MSAA readBuffer (and its 2nd full-screen MSAA
  // blitFramebuffer resolve) plus 8 redundant clears before opaque NoBlending fullscreen quads.
  bloom.blendMaterial?.dispose?.()
  const bloomStatics = UnrealBloomPass as unknown as BloomPassConstructorStatics

  bloom.render = (
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    _deltaTime: number,
    maskActive: boolean,
  ) => {
    const oldAutoClear = renderer.autoClear
    renderer.autoClear = false
    if (maskActive) {
      renderer.state.buffers.stencil.setTest(false)
    }

    highPassUniforms.tDiffuse.value = readBuffer.texture
    highPassUniforms.luminosityThreshold.value = bloomPass.threshold
    fsQuad.material = highPassMat
    renderer.setRenderTarget(brightTarget)
    fsQuad.render(renderer)

    let inputRT = brightTarget
    for (let i = 0; i < bloom.nMips; i++) {
      const blurMat = blurMats[i]
      fsQuad.material = blurMat

      blurMat.uniforms.colorTexture.value = inputRT.texture
      blurMat.uniforms.direction.value = bloomStatics.BlurDirectionX
      renderer.setRenderTarget(horiz[i])
      fsQuad.render(renderer)

      blurMat.uniforms.colorTexture.value = horiz[i].texture
      blurMat.uniforms.direction.value = bloomStatics.BlurDirectionY
      renderer.setRenderTarget(vert[i])
      fsQuad.render(renderer)

      inputRT = vert[i]
    }

    fsQuad.material = compositeMat
    compositeMat.uniforms.bloomStrength.value = bloomPass.strength
    compositeMat.uniforms.bloomRadius.value = bloomPass.radius
    compositeMat.uniforms.bloomTintColors.value = bloom.bloomTintColors
    renderer.setRenderTarget(horiz[0])
    fsQuad.render(renderer)

    if (maskActive) {
      renderer.state.buffers.stencil.setTest(true)
    }
    renderer.autoClear = oldAutoClear
  }
}

function configureFusedOutputPass(
  outputPass: OutputPass,
  bloomPass: UnrealBloomPass,
  bloom: BloomPassInternals,
  renderer: THREE.WebGLRenderer,
): void {
  outputPass.needsSwap = false
  const output = outputPass as unknown as OutputPassInternals
  if (!output.material) {
    return
  }

  output.material.depthTest = false
  output.material.depthWrite = false

  const horiz = bloom.renderTargetsHorizontal
  if (!output.uniforms || !horiz?.[0]?.texture) {
    return
  }

  output.uniforms.tBloom = { value: horiz[0].texture }
  output.uniforms.bloomMix = { value: 1.0 }
  output._outputColorSpace = renderer.outputColorSpace
  output._toneMapping = renderer.toneMapping
  output.material.defines = {
    SRGB_TRANSFER: '',
    ACES_FILMIC_TONE_MAPPING: '',
  }
  output.material.fragmentShader = FUSED_OUTPUT_PASS_FRAG
  output.material.needsUpdate = true

  if (typeof output.render === 'function') {
    const origOutputRender = output.render.bind(outputPass)
    output.render = (
      activeRenderer: THREE.WebGLRenderer,
      writeBuffer: THREE.WebGLRenderTarget,
      readBuffer: THREE.WebGLRenderTarget,
      deltaTime: number,
      maskActive: boolean,
    ) => {
      if (output.uniforms && horiz[0]) {
        output.uniforms.tBloom.value = horiz[0].texture
        output.uniforms.bloomMix.value = bloomPass.enabled ? 1.0 : 0.0
      }
      origOutputRender(activeRenderer, writeBuffer, readBuffer, deltaTime, maskActive)
    }
  }
}

function configureComposerTargets(
  composer: EffectComposer,
  rtWidth: number,
  rtHeight: number,
  isMobile: boolean,
  isIntelD3D11: boolean,
): void {
  const internal = composer as unknown as ComposerInternals
  if (!internal.renderTarget1 || !internal.renderTarget2) {
    return
  }

  internal.renderTarget2.dispose?.()
  const sceneRenderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
    samples: isMobile || isIntelD3D11 ? 2 : 4,
    type: THREE.HalfFloatType,
  })
  sceneRenderTarget.texture.name = 'EffectComposer.rt2'
  internal.renderTarget2 = sceneRenderTarget
  internal.readBuffer = sceneRenderTarget
  internal.swapBuffers = () => {}
  internal._width = window.innerWidth
  internal._height = window.innerHeight
  internal.copyPass?.dispose?.()
  internal.setSize = (width: number, height: number) => {
    internal._width = width
    internal._height = height
    const effW = Math.max(1, Math.floor(width * internal._pixelRatio))
    const effH = Math.max(1, Math.floor(height * internal._pixelRatio))
    internal.renderTarget2?.setSize(effW, effH)
    if (Array.isArray(internal.passes)) {
      for (let i = 0; i < internal.passes.length; i++) {
        internal.passes[i].setSize(effW, effH)
      }
    }
  }
}

/**
 * Size the UnrealBloomPass mip chain to half CSS resolution across all display pixel ratios
 * (`EffectComposer.addPass` and `setSize` otherwise scale every pass to `width * dpr`),
 * cutting bright-pass extraction and Mip-0 Gaussian blur fill-rate by 4x on 1x displays
 * and up to 16x on 2x Retina/4K displays while keeping smooth wide-radius solar bloom.
 */
export function syncBloomResolution(
  bloomPass: UnrealBloomPass | null | undefined,
  isMobile: boolean = false,
): void {
  if (!bloomPass) {
    return
  }
  const divisor = isMobile ? 4 : 2
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  const bloomW = Math.max(1, Math.floor(w / divisor))
  const bloomH = Math.max(1, Math.floor(h / divisor))
  bloomPass.setSize?.(bloomW, bloomH)
  if (bloomPass.resolution) {
    bloomPass.resolution.set(bloomW, bloomH)
  }
}

export function createPostProcessingPipeline(
  params: PostProcessingSetupParams,
): PostProcessingPipeline {
  const { scene, camera, renderer, dpr, isMobile, isIntelD3D11, enableBloom } = params

  // Post-processing pipeline: RenderPass -> UnrealBloomPass -> OutputPass (ACES tone mapping + sRGB)
  const renderScene = new RenderPass(scene, camera)
  const bloomDivisor = isMobile ? 4 : 2
  const bloomWidth = Math.max(1, Math.floor(window.innerWidth / bloomDivisor))
  const bloomHeight = Math.max(1, Math.floor(window.innerHeight / bloomDivisor))
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(bloomWidth, bloomHeight),
    0.78, // balanced cinematic HDR bloom strength
    0.52, // soft organic radius
    0.85, // HDR threshold
  )

  const bloomInternals = bloomPass as unknown as BloomPassInternals
  disableBloomDepthBuffers(bloomInternals)
  trimBloomMipChain(bloomInternals)
  installFusedBloomRender(bloomPass, bloomInternals)

  const outputPass = new OutputPass()
  configureFusedOutputPass(outputPass, bloomPass, bloomInternals, renderer)

  const rtWidth = Math.max(1, Math.floor(window.innerWidth * dpr))
  const rtHeight = Math.max(1, Math.floor(window.innerHeight * dpr))
  // RenderPass, UnrealBloomPass, and OutputPass (renderToScreen=true) all have needsSwap=false and
  // only ever touch readBuffer (renderTarget2). Keep writeBuffer (renderTarget1) as a 1x1 stub to
  // halve full-screen MSAA RGBA16F + Depth24 VRAM and avoid resizing an unused MSAA target.
  const stubWriteTarget = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: THREE.HalfFloatType,
  })
  const composer = new EffectComposer(renderer, stubWriteTarget)
  configureComposerTargets(composer, rtWidth, rtHeight, isMobile, isIntelD3D11)

  composer.addPass(renderScene)
  composer.addPass(bloomPass)
  composer.addPass(outputPass)
  bloomPass.enabled = enableBloom
  syncBloomResolution(bloomPass, isMobile)

  return { composer, bloomPass, outputPass }
}
