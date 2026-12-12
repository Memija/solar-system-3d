import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  handleTextureEncodeMessage,
  resetWorkerDbCache,
  type TextureEncodeRequest,
} from './texture-cache-worker'

function createMockIdb(failFirstOpen = false) {
  let opens = 0
  const putSpy = vi.fn()
  const closeSpy = vi.fn()
  const mockDb = {
    objectStoreNames: { contains: vi.fn(() => false) },
    createObjectStore: vi.fn(),
    close: closeSpy,
    transaction: vi.fn(() => ({
      objectStore: vi.fn(() => ({ put: putSpy })),
    })),
  }
  const mockIdb = {
    open: vi.fn(() => {
      opens++
      const req: Record<string, unknown> = { result: mockDb }
      queueMicrotask(() => {
        if (failFirstOpen && opens === 1) {
          ;(req.onerror as (() => void) | undefined)?.()
        } else {
          ;(req.onupgradeneeded as (() => void) | undefined)?.()
          ;(req.onsuccess as (() => void) | undefined)?.()
        }
      })
      return req
    }),
  }
  return { mockIdb, putSpy, closeSpy }
}

describe('texture-cache-worker', () => {
  const origIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  const origOffscreen = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas')

  beforeEach(() => {
    resetWorkerDbCache()
  })

  afterEach(() => {
    resetWorkerDbCache()
    vi.restoreAllMocks()
    if (origIdb) {
      Object.defineProperty(globalThis, 'indexedDB', origIdb)
    } else {
      delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB
    }
    if (origOffscreen) {
      Object.defineProperty(globalThis, 'OffscreenCanvas', origOffscreen)
    } else {
      delete (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas
    }
  })

  it('encodes bitmap via OffscreenCanvas, recovers from transient IDB errors, and always closes bitmap', async () => {
    const encodedBlob = new Blob(['webp'], { type: 'image/webp' })
    const drawImageSpy = vi.fn()
    const convertToBlobSpy = vi.fn().mockResolvedValue(encodedBlob)
    class MockOffscreenCanvas {
      width: number
      height: number
      constructor(w: number, h: number) {
        this.width = w
        this.height = h
      }
      getContext = vi.fn(() => ({ drawImage: drawImageSpy }))
      convertToBlob = convertToBlobSpy
    }
    Object.defineProperty(globalThis, 'OffscreenCanvas', {
      value: MockOffscreenCanvas,
      configurable: true,
    })

    const { mockIdb, putSpy, closeSpy } = createMockIdb(true)
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true })

    // First message hits transient IDB open error -> closes bitmap without caching failed promise
    const bitmap1 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'Mars_1024x512',
        bitmap: bitmap1,
        dbName: 'test-db',
        storeName: 'textures',
        quality: 0.92,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(bitmap1.close).toHaveBeenCalledTimes(1)
    expect(putSpy).not.toHaveBeenCalled()

    // Second message succeeds and writes blob to IndexedDB
    const bitmap2 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'Mars_1024x512',
        bitmap: bitmap2,
        dbName: 'test-db',
        storeName: 'textures',
        quality: 0.92,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(drawImageSpy).toHaveBeenCalledWith(bitmap2, 0, 0)
    expect(convertToBlobSpy).toHaveBeenCalledWith({ type: 'image/webp', quality: 0.92 })
    expect(putSpy).toHaveBeenCalledWith(encodedBlob, 'Mars_1024x512')
    expect(bitmap2.close).toHaveBeenCalledTimes(1)

    // Third message reuses cached DB handle
    const bitmap3 = { width: 32, height: 16, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'Venus_1024x512',
        bitmap: bitmap3,
        dbName: 'test-db',
        storeName: 'textures',
        quality: 0.92,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(mockIdb.open).toHaveBeenCalledTimes(2)
    expect(putSpy).toHaveBeenCalledWith(encodedBlob, 'Venus_1024x512')

    resetWorkerDbCache()
    await Promise.resolve()
    expect(closeSpy).toHaveBeenCalledTimes(1)
  })

  it('handles missing bitmap, missing OffscreenCanvas, null 2d context, and encode errors gracefully', async () => {
    await expect(
      handleTextureEncodeMessage({ data: {} } as MessageEvent<TextureEncodeRequest>),
    ).resolves.toBeUndefined()

    delete (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas
    const bitmapNoCanvas = { width: 16, height: 8, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'k',
        bitmap: bitmapNoCanvas,
        dbName: 'db',
        storeName: 's',
        quality: 0.9,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(bitmapNoCanvas.close).toHaveBeenCalledTimes(1)

    // Null 2d context and throwing convertToBlob both close bitmap cleanly
    class NullCtxCanvas {
      getContext = vi.fn(() => null)
    }
    Object.defineProperty(globalThis, 'OffscreenCanvas', {
      value: NullCtxCanvas,
      configurable: true,
    })
    const bitmapNullCtx = { width: 16, height: 8, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'k',
        bitmap: bitmapNullCtx,
        dbName: 'db',
        storeName: 's',
        quality: 0.9,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(bitmapNullCtx.close).toHaveBeenCalledTimes(1)

    class ThrowingCanvas {
      getContext = vi.fn(() => ({ drawImage: vi.fn() }))
      convertToBlob = vi.fn().mockRejectedValue(new Error('encode failed'))
    }
    Object.defineProperty(globalThis, 'OffscreenCanvas', {
      value: ThrowingCanvas,
      configurable: true,
    })
    const bitmapThrow = { width: 16, height: 8, close: vi.fn() } as unknown as ImageBitmap
    await handleTextureEncodeMessage({
      data: {
        key: 'k',
        bitmap: bitmapThrow,
        dbName: 'db',
        storeName: 's',
        quality: 0.9,
      },
    } as MessageEvent<TextureEncodeRequest>)
    expect(bitmapThrow.close).toHaveBeenCalledTimes(1)
  })
})
