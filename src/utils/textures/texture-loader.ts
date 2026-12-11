import type * as THREE from 'three'

import { loadPrebakedBumpAsync, loadPrebakedTextureAsync } from './prebaked-texture-loader'
import {
  BUMP_WORLDS,
  deferredQueue,
  getCacheGeneration,
  getSharedPlaceholderBump,
  getSharedPlaceholderMap,
  getSharedTransparentPlaceholderMap,
  loadingDeferred,
  PREBAKED_BUMP_WORLDS,
  setDeferredQueue,
  textureCache,
} from './texture-cache'
import { isMobileTextureViewport } from './texture-device'
import {
  getCachedTextureBlob,
  persistCanvasToCache,
  restoreCachedBlobTexture,
} from './texture-idb-storage'

export type { StaticImageTextureOptions } from './prebaked-texture-loader'
export {
  loadPrebakedBumpAsync,
  loadPrebakedTextureAsync,
  loadStaticImageTexture,
  preloadStaticImageBitmap,
} from './prebaked-texture-loader'

export interface ProceduralTextureResolver {
  getPlanetTexture: (name: string) => THREE.CanvasTexture
  getPlanetBumpMap: (name: string) => THREE.CanvasTexture | null
}

function resolveBumpMap(
  name: string,
  fullMap: THREE.CanvasTexture,
  prebakedBump: THREE.CanvasTexture | null,
  resolver: ProceduralTextureResolver,
): THREE.CanvasTexture | null {
  if (name === 'Moon') {
    return fullMap
  }
  return prebakedBump ?? (BUMP_WORLDS.has(name) ? resolver.getPlanetBumpMap(name) : null)
}

function applyDeferredTextureToEntry(
  item: {
    material: THREE.MeshStandardMaterial
    placeholderMap: THREE.CanvasTexture
    placeholderBump: THREE.CanvasTexture | null
  },
  fullMap: THREE.CanvasTexture,
  fullBump: THREE.CanvasTexture | null,
): void {
  item.material.map = fullMap
  item.material.color.setHex(0xffffff)
  if (fullBump) {
    item.material.bumpMap = fullBump
  }
  if (!item.placeholderMap.userData?.shared) {
    item.placeholderMap.dispose()
  }
  if (item.placeholderBump && !item.placeholderBump.userData?.shared) {
    item.placeholderBump.dispose()
  }
}

export function ensureDeferredLoaded(
  name: string,
  resolver: ProceduralTextureResolver,
  onLoaded?: (name: string) => void,
): void {
  if (loadingDeferred.has(name)) {
    return
  }
  const matching = deferredQueue.filter((it) => it.name === name)
  if (matching.length === 0) {
    return
  }
  setDeferredQueue(deferredQueue.filter((it) => it.name !== name))

  const cachedMap = textureCache.get(name)
  if (cachedMap) {
    const cachedBump = resolveBumpMap(
      name,
      cachedMap,
      textureCache.get(`${name}_Bump`) ?? null,
      resolver,
    )
    for (const item of matching) {
      applyDeferredTextureToEntry(item, cachedMap, cachedBump)
    }
    onLoaded?.(name)
    return
  }

  loadingDeferred.add(name)
  const generation = getCacheGeneration()
  const isMobile = isMobileTextureViewport()

  void Promise.all([
    loadPrebakedTextureAsync(name, isMobile),
    PREBAKED_BUMP_WORLDS.has(name) ? loadPrebakedBumpAsync(name) : Promise.resolve(null),
  ])
    .then(([prebaked, prebakedBump]) => {
      if (generation !== getCacheGeneration()) {
        return
      }
      const fullMap = prebaked ?? resolver.getPlanetTexture(name)
      const fullBump = resolveBumpMap(name, fullMap, prebakedBump, resolver)
      for (const item of matching) {
        applyDeferredTextureToEntry(item, fullMap, fullBump)
      }
      onLoaded?.(name)
    })
    .catch((err: unknown) => {
      console.warn(`[TextureLoader] Deferred load failed for ${name}:`, err)
    })
    .finally(() => {
      if (generation === getCacheGeneration()) {
        loadingDeferred.delete(name)
      }
    })
}

export function getOrDeferPlanetSurface(
  name: string,
  baseColorHex: number,
  onCreateMaterial: (
    map: THREE.CanvasTexture,
    bumpMap: THREE.CanvasTexture | null,
  ) => THREE.MeshStandardMaterial,
  resolver: ProceduralTextureResolver,
): THREE.MeshStandardMaterial {
  if (textureCache.has(name) || typeof createImageBitmap !== 'function') {
    const map = resolver.getPlanetTexture(name)
    const bumpMap = resolver.getPlanetBumpMap(name)
    return onCreateMaterial(map, bumpMap)
  }

  const placeholderMap =
    name === 'EarthClouds' ? getSharedTransparentPlaceholderMap() : getSharedPlaceholderMap()
  const placeholderBump =
    BUMP_WORLDS.has(name) || name === 'Moon' ? getSharedPlaceholderBump() : null

  const material = onCreateMaterial(placeholderMap, placeholderBump)
  material.color.setHex(name === 'EarthClouds' ? 0xffffff : baseColorHex || 0x888888)
  deferredQueue.push({ name, material, placeholderMap, placeholderBump })
  return material
}

export async function loadDeferredTexturesAsync(
  resolver: ProceduralTextureResolver,
  onEachLoaded?: (name: string) => void,
): Promise<void> {
  if (deferredQueue.length === 0) {
    return
  }
  const generation = getCacheGeneration()
  const items = deferredQueue.slice()
  setDeferredQueue([])

  const isMobile = isMobileTextureViewport()
  const uniqueNames = Array.from(new Set(items.map((it) => it.name)))
  const fetchMap = new Map<string, Promise<THREE.CanvasTexture | null>>()
  for (const name of uniqueNames) {
    if (!textureCache.has(name)) {
      fetchMap.set(name, loadPrebakedTextureAsync(name, isMobile))
    }
  }

  for (const item of items) {
    if (generation !== getCacheGeneration()) {
      return
    }
    let fullMap = textureCache.get(item.name) ?? null
    if (!fullMap) {
      fullMap = (await fetchMap.get(item.name)) ?? null
    }
    if (generation !== getCacheGeneration()) {
      return
    }
    if (!fullMap) {
      fullMap = resolver.getPlanetTexture(item.name)
    }
    const prebakedBump = PREBAKED_BUMP_WORLDS.has(item.name)
      ? await loadPrebakedBumpAsync(item.name)
      : null
    if (generation !== getCacheGeneration()) {
      return
    }
    const fullBump = resolveBumpMap(item.name, fullMap, prebakedBump, resolver)

    applyDeferredTextureToEntry(item, fullMap, fullBump)
    onEachLoaded?.(item.name)

    // Yield between background texture swaps so steady-state frame pacing stays smooth
    await new Promise<void>((resolve) => setTimeout(resolve, 16))
  }
}

export async function prewarmTexturesAsync(
  names: string[],
  resolver: ProceduralTextureResolver,
  onProgress?: (done: number, total: number, name: string) => void,
): Promise<void> {
  const total = names.length
  const generation = getCacheGeneration()
  const getNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  let sliceStart = getNow()
  const canUseBitmapCache =
    typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function'
  const isMobile = isMobileTextureViewport()
  const resSuffix = isMobile ? '1024x512' : '2048x1024'

  // Pipeline pre-baked WebP surface & bump fetches + off-thread ImageBitmap decodes in parallel
  const prebakedPromises = names.map((name) =>
    textureCache.has(name)
      ? Promise.resolve(textureCache.get(name)!)
      : loadPrebakedTextureAsync(name, isMobile),
  )
  const prebakedBumpPromises = names.map((name) =>
    PREBAKED_BUMP_WORLDS.has(name) ? loadPrebakedBumpAsync(name) : Promise.resolve(null),
  )

  for (let i = 0; i < total; i++) {
    if (generation !== getCacheGeneration()) {
      return
    }
    const name = names[i]
    const wasCached = textureCache.has(name)
    let restored = false

    const prebaked = await prebakedPromises[i]
    if (generation !== getCacheGeneration()) {
      return
    }
    if (prebaked) {
      restored = true
    } else if (!wasCached && canUseBitmapCache) {
      const blob = await getCachedTextureBlob(`${name}_${resSuffix}`)
      if (generation !== getCacheGeneration()) {
        return
      }
      if (blob) {
        const needsCanvasForBump = BUMP_WORLDS.has(name) && !PREBAKED_BUMP_WORLDS.has(name)
        restored = await restoreCachedBlobTexture(name, blob, needsCanvasForBump)
      }
    }

    const tex = resolver.getPlanetTexture(name)
    // Only persist freshly synthesized maps; re-encoding pre-baked or restored ones would waste ~35 ms each
    if (!wasCached && !restored && canUseBitmapCache && tex.image instanceof HTMLCanvasElement) {
      persistCanvasToCache(`${name}_${resSuffix}`, tex.image)
    }

    if (BUMP_WORLDS.has(name)) {
      const prebakedBump = await prebakedBumpPromises[i]
      if (generation !== getCacheGeneration()) {
        return
      }
      if (!prebakedBump) {
        resolver.getPlanetBumpMap(name)
      }
    }
    if (deferredQueue.some((it) => it.name === name)) {
      ensureDeferredLoaded(name, resolver)
    }
    onProgress?.(i + 1, total, name)
    // Yield to browser paint loop only when the frame budget (~10ms) is exceeded
    if (getNow() - sliceStart >= 10) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      sliceStart = getNow()
    }
  }
}
