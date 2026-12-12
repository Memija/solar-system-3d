import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { applySpaceEnvironmentMap, createSpaceEnvironmentMap } from './environment-map-generator'

describe('environment-map-generator', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates an environment map via PMREMGenerator and disposes resources cleanly', () => {
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer
    const handle = createSpaceEnvironmentMap(fakeRenderer)
    expect(handle.texture).toBeInstanceOf(THREE.Texture)
    expect(() => handle.dispose()).not.toThrow()
  })

  it('falls back safely when PMREMGenerator returns null, throws, or is unavailable', () => {
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer
    const disposeGenSpy = vi.fn()

    // 1. fromEquirectangular returns null -> falls back to equirectangular DataTexture
    vi.spyOn(THREE, 'PMREMGenerator').mockImplementationOnce(
      class {
        fromEquirectangular = vi.fn(() => null as never)
        dispose = disposeGenSpy
      } as unknown as typeof THREE.PMREMGenerator,
    )
    const fallbackHandle = createSpaceEnvironmentMap(fakeRenderer)
    expect(fallbackHandle.texture).toBeInstanceOf(THREE.DataTexture)
    expect(disposeGenSpy).toHaveBeenCalledTimes(1)
    fallbackHandle.dispose()

    // 2. fromEquirectangular throws -> disposes generator in finally and returns safe handle
    vi.spyOn(THREE, 'PMREMGenerator').mockImplementationOnce(
      class {
        fromEquirectangular = vi.fn(() => {
          throw new Error('context lost')
        })
        dispose = disposeGenSpy
      } as unknown as typeof THREE.PMREMGenerator,
    )
    const errHandle = createSpaceEnvironmentMap(fakeRenderer)
    expect(errHandle.texture).toBeNull()
    expect(disposeGenSpy).toHaveBeenCalledTimes(2)
    expect(() => errHandle.dispose()).not.toThrow()
  })

  it('applies environment map to a scene and only clears scene.environment if still owned on dispose', () => {
    const scene = new THREE.Scene()
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer
    const handle = applySpaceEnvironmentMap(scene, fakeRenderer)
    expect(scene.environment).toBe(handle.texture)

    handle.dispose()
    expect(scene.environment).toBeNull()

    // Does not clobber a newer environment map set on the scene
    const handle2 = applySpaceEnvironmentMap(scene, fakeRenderer)
    const otherEnv = new THREE.Texture()
    scene.environment = otherEnv
    handle2.dispose()
    expect(scene.environment).toBe(otherEnv)
    otherEnv.dispose()
  })
})
