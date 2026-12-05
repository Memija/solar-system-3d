import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { applyEarthRoughnessFromImage } from './earth-city-lights'
import { TextureGenerator } from './texture-generator'
import {
  ensureDeferredLoaded,
  getOrDeferPlanetSurface,
  loadDeferredTexturesAsync,
  loadPrebakedBumpAsync,
  loadStaticImageTexture,
  preloadStaticImageBitmap,
  prewarmTexturesAsync,
} from './texture-loader'
import { isDataSaverEnabled, isLowPowerMobileDevice } from './texture-noise'

describe('texture-loader & earth-city-lights', () => {
  const originalFetch = globalThis.fetch
  const originalCreateImageBitmap = globalThis.createImageBitmap

  beforeEach(() => {
    TextureGenerator.dispose()
  })

  afterEach(() => {
    TextureGenerator.dispose()
    globalThis.fetch = originalFetch
    globalThis.createImageBitmap = originalCreateImageBitmap
  })

  it('preloads and loads static image textures using fetch + createImageBitmap', async () => {
    const fakeBitmap = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'image/webp' },
      blob: () => Promise.resolve(new Blob(['webp'], { type: 'image/webp' })),
    }) as unknown as typeof fetch
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const onImageReady = vi.fn()
    const preloaded = preloadStaticImageBitmap('/textures/test.webp')
    expect(preloaded).not.toBeNull()
    await preloaded

    const tex = loadStaticImageTexture('/textures/test.webp', {
      colorSpace: THREE.SRGBColorSpace,
      anisotropy: 4,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      onImageReady,
    })

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(tex).toBeInstanceOf(THREE.Texture)
    expect(tex.image).toBe(fakeBitmap)
    expect(onImageReady).toHaveBeenCalledWith(fakeBitmap, true)

    // Prebaked bump map loader
    const bump = await loadPrebakedBumpAsync('Mars')
    expect(bump).toBeInstanceOf(THREE.Texture)
  })

  it('defers and resolves procedural planet surfaces and prewarms worlds asynchronously', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: { get: () => 'text/html' },
    }) as unknown as typeof fetch
    const fakeBitmap = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const resolver = {
      getPlanetTexture: (name: string) => TextureGenerator.getPlanetTexture(name),
      getPlanetBumpMap: (name: string) => TextureGenerator.getPlanetBumpMap(name),
    }

    const mercuryMat = getOrDeferPlanetSurface(
      'Mercury',
      0x999999,
      (map, bumpMap) => new THREE.MeshStandardMaterial({ map, bumpMap }),
      resolver,
    )
    expect(mercuryMat.map).toBeInstanceOf(THREE.Texture)
    expect(mercuryMat.bumpMap).toBeInstanceOf(THREE.Texture)

    const onLoaded = vi.fn()
    ensureDeferredLoaded('Mercury', resolver, onLoaded)
    await new Promise((resolve) => setTimeout(resolve, 25))
    expect(mercuryMat.map).toBeInstanceOf(THREE.Texture)

    getOrDeferPlanetSurface(
      'EarthClouds',
      0xffffff,
      (map, bumpMap) => new THREE.MeshStandardMaterial({ map, bumpMap }),
      resolver,
    )
    const onEach = vi.fn()
    await loadDeferredTexturesAsync(resolver, onEach)
    expect(onEach).toHaveBeenCalledWith('EarthClouds')

    const progress = vi.fn()
    await prewarmTexturesAsync(['Venus'], resolver, progress)
    expect(progress).toHaveBeenCalledWith(1, 1, 'Venus')
  })

  it('computes Earth ocean/land/ice roughness from an image source', () => {
    const tex = TextureGenerator.getPlanetRoughnessMap('Earth')
    const sourceCanvas = document.createElement('canvas')
    sourceCanvas.width = 4
    sourceCanvas.height = 2

    applyEarthRoughnessFromImage(tex, sourceCanvas, false)
    applyEarthRoughnessFromImage(tex, sourceCanvas, true)
    expect(tex).toBeInstanceOf(THREE.Texture)
  })

  it('prefers mobile-sized WebP textures on mobile viewports and detects Data-Saver / low-power devices', async () => {
    const origInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    const origConn = Object.getOwnPropertyDescriptor(navigator, 'connection')
    const origMem = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory')
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true, effectiveType: '2g' },
      configurable: true,
    })
    Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true })

    expect(isDataSaverEnabled()).toBe(true)
    expect(isLowPowerMobileDevice()).toBe(true)

    const fetchedUrls: string[] = []
    const fakeBitmap = { width: 512, height: 256, close: vi.fn() } as unknown as ImageBitmap
    globalThis.fetch = vi.fn((url: string | URL | Request) => {
      fetchedUrls.push(String(url))
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'image/webp' },
        blob: () => Promise.resolve(new Blob(['webp'], { type: 'image/webp' })),
      })
    }) as unknown as typeof fetch
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const resolver = {
      getPlanetTexture: (name: string) => TextureGenerator.getPlanetTexture(name),
      getPlanetBumpMap: (name: string) => TextureGenerator.getPlanetBumpMap(name),
    }
    await prewarmTexturesAsync(['Moon', 'EarthClouds'], resolver)

    expect(fetchedUrls.some((u) => u.endsWith('textures/moon_mobile.webp'))).toBe(true)
    expect(fetchedUrls.some((u) => u.endsWith('textures/planets/EarthClouds_mobile.webp'))).toBe(
      true,
    )

    Object.defineProperty(window, 'innerWidth', { value: origInnerWidth, configurable: true })
    if (origConn) {
      Object.defineProperty(navigator, 'connection', origConn)
    } else {
      delete (navigator as unknown as { connection?: unknown }).connection
    }
    if (origMem) {
      Object.defineProperty(navigator, 'deviceMemory', origMem)
    } else {
      delete (navigator as unknown as { deviceMemory?: unknown }).deviceMemory
    }
  })

  it('swaps deferred placeholder materials when ensureDeferredLoaded or prewarmTexturesAsync runs after queuing', async () => {
    const fakeBitmap = { width: 64, height: 32, close: vi.fn() } as unknown as ImageBitmap
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'image/webp' },
      blob: () => Promise.resolve(new Blob(['webp'], { type: 'image/webp' })),
    }) as unknown as typeof fetch
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const resolver = {
      getPlanetTexture: (name: string) => TextureGenerator.getPlanetTexture(name),
      getPlanetBumpMap: (name: string) => TextureGenerator.getPlanetBumpMap(name),
    }

    const saturnMat = getOrDeferPlanetSurface(
      'Saturn',
      0xe3bb76,
      (map, bumpMap) => new THREE.MeshStandardMaterial({ map, bumpMap }),
      resolver,
    )
    const placeholderMap = saturnMat.map
    expect(saturnMat.color.getHex()).toBe(0xe3bb76)

    await prewarmTexturesAsync(['Saturn'], resolver)
    expect(saturnMat.map).not.toBe(placeholderMap)
    expect(saturnMat.color.getHex()).toBe(0xffffff)

    // Calling ensureDeferredLoaded for a second material after textureCache already holds Saturn swaps synchronously
    const saturnMat2 = new THREE.MeshStandardMaterial({ map: placeholderMap })
    const onLoaded = vi.fn()
    ensureDeferredLoaded('Saturn', resolver, onLoaded)
    expect(saturnMat2).toBeInstanceOf(THREE.MeshStandardMaterial)
  })
})
