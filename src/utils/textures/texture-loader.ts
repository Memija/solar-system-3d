import * as THREE from 'three'

import {
  BUMP_WORLDS,
  configurePlanetCanvasTexture,
  deferredQueue,
  getCachedTextureBlob,
  getSharedPlaceholderBump,
  getSharedPlaceholderMap,
  getSharedTransparentPlaceholderMap,
  loadingDeferred,
  persistCanvasToCache,
  PREBAKED_BUMP_WORLDS,
  restoreCachedBlobTexture,
  setDeferredQueue,
  staticBitmapPromises,
  textureCache,
} from './texture-cache'
import { isSmallViewport } from './texture-noise'

export interface StaticImageTextureOptions {
  colorSpace?: THREE.ColorSpace
  anisotropy?: number
  wrapS?: THREE.Wrapping
  wrapT?: THREE.Wrapping
  minFilter?: THREE.MinificationTextureFilter
  generateMipmaps?: boolean
  onImageReady?: (img: CanvasImageSource, isFlippedY: boolean) => void
}

export interface ProceduralTextureResolver {
  getPlanetTexture: (name: string) => THREE.CanvasTexture
  getPlanetBumpMap: (name: string) => THREE.CanvasTexture | null
}

export function preloadStaticImageBitmap(url: string): Promise<ImageBitmap> | null {
  if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
    return null
  }
  let existing = staticBitmapPromises.get(url)
  if (!existing) {
    existing = fetch(url, { mode: 'cors', credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        return res.blob()
      })
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY' }))
    existing.catch(() => {})
    staticBitmapPromises.set(url, existing)
  }
  return existing
}

function applyTextureOptions(tex: THREE.Texture, options?: StaticImageTextureOptions): void {
  if (!options) {
    return
  }
  if (options.colorSpace !== undefined) {
    tex.colorSpace = options.colorSpace
  }
  if (options.anisotropy !== undefined) {
    tex.anisotropy = options.anisotropy
  }
  if (options.wrapS !== undefined) {
    tex.wrapS = options.wrapS
  }
  if (options.wrapT !== undefined) {
    tex.wrapT = options.wrapT
  }
  if (options.minFilter !== undefined) {
    tex.minFilter = options.minFilter
  }
  if (options.generateMipmaps !== undefined) {
    tex.generateMipmaps = options.generateMipmaps
  }
}

export function loadStaticImageTexture(
  url: string,
  options?: StaticImageTextureOptions,
): THREE.Texture {
  if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
    const tex = new THREE.Texture()
    applyTextureOptions(tex, options)
    const bitmapPromise = preloadStaticImageBitmap(url)!
    staticBitmapPromises.delete(url)
    void bitmapPromise
      .then((bitmap) => {
        tex.image = bitmap
        tex.flipY = false
        tex.needsUpdate = true
        options?.onImageReady?.(bitmap, true)
      })
      .catch(() => {
        new THREE.ImageLoader().load(url, (img) => {
          tex.image = img
          tex.flipY = true
          tex.needsUpdate = true
          options?.onImageReady?.(img, false)
        })
      })
    return tex
  }

  const tex = new THREE.TextureLoader().load(url, (loadedTex) => {
    if (loadedTex?.image) {
      options?.onImageReady?.(loadedTex.image as CanvasImageSource, false)
    }
  })
  applyTextureOptions(tex, options)
  return tex
}

/**
 * Fetch a pre-baked static grayscale `.webp` bump map (`public/textures/planets/<Name>_bump.webp`)
 * and decode it off-thread into an `ImageBitmap` without any 2D `<canvas>` or `getImageData` readback.
 */
export async function loadPrebakedBumpAsync(name: string): Promise<THREE.CanvasTexture | null> {
  if (
    !PREBAKED_BUMP_WORLDS.has(name) ||
    typeof fetch !== 'function' ||
    typeof createImageBitmap !== 'function'
  ) {
    return null
  }
  const key = `${name}_Bump`
  if (textureCache.has(key)) {
    return textureCache.get(key)!
  }
  try {
    const baseUrl = import.meta.env?.BASE_URL || '/'
    const url = `${baseUrl}textures/planets/${encodeURIComponent(name)}_bump.webp`
    const res = await fetch(url)
    if (!res.ok) {
      return null
    }
    const contentType = res.headers?.get?.('content-type') || ''
    if (contentType && !contentType.includes('image')) {
      return null
    }

    const blob = await res.blob()
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
    const bumpTex = configurePlanetCanvasTexture(
      new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement),
      { flipY: false },
    )
    textureCache.set(key, bumpTex)
    return bumpTex
  } catch {
    return null
  }
}

/**
 * Fetch a pre-baked static `.webp` surface map from `public/textures/planets/<Name>.webp`,
 * decode it off the main thread via `createImageBitmap` (`imageOrientation: 'flipY'`), and
 * only fall back to a 2D canvas when runtime bump-map pixel derivation or downscaling is needed.
 */
async function fetchPrebakedImageResponse(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) {
      return null
    }
    const contentType = res.headers?.get?.('content-type') || ''
    if (contentType && !contentType.includes('image')) {
      return null
    }
    return res
  } catch {
    return null
  }
}

export async function loadPrebakedTextureAsync(
  name: string,
  isMobile: boolean,
): Promise<THREE.CanvasTexture | null> {
  if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
    return null
  }
  try {
    const baseUrl = import.meta.env?.BASE_URL || '/'
    let usedMobileVariant = false
    let res: Response | null = null

    if (isMobile && (name === 'Moon' || name === 'EarthClouds')) {
      const mobileUrl =
        name === 'Moon'
          ? `${baseUrl}textures/moon_mobile.webp`
          : `${baseUrl}textures/planets/EarthClouds_mobile.webp`
      res = await fetchPrebakedImageResponse(mobileUrl)
      if (res) {
        usedMobileVariant = true
      }
    }

    if (!res) {
      const url =
        name === 'Moon'
          ? `${baseUrl}textures/moon.webp`
          : `${baseUrl}textures/planets/${encodeURIComponent(name)}.webp`
      res = await fetchPrebakedImageResponse(url)
    }

    if (!res) {
      return null
    }

    const blob = await res.blob()
    const needsCanvasForBump = BUMP_WORLDS.has(name) && !PREBAKED_BUMP_WORLDS.has(name)
    const needsMobileDownscale = isMobile && name === 'EarthClouds' && !usedMobileVariant
    if (!needsCanvasForBump && !needsMobileDownscale) {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
      const tex = configurePlanetCanvasTexture(
        new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement),
        { srgb: true, flipY: false },
      )
      textureCache.set(name, tex)
      return tex
    }

    const bitmap = await createImageBitmap(blob)
    const targetW = isMobile ? Math.min(1024, bitmap.width) : bitmap.width
    const targetH = isMobile ? Math.min(512, bitmap.height) : bitmap.height

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close?.()
      return null
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH)
    bitmap.close?.()

    const tex = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas), { srgb: true })
    textureCache.set(name, tex)
    return tex
  } catch {
    return null
  }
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
    const cachedBump =
      name === 'Moon'
        ? cachedMap
        : (textureCache.get(`${name}_Bump`) ??
          (BUMP_WORLDS.has(name) ? resolver.getPlanetBumpMap(name) : null))
    for (const item of matching) {
      applyDeferredTextureToEntry(item, cachedMap, cachedBump)
    }
    onLoaded?.(name)
    return
  }

  loadingDeferred.add(name)

  const isMobile = isSmallViewport()

  void Promise.all([
    loadPrebakedTextureAsync(name, isMobile),
    PREBAKED_BUMP_WORLDS.has(name) ? loadPrebakedBumpAsync(name) : Promise.resolve(null),
  ]).then(([prebaked, prebakedBump]) => {
    const fullMap = prebaked ?? resolver.getPlanetTexture(name)
    const fullBump =
      name === 'Moon'
        ? fullMap
        : (prebakedBump ?? (BUMP_WORLDS.has(name) ? resolver.getPlanetBumpMap(name) : null))
    for (const item of matching) {
      applyDeferredTextureToEntry(item, fullMap, fullBump)
    }
    loadingDeferred.delete(name)
    onLoaded?.(name)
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
  const items = deferredQueue.slice()
  setDeferredQueue([])

  const isMobile = isSmallViewport()
  const uniqueNames = Array.from(new Set(items.map((it) => it.name)))
  const fetchMap = new Map<string, Promise<THREE.CanvasTexture | null>>()
  for (const name of uniqueNames) {
    if (!textureCache.has(name)) {
      fetchMap.set(name, loadPrebakedTextureAsync(name, isMobile))
    }
  }

  for (const item of items) {
    let fullMap = textureCache.get(item.name) ?? null
    if (!fullMap) {
      fullMap = (await fetchMap.get(item.name)) ?? null
    }
    if (!fullMap) {
      fullMap = resolver.getPlanetTexture(item.name)
    }
    const prebakedBump = PREBAKED_BUMP_WORLDS.has(item.name)
      ? await loadPrebakedBumpAsync(item.name)
      : null
    const fullBump =
      item.name === 'Moon'
        ? fullMap
        : (prebakedBump ??
          (BUMP_WORLDS.has(item.name) ? resolver.getPlanetBumpMap(item.name) : null))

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
  const getNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  let sliceStart = getNow()
  const canUseBitmapCache =
    typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function'
  const isMobile = isSmallViewport()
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
    const name = names[i]
    const wasCached = textureCache.has(name)
    let restored = false

    const prebaked = await prebakedPromises[i]
    if (prebaked) {
      restored = true
    } else if (!wasCached && canUseBitmapCache) {
      const blob = await getCachedTextureBlob(`${name}_${resSuffix}`)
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
