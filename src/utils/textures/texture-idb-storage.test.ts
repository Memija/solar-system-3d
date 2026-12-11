import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { disposeTextureCache, textureCache } from './texture-cache'
import {
  getCachedTextureBlob,
  persistCanvasToCache,
  restoreCachedBlobTexture,
} from './texture-idb-storage'

function createMockIndexedDB(stored = new Map<string, unknown>(), failFirstOpen = false) {
  let openAttempts = 0
  const closeSpy = vi.fn()
  const putSpy = vi.fn((val: unknown, key: string) => {
    stored.set(key, val)
  })

  const mockDb = {
    objectStoreNames: { contains: vi.fn(() => false) },
    createObjectStore: vi.fn(),
    close: closeSpy,
    transaction: vi.fn(() => ({
      objectStore: vi.fn(() => ({
        get: vi.fn((key: string) => {
          const req: Record<string, unknown> = {}
          queueMicrotask(() => {
            req.result = stored.get(key)
            ;(req.onsuccess as (() => void) | undefined)?.()
          })
          return req
        }),
        put: putSpy,
      })),
    })),
  }

  const mockIdb = {
    open: vi.fn(() => {
      openAttempts++
      const req: Record<string, unknown> = { result: mockDb }
      queueMicrotask(() => {
        if (failFirstOpen && openAttempts === 1) {
          ;(req.onerror as (() => void) | undefined)?.()
        } else {
          ;(req.onupgradeneeded as (() => void) | undefined)?.()
          ;(req.onsuccess as (() => void) | undefined)?.()
        }
      })
      return req
    }),
  }

  return { mockIdb, mockDb, closeSpy, putSpy }
}

describe('texture-idb-storage', () => {
  const origIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  const origWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  const origOffscreen = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas')
  const origCreateImageBitmap = globalThis.createImageBitmap
  const origIdleCallback = Object.getOwnPropertyDescriptor(globalThis, 'requestIdleCallback')

  beforeEach(() => {
    disposeTextureCache()
  })

  afterEach(() => {
    disposeTextureCache()
    vi.restoreAllMocks()
    vi.useRealTimers()
    if (origIdb) {
      Object.defineProperty(globalThis, 'indexedDB', origIdb)
    } else {
      delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB
    }
    if (origWorker) {
      Object.defineProperty(globalThis, 'Worker', origWorker)
    } else {
      delete (globalThis as unknown as { Worker?: unknown }).Worker
    }
    if (origOffscreen) {
      Object.defineProperty(globalThis, 'OffscreenCanvas', origOffscreen)
    } else {
      delete (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas
    }
    globalThis.createImageBitmap = origCreateImageBitmap
    if (origIdleCallback) {
      Object.defineProperty(globalThis, 'requestIdleCallback', origIdleCallback)
    } else {
      delete (globalThis as unknown as { requestIdleCallback?: unknown }).requestIdleCallback
    }
  })

  it('reads cached blobs from IndexedDB, recovers from transient open errors, and closes DB on dispose', async () => {
    delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB
    expect(await getCachedTextureBlob('Mars_1024x512')).toBeNull()

    const blob = new Blob(['webp-data'], { type: 'image/webp' })
    const stored = new Map<string, unknown>([
      ['Mars_1024x512', blob],
      ['BadEntry', 'not-a-blob'],
    ])
    const { mockIdb, closeSpy } = createMockIndexedDB(stored, true)
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true })

    // First open fails transiently -> returns null without caching the broken promise permanently
    expect(await getCachedTextureBlob('Mars_1024x512')).toBeNull()

    // Second open succeeds and retrieves the Blob
    expect(await getCachedTextureBlob('Mars_1024x512')).toBe(blob)
    expect(await getCachedTextureBlob('BadEntry')).toBeNull()

    disposeTextureCache()
    await Promise.resolve()
    expect(closeSpy).toHaveBeenCalledTimes(1)
  })

  it('persists canvas via Web Worker when available and falls back to main-thread toBlob otherwise', async () => {
    const stored = new Map<string, unknown>()
    const { mockIdb, putSpy } = createMockIndexedDB(stored)
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true })
    Object.defineProperty(globalThis, 'requestIdleCallback', {
      value: (cb: () => void) => cb(),
      configurable: true,
    })

    // 1. Worker path + terminate on dispose
    const postMessageSpy = vi.fn()
    const terminateSpy = vi.fn()
    class MockWorker {
      onerror: (() => void) | null = null
      postMessage = postMessageSpy
      terminate = terminateSpy
    }
    Object.defineProperty(globalThis, 'Worker', { value: MockWorker, configurable: true })
    Object.defineProperty(globalThis, 'OffscreenCanvas', {
      value: class {},
      configurable: true,
    })
    const fakeBitmap = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    globalThis.createImageBitmap = vi.fn().mockResolvedValue(fakeBitmap)

    const canvas = document.createElement('canvas')
    canvas.toBlob = vi.fn()
    persistCanvasToCache('Venus_1024x512', canvas)
    await Promise.resolve()
    await Promise.resolve()

    expect(postMessageSpy).toHaveBeenCalledTimes(1)
    disposeTextureCache()
    expect(terminateSpy).toHaveBeenCalledTimes(1)

    // 2. Main-thread toBlob fallback when Worker is unavailable
    delete (globalThis as unknown as { Worker?: unknown }).Worker
    const webpBlob = new Blob(['webp'], { type: 'image/webp' })
    canvas.toBlob = vi.fn((cb) => {
      cb(webpBlob)
    })
    persistCanvasToCache('Jupiter_1024x512', canvas)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(putSpy).toHaveBeenCalledWith(webpBlob, 'Jupiter_1024x512')
  })

  it('restores cached blob textures via bitmap or 2D canvas and aborts cleanly if disposed mid-decode', async () => {
    const blob = new Blob(['webp'], { type: 'image/webp' })
    const bitmap1 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    const bitmap2 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    const bitmap3 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap

    let resolveLate!: (b: ImageBitmap) => void
    const latePromise = new Promise<ImageBitmap>((resolve) => {
      resolveLate = resolve
    })

    globalThis.createImageBitmap = vi
      .fn()
      .mockResolvedValueOnce(bitmap1)
      .mockResolvedValueOnce(bitmap2)
      .mockReturnValueOnce(latePromise)
      .mockRejectedValueOnce(new Error('corrupt'))

    expect(await restoreCachedBlobTexture('Saturn', blob, false)).toBe(true)
    expect(textureCache.get('Saturn')?.flipY).toBe(false)

    expect(await restoreCachedBlobTexture('Pluto', blob, true)).toBe(true)
    expect(bitmap2.close).toHaveBeenCalledTimes(1)
    expect(textureCache.has('Pluto')).toBe(true)

    // Dispose mid-decode closes the decoded bitmap and does not pollute cache
    const restoreTask = restoreCachedBlobTexture('Neptune', blob, false)
    disposeTextureCache()
    resolveLate(bitmap3)
    expect(await restoreTask).toBe(false)
    expect(bitmap3.close).toHaveBeenCalledTimes(1)
    expect(textureCache.has('Neptune')).toBe(false)

    // Rejecting decode returns false cleanly
    expect(await restoreCachedBlobTexture('Broken', blob, false)).toBe(false)
  })
})
