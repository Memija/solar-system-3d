import * as THREE from 'three'

export interface DeferredTextureEntry {
  name: string
  material: THREE.MeshStandardMaterial
  placeholderMap: THREE.CanvasTexture
  placeholderBump: THREE.CanvasTexture | null
}

export const BUMP_WORLDS: ReadonlySet<string> = new Set([
  'Mercury',
  'Mars',
  'Phobos',
  'Deimos',
  'Ceres',
  'Pluto',
  'Ganymede',
  'Callisto',
  'Mimas',
  'Iapetus',
  'Enceladus',
  'Triton',
  'Haumea',
  'Makemake',
  'Io',
  'Europa',
])

export const PREBAKED_BUMP_WORLDS: ReadonlySet<string> = new Set([
  'Mercury',
  'Mars',
  'Mimas',
  'Iapetus',
])

const IDB_NAME = 'solar-system-textures-v1'
const IDB_STORE = 'textures'

export const textureCache: Map<string, THREE.CanvasTexture> = new Map()
export let deferredQueue: DeferredTextureEntry[] = []
export const loadingDeferred: Set<string> = new Set()
export const staticBitmapPromises: Map<string, Promise<ImageBitmap>> = new Map()

let maxAnisotropyValue = 16
let idbPromise: Promise<IDBDatabase | null> | null = null
let cacheWorker: Worker | null | undefined = undefined
let sharedPlaceholderMap: THREE.CanvasTexture | null = null
let sharedTransparentPlaceholderMap: THREE.CanvasTexture | null = null
let sharedPlaceholderBump: THREE.CanvasTexture | null = null

export function getMaxAnisotropy(): number {
  return maxAnisotropyValue
}

export function setMaxAnisotropyRaw(value: number): void {
  maxAnisotropyValue = value
}

export function setMaxAnisotropy(max: number): void {
  maxAnisotropyValue = Math.max(1, max)
}

export function setDeferredQueue(next: DeferredTextureEntry[]): void {
  deferredQueue = next
}

export function configurePlanetCanvasTexture(
  tex: THREE.CanvasTexture,
  options?: { srgb?: boolean; flipY?: boolean },
): THREE.CanvasTexture {
  if (options?.flipY !== undefined) {
    tex.flipY = options.flipY
  }
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  if (options?.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  tex.anisotropy = maxAnisotropyValue
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export function disposeTextureCache(): void {
  deferredQueue.forEach((item) => {
    if (!textureCache.has(item.name)) {
      if (!item.placeholderMap.userData?.shared) {
        item.placeholderMap.dispose()
      }
      if (item.placeholderBump && !item.placeholderBump.userData?.shared) {
        item.placeholderBump.dispose()
      }
    }
  })
  deferredQueue = []
  loadingDeferred.clear()
  staticBitmapPromises.clear()
  if (sharedPlaceholderMap) {
    sharedPlaceholderMap.dispose()
    sharedPlaceholderMap = null
  }
  if (sharedTransparentPlaceholderMap) {
    sharedTransparentPlaceholderMap.dispose()
    sharedTransparentPlaceholderMap = null
  }
  if (sharedPlaceholderBump) {
    sharedPlaceholderBump.dispose()
    sharedPlaceholderBump = null
  }
  textureCache.forEach((texture) => {
    texture.dispose()
  })
  textureCache.clear()
}

function openTextureCacheDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (idbPromise) {
    return idbPromise
  }

  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return idbPromise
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

export function persistCanvasToCache(key: string, canvas: HTMLCanvasElement): void {
  if (typeof canvas.toBlob !== 'function' || typeof indexedDB === 'undefined') {
    return
  }
  const schedule =
    typeof requestIdleCallback === 'function'
      ? requestIdleCallback
      : (cb: () => void) => setTimeout(cb, 50)

  schedule(() => {
    // Preferred path: snapshot the canvas and let a worker do the ~35 ms WebP encode + IDB write,
    // so first-visit cache population never janks the render loop.
    const worker = getCacheWorker()
    if (worker) {
      createImageBitmap(canvas)
        .then((bitmap) => {
          worker.postMessage(
            { key, bitmap, dbName: IDB_NAME, storeName: IDB_STORE, quality: 0.92 },
            [bitmap],
          )
        })
        .catch(() => {
          // Snapshot failed; skip caching this texture
        })
      return
    }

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
        0.92,
      )
    } catch {
      // Ignore in headless/test environments
    }
  })
}

export async function restoreCachedBlobTexture(
  name: string,
  blob: Blob,
  needsCanvasForBump: boolean,
): Promise<boolean> {
  try {
    if (!needsCanvasForBump) {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
      const tex = configurePlanetCanvasTexture(
        new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement),
        { srgb: true, flipY: false },
      )
      textureCache.set(name, tex)
      return true
    }

    const bitmap = await createImageBitmap(blob)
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
  } catch {
    return false
  }
}

function createSharedPlaceholder(fillStyle: string | null, srgb: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 4
  const ctx = canvas.getContext('2d')
  if (ctx) {
    if (fillStyle) {
      ctx.fillStyle = fillStyle
      ctx.fillRect(0, 0, 8, 4)
    } else {
      ctx.clearRect(0, 0, 8, 4)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  tex.userData = { shared: true }
  tex.needsUpdate = true
  return tex
}

export function getSharedPlaceholderMap(): THREE.CanvasTexture {
  if (!sharedPlaceholderMap) {
    sharedPlaceholderMap = createSharedPlaceholder('#ffffff', true)
  }
  return sharedPlaceholderMap
}

export function getSharedTransparentPlaceholderMap(): THREE.CanvasTexture {
  if (!sharedTransparentPlaceholderMap) {
    sharedTransparentPlaceholderMap = createSharedPlaceholder(null, true)
  }
  return sharedTransparentPlaceholderMap
}

export function getSharedPlaceholderBump(): THREE.CanvasTexture {
  if (!sharedPlaceholderBump) {
    sharedPlaceholderBump = createSharedPlaceholder('#808080', false)
  }
  return sharedPlaceholderBump
}
