import * as THREE from 'three'

export const THREE_MIP_BLOOM_COMPOSITE_FRAG = `varying vec2 vUv;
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

export const FUSED_OUTPUT_PASS_FRAG = `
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

export function resetReversedDepthPatchStateForTest(): void {
  pointLightReversedDepthPatched = false
}
