import * as THREE from 'three'

import {
  BUMP_WORLDS,
  configurePlanetCanvasTexture,
  getCacheGeneration,
  PREBAKED_BUMP_WORLDS,
  staticBitmapPromises,
  textureCache,
} from './texture-cache'

export interface StaticImageTextureOptions {
  colorSpace?: THREE.ColorSpace
  anisotropy?: number
  wrapS?: THREE.Wrapping
  wrapT?: THREE.Wrapping
  minFilter?: THREE.MinificationTextureFilter
  generateMipmaps?: boolean
  onImageReady?: (img: CanvasImageSource, isFlippedY: boolean) => void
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
  const generation = getCacheGeneration()
  try {
    const baseUrl = import.meta.env?.BASE_URL || '/'
    const url = `${baseUrl}textures/planets/${encodeURIComponent(name)}_bump.webp`
    const res = await fetchPrebakedImageResponse(url)
    if (!res) {
      return null
    }
    const blob = await res.blob()
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
    if (generation !== getCacheGeneration()) {
      bitmap.close?.()
      return null
    }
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

async function fetchPrebakedSurfaceResponse(
  name: string,
  isMobile: boolean,
): Promise<{ res: Response; usedMobileVariant: boolean } | null> {
  const baseUrl = import.meta.env?.BASE_URL || '/'
  if (isMobile && (name === 'Moon' || name === 'EarthClouds')) {
    const mobileUrl =
      name === 'Moon'
        ? `${baseUrl}textures/moon_mobile.webp`
        : `${baseUrl}textures/planets/EarthClouds_mobile.webp`
    const mobileRes = await fetchPrebakedImageResponse(mobileUrl)
    if (mobileRes) {
      return { res: mobileRes, usedMobileVariant: true }
    }
  }
  const url =
    name === 'Moon'
      ? `${baseUrl}textures/moon.webp`
      : `${baseUrl}textures/planets/${encodeURIComponent(name)}.webp`
  const res = await fetchPrebakedImageResponse(url)
  return res ? { res, usedMobileVariant: false } : null
}

/**
 * Fetch a pre-baked static `.webp` surface map from `public/textures/planets/<Name>.webp`,
 * decode it off the main thread via `createImageBitmap` (`imageOrientation: 'flipY'`), and
 * only fall back to a 2D canvas when runtime bump-map pixel derivation or downscaling is needed.
 */
export async function loadPrebakedTextureAsync(
  name: string,
  isMobile: boolean,
): Promise<THREE.CanvasTexture | null> {
  if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
    return null
  }
  const generation = getCacheGeneration()
  try {
    const fetched = await fetchPrebakedSurfaceResponse(name, isMobile)
    if (!fetched) {
      return null
    }
    const blob = await fetched.res.blob()
    const needsCanvasForBump = BUMP_WORLDS.has(name) && !PREBAKED_BUMP_WORLDS.has(name)
    const needsMobileDownscale = isMobile && name === 'EarthClouds' && !fetched.usedMobileVariant

    if (!needsCanvasForBump && !needsMobileDownscale) {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' })
      if (generation !== getCacheGeneration()) {
        bitmap.close?.()
        return null
      }
      const tex = configurePlanetCanvasTexture(
        new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement),
        { srgb: true, flipY: false },
      )
      textureCache.set(name, tex)
      return tex
    }

    const bitmap = await createImageBitmap(blob)
    if (generation !== getCacheGeneration()) {
      bitmap.close?.()
      return null
    }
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
