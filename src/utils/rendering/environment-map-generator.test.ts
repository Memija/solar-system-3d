import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { applySpaceEnvironmentMap, createSpaceEnvironmentMap } from './environment-map-generator'

describe('environment-map-generator', () => {
  it('handles PMREM failures gracefully and returns a safe disposable handle', () => {
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer
    const handle = createSpaceEnvironmentMap(fakeRenderer)
    expect(() => handle.dispose()).not.toThrow()
  })

  it('applies environment map to a scene and clears it on dispose', () => {
    const scene = new THREE.Scene()
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer
    const handle = applySpaceEnvironmentMap(scene, fakeRenderer)
    handle.dispose()
    expect(scene.environment).toBeNull()
  })
})
