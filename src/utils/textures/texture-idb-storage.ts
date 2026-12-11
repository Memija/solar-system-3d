import * as THREE from 'three'

import {
  configurePlanetCanvasTexture,
  getCacheGeneration,
  registerCacheDisposer,
  textureCache,
} from './texture-cache'

const IDB_NAME = 'solar-system-textures-v1'
const IDB_STORE = 'textures'
const WEBP_QUALITY = 0.92

let idbPromise: Promise<IDBDatabase | null> | null = null
let cacheWorker: Worker | null | undefined = undefined

export function disposeTextureIdbStorage(): void {
  if (cacheWorker) {
    cacheWorker.terminate()
  }
  cacheWorker = undefined

  if (idbPromise) {
    const pendingDb = idbPromise
    idbPromise = null
    void pendingDb.then((db) => db?.close?.())
  }
}

registerCacheDisposer(disposeTextureIdbStorage)

function openTextureCacheDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (idbPromise) {
    return idbPromise
  }

  const pending = new Promise<IDBDatabase | null>((resolve) => {
    const resetAndResolveNull = (): void => {
      if (idbPromise === pending) {
        idbPromise = null
      }
      resolve(null)
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = resetAndResolveNull
    } catch {
      resetAndResolveNull()
    }
  })
  idbPromise = pending
  return pending
}

export async function getCachedTextureBlob(key: string): Promise<Blob | null> {
  const db = await openTextureCacheDB()
  if (!db) {
    return null
  }
  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const req = tx.objectStore(IDB_STORE).get(key)
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

/**
 * Lazily spawn the WebP encoder worker. Returns null where module workers, OffscreenCanvas
 * or ImageBitmap are unavailable so callers fall back to main-thread `toBlob`.
 */
function getCacheWorker(): Worker | null {
  if (cacheWorker !== undefined) {
    return cacheWorker
  }
  cacheWorker = null
  if (
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return null
  }
  try {
    const worker = new Worker(new URL('../rendering/texture-cache-worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onerror = () => {
      worker.terminate()
      if (cacheWorker === worker) {
        cacheWorker = null
      }
    }
    cacheWorker = worker
  } catch {
    cacheWorker = null
  }
  return cacheWorker
}

function persistCanvasOnMainThread(key: string, canvas: HTMLCanvasElement): void {
  try {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          return
        }
        const db = await openTextureCacheDB()
        if (!db) {
          return
        }
        try {
          const tx = db.transaction(IDB_STORE, 'readwrite')
          tx.objectStore(IDB_STORE).put(blob, key)
        } catch {
          // Ignore quota or private-browsing errors
        }
      },
      'image/webp',
      WEBP_QUALITY,
    )
  } catch {
    // Ignore in headless/test environments
  }
}

export function persistCanvasToCache(key: string, canvas: HTMLCanvasElement): void {
  if (typeof canvas.toBlob !== 'function' || typeof indexedDB === 'undefined') {
    return
  }
  const generation = getCacheGeneration()
  const schedule =
    typeof requestIdleCallback === 'function'
      ? requestIdleCallback
      : (cb: () => void) => setTimeout(cb, 50)

  schedule(() => {
    if (generation !== getCacheGeneration()) {
      return
    }
    const worker = getCacheWorker()
    if (worker) {
      createImageBitmap(canvas)
        .then((bitmap) => {
          if (generation !== getCacheGeneration() || cacheWorker !== worker) {
            bitmap.close?.()
            return
          }
          try {
            worker.postMessage(
              { key, bitmap, dbName: IDB_NAME, storeName: IDB_STORE, quality: WEBP_QUALITY },
              [bitmap],
            )
          } catch {
            bitmap.close?.()
          }
        })
        .catch(() => {
          // Snapshot failed; skip caching this texture
        })
      return
    }

    persistCanvasOnMainThread(key, canvas)
  })
}

async function restoreBlobOntoCanvas(
  name: string,
  blob: Blob,
  generation: number,
): Promise<boolean> {
  const bitmap = await createImageBitmap(blob)
  if (generation !== getCacheGeneration()) {
    bitmap.close?.()
    return false
  }
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  let restored = false
  if (ctx) {
    ctx.drawImage(bitmap, 0, 0)
    const tex = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas), { srgb: true })
    textureCache.set(name, tex)
    restored = true
  }
  bitmap.close?.()
  return restored
}

export async function restoreCachedBlobTexture(
  name: string,
  blob: Blob,
  needsCanvasForBump: boolean,
): Promise<boolean> {
  const generation = getCacheGeneration()
  try {
    if (needsCanvasForBump) {
      return await restoreBlobOntoCanvas(name, blob, generation)
    }
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
    if (generation !== getCacheGeneration()) {
      bitmap.close?.()
      return false
    }
    const tex = configurePlanetCanvasTexture(
      new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement),
      { srgb: true, flipY: false },
    )
    textureCache.set(name, tex)
    return true
  } catch {
    return false
  }
}
