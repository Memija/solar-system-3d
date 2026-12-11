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

export const textureCache: Map<string, THREE.CanvasTexture> = new Map()
export let deferredQueue: DeferredTextureEntry[] = []
export const loadingDeferred: Set<string> = new Set()
export const staticBitmapPromises: Map<string, Promise<ImageBitmap>> = new Map()

const cacheDisposers: Set<() => void> = new Set()

let maxAnisotropyValue = 16
let cacheGenerationValue = 0
let sharedPlaceholderMap: THREE.CanvasTexture | null = null
let sharedTransparentPlaceholderMap: THREE.CanvasTexture | null = null
let sharedPlaceholderBump: THREE.CanvasTexture | null = null

export function registerCacheDisposer(disposer: () => void): void {
  cacheDisposers.add(disposer)
}

export function getCacheGeneration(): number {
  return cacheGenerationValue
}

export function getMaxAnisotropy(): number {
  return maxAnisotropyValue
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

function disposeTextureAndBitmap(texture: THREE.CanvasTexture): void {
  const image = texture.image as { close?: () => void } | undefined
  if (image && typeof image.close === 'function') {
    image.close()
  }
  texture.dispose()
}

function disposeSharedPlaceholders(): void {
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
}

export function disposeTextureCache(): void {
  cacheGenerationValue++

  deferredQueue.forEach((item) => {
    if (!textureCache.has(item.name)) {
      if (!item.placeholderMap.userData?.shared) {
        disposeTextureAndBitmap(item.placeholderMap)
      }
      if (item.placeholderBump && !item.placeholderBump.userData?.shared) {
        disposeTextureAndBitmap(item.placeholderBump)
      }
    }
  })
  deferredQueue = []
  loadingDeferred.clear()

  staticBitmapPromises.forEach((promise) => {
    void promise.then(
      (bitmap) => bitmap?.close?.(),
      () => {},
    )
  })
  staticBitmapPromises.clear()

  cacheDisposers.forEach((dispose) => dispose())
  disposeSharedPlaceholders()

  textureCache.forEach((texture) => {
    disposeTextureAndBitmap(texture)
  })
  textureCache.clear()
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
