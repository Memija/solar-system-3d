import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  configurePlanetCanvasTexture,
  disposeTextureCache,
  getCacheGeneration,
  getMaxAnisotropy,
  getSharedPlaceholderBump,
  getSharedPlaceholderMap,
  getSharedTransparentPlaceholderMap,
  setDeferredQueue,
  setMaxAnisotropy,
  staticBitmapPromises,
  textureCache,
} from './texture-cache'

describe('texture-cache', () => {
  beforeEach(() => {
    disposeTextureCache()
    setMaxAnisotropy(16)
  })

  afterEach(() => {
    disposeTextureCache()
    vi.restoreAllMocks()
  })

  it('clamps anisotropy, configures textures, and recycles shared placeholders cleanly on dispose', () => {
    setMaxAnisotropy(0)
    expect(getMaxAnisotropy()).toBe(1)
    setMaxAnisotropy(8)
    expect(getMaxAnisotropy()).toBe(8)

    const canvas = document.createElement('canvas')
    const tex = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas), {
      srgb: true,
      flipY: false,
    })
    expect(tex.colorSpace).toBe(THREE.SRGBColorSpace)
    expect(tex.flipY).toBe(false)
    expect(tex.anisotropy).toBe(8)
    expect(tex.wrapS).toBe(THREE.RepeatWrapping)
    expect(tex.wrapT).toBe(THREE.ClampToEdgeWrapping)

    const map1 = getSharedPlaceholderMap()
    const trans1 = getSharedTransparentPlaceholderMap()
    const bump1 = getSharedPlaceholderBump()
    expect(map1).toBe(getSharedPlaceholderMap())
    expect(trans1).toBe(getSharedTransparentPlaceholderMap())
    expect(bump1).toBe(getSharedPlaceholderBump())
    expect(map1.userData.shared).toBe(true)

    const genBefore = getCacheGeneration()
    disposeTextureCache()
    expect(getCacheGeneration()).toBe(genBefore + 1)
    expect(getSharedPlaceholderMap()).not.toBe(map1)
  })

  it('closes ImageBitmaps, disposes unshared deferred placeholders, and clears pending bitmaps on dispose', async () => {
    const cachedBitmapClose = vi.fn()
    const pendingBitmapClose = vi.fn()
    const cachedTex = new THREE.CanvasTexture({
      close: cachedBitmapClose,
    } as unknown as HTMLCanvasElement)
    textureCache.set('Mars', cachedTex)

    staticBitmapPromises.set(
      '/textures/earth.webp',
      Promise.resolve({ close: pendingBitmapClose } as unknown as ImageBitmap),
    )

    const customMap = new THREE.CanvasTexture(document.createElement('canvas'))
    const customBump = new THREE.CanvasTexture(document.createElement('canvas'))
    const mapDispose = vi.spyOn(customMap, 'dispose')
    const bumpDispose = vi.spyOn(customBump, 'dispose')
    setDeferredQueue([
      {
        name: 'UnloadedWorld',
        material: new THREE.MeshStandardMaterial(),
        placeholderMap: customMap,
        placeholderBump: customBump,
      },
    ])

    disposeTextureCache()
    await Promise.resolve()

    expect(cachedBitmapClose).toHaveBeenCalledTimes(1)
    expect(pendingBitmapClose).toHaveBeenCalledTimes(1)
    expect(mapDispose).toHaveBeenCalledTimes(1)
    expect(bumpDispose).toHaveBeenCalledTimes(1)
    expect(textureCache.size).toBe(0)
  })
})
