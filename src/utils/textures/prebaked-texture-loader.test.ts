import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  loadPrebakedBumpAsync,
  loadPrebakedTextureAsync,
  loadStaticImageTexture,
  preloadStaticImageBitmap,
} from './prebaked-texture-loader'
import { disposeTextureCache, textureCache } from './texture-cache'

function mockImageResponse(ok = true, contentType = 'image/webp') {
  return {
    ok,
    status: ok ? 200 : 404,
    headers: { get: () => contentType },
    blob: () => Promise.resolve(new Blob(['webp'], { type: 'image/webp' })),
  }
}

describe('prebaked-texture-loader', () => {
  const originalFetch = globalThis.fetch
  const originalCreateImageBitmap = globalThis.createImageBitmap

  beforeEach(() => {
    disposeTextureCache()
  })

  afterEach(() => {
    disposeTextureCache()
    vi.restoreAllMocks()
    globalThis.fetch = originalFetch
    globalThis.createImageBitmap = originalCreateImageBitmap
  })

  it('deduplicates preloadStaticImageBitmap and returns null when APIs are unavailable', async () => {
    ;(globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap = undefined
    expect(preloadStaticImageBitmap('/textures/a.webp')).toBeNull()

    const fakeBitmap = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    const fetchMock = vi.fn().mockResolvedValue(mockImageResponse(true))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const p1 = preloadStaticImageBitmap('/textures/a.webp')
    const p2 = preloadStaticImageBitmap('/textures/a.webp')
    expect(p1).toBe(p2)
    expect(await p1).toBe(fakeBitmap)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back to ImageLoader when bitmap fetch fails in loadStaticImageTexture', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(mockImageResponse(false, 'text/html')) as unknown as typeof fetch
    globalThis.createImageBitmap = vi.fn()

    const fakeImg = document.createElement('img')
    const imgLoadSpy = vi
      .spyOn(THREE.ImageLoader.prototype, 'load')
      .mockImplementation((_url, onLoad) => {
        onLoad?.(fakeImg)
        return fakeImg
      })

    const onImageReady = vi.fn()
    const tex = loadStaticImageTexture('/textures/broken.webp', { onImageReady })

    await vi.waitFor(() => {
      expect(onImageReady).toHaveBeenCalledWith(fakeImg, false)
    })
    expect(tex.image).toBe(fakeImg)
    expect(tex.flipY).toBe(true)
    imgLoadSpy.mockRestore()
  })

  it('loads, caches, filters content-type, and handles mid-decode disposal in loadPrebakedBumpAsync', async () => {
    expect(await loadPrebakedBumpAsync('Jupiter')).toBeNull()

    const bitmap1 = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap
    const bitmap2 = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(mockImageResponse(true, 'text/html'))
      .mockResolvedValueOnce(mockImageResponse(true, 'image/webp'))
      .mockResolvedValueOnce(mockImageResponse(true, 'image/webp')) as unknown as typeof fetch

    let resolveLate!: (b: ImageBitmap) => void
    const latePromise = new Promise<ImageBitmap>((resolve) => {
      resolveLate = resolve
    })
    globalThis.createImageBitmap = vi
      .fn()
      .mockResolvedValueOnce(bitmap1)
      .mockReturnValueOnce(latePromise)

    // Rejects HTML fallback responses cleanly
    expect(await loadPrebakedBumpAsync('Mars')).toBeNull()

    // Succeeds and caches bump texture
    const bump = await loadPrebakedBumpAsync('Mars')
    expect(bump).toBeInstanceOf(THREE.CanvasTexture)
    expect(await loadPrebakedBumpAsync('Mars')).toBe(bump)

    // Mid-decode disposal closes bitmap and avoids caching
    const lateTask = loadPrebakedBumpAsync('Mercury')
    await Promise.resolve()
    await Promise.resolve()
    disposeTextureCache()
    resolveLate(bitmap2)
    expect(await lateTask).toBeNull()
    expect(bitmap2.close).toHaveBeenCalledTimes(1)
    expect(textureCache.has('Mercury_Bump')).toBe(false)
  })

  it('decodes prebaked surface maps via bitmap or 2D canvas for bump/mobile downscale and aborts on dispose', async () => {
    const plutoBitmap = { width: 128, height: 64, close: vi.fn() } as unknown as ImageBitmap
    const cloudsBitmap = { width: 2048, height: 1024, close: vi.fn() } as unknown as ImageBitmap
    const lateBitmap = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap

    let resolveLate!: (b: ImageBitmap) => void
    const latePromise = new Promise<ImageBitmap>((resolve) => {
      resolveLate = resolve
    })

    globalThis.fetch = vi.fn((url: string | URL | Request) => {
      const s = String(url)
      if (s.includes('EarthClouds_mobile')) {
        return Promise.resolve(mockImageResponse(false, 'text/html'))
      }
      return Promise.resolve(mockImageResponse(true, 'image/webp'))
    }) as unknown as typeof fetch

    globalThis.createImageBitmap = vi
      .fn()
      .mockResolvedValueOnce(plutoBitmap)
      .mockResolvedValueOnce(cloudsBitmap)
      .mockReturnValueOnce(latePromise)

    // Non-prebaked bump world (Pluto) decodes onto a 2D canvas and closes intermediate bitmap
    const plutoTex = await loadPrebakedTextureAsync('Pluto', false)
    expect(plutoTex).toBeInstanceOf(THREE.CanvasTexture)
    expect(plutoBitmap.close).toHaveBeenCalledTimes(1)

    // Mobile EarthClouds falls back to desktop WebP and downscales onto 1024x512 canvas
    const cloudsTex = await loadPrebakedTextureAsync('EarthClouds', true)
    expect(cloudsTex).toBeInstanceOf(THREE.CanvasTexture)
    expect((cloudsTex?.image as HTMLCanvasElement).width).toBe(1024)
    expect((cloudsTex?.image as HTMLCanvasElement).height).toBe(512)
    expect(cloudsBitmap.close).toHaveBeenCalledTimes(1)

    // Dispose mid-decode closes decoded bitmap and returns null
    const lateTask = loadPrebakedTextureAsync('Venus', false)
    await Promise.resolve()
    await Promise.resolve()
    disposeTextureCache()
    resolveLate(lateBitmap)
    expect(await lateTask).toBeNull()
    expect(lateBitmap.close).toHaveBeenCalledTimes(1)
    expect(textureCache.has('Venus')).toBe(false)
  })
})
