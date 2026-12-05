/**
 * Off-main-thread encoder for the procedural planet texture IndexedDB cache.
 */
interface TextureEncodeRequest {
  key: string
  bitmap: ImageBitmap
  dbName: string
  storeName: string
  quality: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function openTextureCacheDB(dbName: string, storeName: string): Promise<IDBDatabase | null> {
  if (dbPromise) {
    return dbPromise
  }
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

self.onmessage = async (event: MessageEvent<TextureEncodeRequest>) => {
  const { key, bitmap, dbName, storeName, quality } = event.data
  try {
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
    bitmap.close()
  }
}

export {}
