import * as THREE from 'three'

import {
  deriveLuminanceBumpTexture,
  drawCeres,
  drawGenericPlanet,
  drawHaumea,
  drawMakemake,
  drawPluto,
} from './dwarf-planet-textures'
import { applyEarthRoughnessFromImage, drawEarthNightLights } from './earth-city-lights'
import { clearIapetusFieldCache, drawIapetus, drawIapetusBump } from './iapetus-textures'
import {
  drawEarth,
  drawEarthClouds,
  drawMars,
  drawMercury,
  drawMoon,
  drawVenus,
} from './inner-planet-textures'
import { clearMimasFieldCache, drawMimas, drawMimasBump } from './mimas-textures'
import {
  drawCallisto,
  drawEnceladus,
  drawEuropa,
  drawGanymede,
  drawIo,
  drawTitan,
  drawTriton,
} from './moon-textures'
import {
  drawJupiter,
  drawNeptune,
  drawRingTexture,
  drawSaturn,
  drawUranus,
} from './outer-planet-textures'
import {
  BUMP_WORLDS,
  configurePlanetCanvasTexture,
  disposeTextureCache,
  getMaxAnisotropy,
  setMaxAnisotropy,
  setMaxAnisotropyRaw,
  textureCache,
} from './texture-cache'
import type { ProceduralTextureResolver, StaticImageTextureOptions } from './texture-loader'
import {
  ensureDeferredLoaded,
  getOrDeferPlanetSurface,
  loadDeferredTexturesAsync,
  loadStaticImageTexture,
  preloadStaticImageBitmap,
  prewarmTexturesAsync,
} from './texture-loader'
import { isMobileTextureViewport, isSmallViewport } from './texture-noise'

export type { StaticImageTextureOptions }

function drawPlanetSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  name: string,
): void {
  switch (name) {
    case 'Mercury':
      drawMercury(ctx, width, height)
      break
    case 'Venus':
      drawVenus(ctx, width, height)
      break
    case 'Earth':
      drawEarth(ctx, width, height)
      break
    case 'EarthClouds':
      drawEarthClouds(ctx, width, height)
      break
    case 'Moon':
    case 'Phobos':
    case 'Deimos':
      drawMoon(ctx, width, height)
      break
    case 'Mars':
      drawMars(ctx, width, height)
      break
    case 'Jupiter':
      drawJupiter(ctx, width, height)
      break
    case 'Saturn':
      drawSaturn(ctx, width, height)
      break
    case 'Uranus':
      drawUranus(ctx, width, height)
      break
    case 'Neptune':
      drawNeptune(ctx, width, height)
      break
    case 'Pluto':
      drawPluto(ctx, width, height)
      break
    case 'Ceres':
      drawCeres(ctx, width, height)
      break
    case 'Haumea':
      drawHaumea(ctx, width, height)
      break
    case 'Makemake':
      drawMakemake(ctx, width, height)
      break
    case 'Io':
      drawIo(ctx, width, height)
      break
    case 'Europa':
      drawEuropa(ctx, width, height)
      break
    case 'Ganymede':
      drawGanymede(ctx, width, height)
      break
    case 'Callisto':
      drawCallisto(ctx, width, height)
      break
    case 'Titan':
      drawTitan(ctx, width, height)
      break
    case 'Enceladus':
      drawEnceladus(ctx, width, height)
      break
    case 'Triton':
      drawTriton(ctx, width, height)
      break
    case 'Iapetus':
      drawIapetus(ctx, width, height)
      break
    case 'Mimas':
      drawMimas(ctx, width, height)
      break
    default:
      drawGenericPlanet(ctx, width, height, name)
      break
  }
}

/**
 * Procedural Equirectangular 2:1 Planet Texture Generator
 * Generates seamless, scientifically styled surface maps for all Solar System bodies.
 */
export class TextureGenerator {
  private static getResolver(): ProceduralTextureResolver {
    return {
      getPlanetTexture: (name: string) => this.getPlanetTexture(name),
      getPlanetBumpMap: (name: string) => this.getPlanetBumpMap(name),
    }
  }

  public static get maxAnisotropy(): number {
    return getMaxAnisotropy()
  }

  public static set maxAnisotropy(value: number) {
    setMaxAnisotropyRaw(value)
  }

  /**
   * Configure maximum anisotropy based on hardware capabilities
   */
  static setMaxAnisotropy(max: number): void {
    setMaxAnisotropy(max)
  }

  /**
   * Clear and dispose all cached textures to free GPU memory and canvas pixel buffers
   */
  static dispose(): void {
    disposeTextureCache()
    clearMimasFieldCache()
    clearIapetusFieldCache()
  }

  static hasCachedTexture(name: string): boolean {
    return textureCache.has(name)
  }

  static hasBumpMap(name: string): boolean {
    return BUMP_WORLDS.has(name)
  }

  /**
   * Get or create a 2:1 equirectangular texture for a celestial body
   */
  static getPlanetTexture(name: string): THREE.CanvasTexture {
    if (textureCache.has(name)) {
      return textureCache.get(name)!
    }

    const isMobile = isMobileTextureViewport()
    const width = isMobile ? 1024 : 2048
    const height = isMobile ? 512 : 1024
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')

    if (!ctx) {
      return new THREE.CanvasTexture(canvas)
    }

    drawPlanetSurface(ctx, width, height, name)

    const texture = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas), { srgb: true })
    textureCache.set(name, texture)
    return texture
  }

  /**
   * Kick off an off-thread `fetch` + `createImageBitmap` decode ahead of `SceneManager`
   * construction (for example before synchronous WebGL2 context acquisition) so the decoded
   * `ImageBitmap` is already waiting when `loadStaticImageTexture(url)` is later called.
   */
  static preloadStaticImageBitmap(url: string): Promise<ImageBitmap> | null {
    return preloadStaticImageBitmap(url)
  }

  /**
   * Load a static WebP/PNG texture off the main thread via `fetch` + `createImageBitmap`
   * (`imageOrientation: 'flipY'`, `flipY = false`), avoiding synchronous main-thread image
   * decoding and CPU `UNPACK_FLIP_Y_WEBGL` pixel-row flipping during WebGL texture upload.
   * Falls back cleanly to `THREE.TextureLoader` in headless/unit-test environments.
   */
  static loadStaticImageTexture(url: string, options?: StaticImageTextureOptions): THREE.Texture {
    return loadStaticImageTexture(url, options)
  }

  /**
   * Trigger background loading of a deferred moon or dwarf planet surface map on demand
   * (e.g. when the camera approaches its planetary system or focuses on the body).
   */
  static ensureDeferredLoaded(name: string, onLoaded?: (name: string) => void): void {
    ensureDeferredLoaded(name, this.getResolver(), onLoaded)
  }

  /**
   * Create a tiny 64x32 placeholder surface texture (plus 16x8 neutral bump map if applicable)
   * for non-boot moons & outer dwarf planets, and queue the material for background loading
   * after the main scene finishes booting. In test environments without `createImageBitmap`,
   * falls back synchronously to `getPlanetTexture`.
   */
  static getOrDeferPlanetSurface(
    name: string,
    baseColorHex: number,
    onCreateMaterial: (
      map: THREE.CanvasTexture,
      bumpMap: THREE.CanvasTexture | null,
    ) => THREE.MeshStandardMaterial,
  ): THREE.MeshStandardMaterial {
    return getOrDeferPlanetSurface(name, baseColorHex, onCreateMaterial, this.getResolver())
  }

  /**
   * Asynchronously load all deferred moon/dwarf textures in the background after boot and swap
   * them onto their materials without triggering shader recompilation.
   */
  static async loadDeferredTexturesAsync(onEachLoaded?: (name: string) => void): Promise<void> {
    return loadDeferredTexturesAsync(this.getResolver(), onEachLoaded)
  }

  /**
   * Asynchronously prewarm procedural textures across animation frames so boot UI never freezes.
   * Prefers pre-baked WebP assets under `public/textures/planets/`, falling back to IndexedDB
   * or procedural synthesis when unavailable.
   */
  static async prewarmTexturesAsync(
    names: string[],
    onProgress?: (done: number, total: number, name: string) => void,
  ): Promise<void> {
    return prewarmTexturesAsync(names, this.getResolver(), onProgress)
  }

  /**
   * Get or create a 2:1 equirectangular roughness map (e.g. for Earth ocean specular reflection).
   * Updated in-place via `updateEarthRoughnessFromImage` once CelestialBody loads `earth_equirectangular.webp`,
   * avoiding any duplicate network fetch.
   */
  static getPlanetRoughnessMap(name: string): THREE.CanvasTexture {
    const key = `${name}_Roughness`
    if (textureCache.has(key)) {
      return textureCache.get(key)!
    }

    const width = 1024
    const height = 512
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.ClampToEdgeWrapping
    texture.needsUpdate = true
    textureCache.set(key, texture)

    if (ctx) {
      ctx.fillStyle = '#cccccc'
      ctx.fillRect(0, 0, width, height)
    }

    return texture
  }

  /**
   * Derive Earth ocean/ice/land roughness map directly from an already-loaded image element,
   * eliminating duplicate image downloads.
   */
  static updateEarthRoughnessFromImage(img: CanvasImageSource, isFlippedY = false): void {
    const texture = this.getPlanetRoughnessMap('Earth')
    applyEarthRoughnessFromImage(texture, img, isFlippedY)
  }

  /**
   * Derive a grayscale relief bump map for rocky and icy cratered worlds so craters, ridges,
   * and canyons cast realistic 3D relief along the solar terminator.
   */
  static getPlanetBumpMap(name: string): THREE.CanvasTexture | null {
    if (!BUMP_WORLDS.has(name)) {
      return null
    }
    const key = `${name}_Bump`
    if (textureCache.has(key)) {
      return textureCache.get(key)!
    }

    if (name === 'Mimas' || name === 'Iapetus') {
      const isMobile = isSmallViewport()
      const width = isMobile ? 1024 : 2048
      const height = isMobile ? 512 : 1024
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return null
      }
      if (name === 'Mimas') {
        drawMimasBump(ctx, width, height)
      } else {
        drawIapetusBump(ctx, width, height)
      }
      const bumpTex = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas))
      textureCache.set(key, bumpTex)
      return bumpTex
    }

    const baseTexture = this.getPlanetTexture(name)
    const srcCanvas = baseTexture.image as HTMLCanvasElement | undefined
    if (!srcCanvas || typeof srcCanvas.getContext !== 'function') {
      return null
    }

    const bumpTex = deriveLuminanceBumpTexture(srcCanvas)
    if (!bumpTex) {
      return null
    }
    textureCache.set(key, bumpTex)
    return bumpTex
  }

  /**
   * Generate and cache a 2:1 equirectangular human settlement night-lights intensity texture.
   * Combined in Earth's fragment shader with the 2048x1024 land/coastline roughness mask so
   * city clusters follow exact continental shorelines without extra network assets or GPU readbacks.
   */
  static getEarthNightLightsMap(): THREE.CanvasTexture {
    const key = 'Earth_NightLights'
    if (textureCache.has(key)) {
      return textureCache.get(key)!
    }

    const isMobile = isSmallViewport()
    const w = isMobile ? 512 : 1024
    const h = isMobile ? 256 : 512
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')

    if (ctx) {
      drawEarthNightLights(ctx, w, h)
    }

    const texture = configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas))
    textureCache.set(key, texture)
    return texture
  }

  /**
   * Radial ring texture generator (Cassini division, A/B/C rings, Encke gap)
   * Uses 1024x4 resolution with full trilinear mipmaps + anisotropic filtering so grazing-angle
   * ring planes never shimmer or alias.
   */
  static getRingTexture(name: string): THREE.CanvasTexture {
    const key = `${name}_Rings`
    if (textureCache.has(key)) {
      return textureCache.get(key)!
    }

    const width = 1024
    const height = 4
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.ClampToEdgeWrapping
    texture.wrapT = THREE.ClampToEdgeWrapping
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = getMaxAnisotropy()
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.generateMipmaps = true
    texture.needsUpdate = true
    textureCache.set(key, texture)

    if (ctx) {
      drawRingTexture(ctx, width, height, name)
    }

    return texture
  }
}
