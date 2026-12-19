import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  FUSED_OUTPUT_PASS_FRAG,
  patchPointLightReversedDepthShader,
  resetReversedDepthPatchStateForTest,
  THREE_MIP_BLOOM_COMPOSITE_FRAG,
} from './ScenePostProcessingShaders'

describe('ScenePostProcessingShaders', () => {
  beforeEach(() => {
    resetReversedDepthPatchStateForTest()
  })

  it('defines a 3-mip bloom composite fragment shader with required uniforms', () => {
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('uniform sampler2D blurTexture1;')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('uniform sampler2D blurTexture2;')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('uniform sampler2D blurTexture3;')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).not.toContain('blurTexture4')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).not.toContain('blurTexture5')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('bloomFactors[NUM_MIPS]')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('bloomTintColors[NUM_MIPS]')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('bloomStrength')
    expect(THREE_MIP_BLOOM_COMPOSITE_FRAG).toContain('bloomRadius')
  })

  it('defines a fused output fragment shader with bloom mixing, tone mapping, and sRGB transfer', () => {
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('uniform sampler2D tDiffuse;')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('uniform sampler2D tBloom;')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('uniform float bloomMix;')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('#include <tonemapping_pars_fragment>')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('#include <colorspace_pars_fragment>')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('ACES_FILMIC_TONE_MAPPING')
    expect(FUSED_OUTPUT_PASS_FRAG).toContain('SRGB_TRANSFER')
  })

  it('patches live Three.js ShaderChunk anchors for reversed-depth point shadows idempotently', () => {
    const origDist = THREE.ShaderChunk.distanceRGBA_frag
    const origShadow = THREE.ShaderChunk.shadowmap_pars_fragment
    const origLibDist = THREE.ShaderLib.distanceRGBA?.fragmentShader

    try {
      // Guard against Three.js upgrades changing the anchor statements we patch
      expect(origDist).toContain('dist = saturate( dist );')
      expect(origShadow).toContain('dp += shadowBias;')

      patchPointLightReversedDepthShader()

      expect(THREE.ShaderChunk.distanceRGBA_frag).toContain('USE_REVERSED_DEPTH_BUFFER')
      expect(THREE.ShaderChunk.distanceRGBA_frag).toContain('dist = 1.0 - dist;')
      expect(THREE.ShaderLib.distanceRGBA.fragmentShader).toBe(THREE.ShaderChunk.distanceRGBA_frag)
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('dp = 1.0 - dp;')

      // Second invocation is a strict no-op while patched flag is set
      const patchedDist = THREE.ShaderChunk.distanceRGBA_frag
      const patchedShadow = THREE.ShaderChunk.shadowmap_pars_fragment
      patchPointLightReversedDepthShader()
      expect(THREE.ShaderChunk.distanceRGBA_frag).toBe(patchedDist)
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(patchedShadow)

      // Even after resetting the module guard, already-patched chunks are not double-patched
      resetReversedDepthPatchStateForTest()
      patchPointLightReversedDepthShader()
      expect(THREE.ShaderChunk.distanceRGBA_frag).toBe(patchedDist)
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(patchedShadow)
    } finally {
      THREE.ShaderChunk.distanceRGBA_frag = origDist
      THREE.ShaderChunk.shadowmap_pars_fragment = origShadow
      if (THREE.ShaderLib.distanceRGBA && origLibDist !== undefined) {
        THREE.ShaderLib.distanceRGBA.fragmentShader = origLibDist
      }
      resetReversedDepthPatchStateForTest()
    }
  })

  it('handles missing ShaderLib.distanceRGBA and non-string shader chunks safely', () => {
    const origDist = THREE.ShaderChunk.distanceRGBA_frag
    const origShadow = THREE.ShaderChunk.shadowmap_pars_fragment
    const origLibEntry = THREE.ShaderLib.distanceRGBA

    try {
      // Missing ShaderLib.distanceRGBA entry still patches ShaderChunk without throwing
      THREE.ShaderChunk.distanceRGBA_frag = 'void main() { dist = saturate( dist ); }'
      THREE.ShaderChunk.shadowmap_pars_fragment = 'float f() { dp += shadowBias; }'
      ;(THREE.ShaderLib as unknown as { distanceRGBA?: unknown }).distanceRGBA = undefined

      patchPointLightReversedDepthShader()
      expect(THREE.ShaderChunk.distanceRGBA_frag).toContain('dist = 1.0 - dist;')
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('dp = 1.0 - dp;')

      // Non-string chunks are skipped without throwing
      resetReversedDepthPatchStateForTest()
      ;(THREE.ShaderChunk as unknown as { distanceRGBA_frag?: unknown }).distanceRGBA_frag = null
      ;(
        THREE.ShaderChunk as unknown as { shadowmap_pars_fragment?: unknown }
      ).shadowmap_pars_fragment = undefined
      expect(() => patchPointLightReversedDepthShader()).not.toThrow()
    } finally {
      THREE.ShaderChunk.distanceRGBA_frag = origDist
      THREE.ShaderChunk.shadowmap_pars_fragment = origShadow
      THREE.ShaderLib.distanceRGBA = origLibEntry
      resetReversedDepthPatchStateForTest()
    }
  })
})
