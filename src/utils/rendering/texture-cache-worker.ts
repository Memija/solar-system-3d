/**
 * Off-main-thread encoder for the procedural planet texture IndexedDB cache.
 */
export interface TextureEncodeRequest {
  key: string
  bitmap: ImageBitmap
  dbName: string
  storeName: string
  quality: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null
let activeDbName: string | null = null

export function resetWorkerDbCache(): void {
  if (dbPromise) {
    const pending = dbPromise
    dbPromise = null
    activeDbName = null
    void pending.then((db) => db?.close?.())
  }
}

function openTextureCacheDB(dbName: string, storeName: string): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (dbPromise && activeDbName === dbName) {
    return dbPromise
  }

  activeDbName = dbName
  const pending = new Promise<IDBDatabase | null>((resolve) => {
    const resetAndResolveNull = (): void => {
      if (dbPromise === pending) {
        dbPromise = null
        activeDbName = null
      }
      resolve(null)
    }
    try {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = resetAndResolveNull
    } catch {
      resetAndResolveNull()
    }
  })
  dbPromise = pending
  return pending
}

export async function handleTextureEncodeMessage(
  event: MessageEvent<TextureEncodeRequest>,
): Promise<void> {
  const { key, bitmap, dbName, storeName, quality } = event.data ?? {}
  if (!bitmap) {
    return
  }
  try {
    if (typeof OffscreenCanvas === 'undefined' || bitmap.width <= 0 || bitmap.height <= 0) {
      return
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }
    ctx.drawImage(bitmap, 0, 0)
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
    const db = await openTextureCacheDB(dbName, storeName)
    if (!db) {
      return
    }
    db.transaction(storeName, 'readwrite').objectStore(storeName).put(blob, key)
  } catch {
    // Ignore encoding, quota or private-browsing errors
  } finally {
    bitmap.close?.()
  }
}

if (typeof self !== 'undefined') {
  self.onmessage = (event: MessageEvent<TextureEncodeRequest>) => {
    void handleTextureEncodeMessage(event)
  }
}
