import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TextureGenerator } from '../textures/texture-generator'
import { buildStarfield } from './starfield-builder'

describe('starfield-builder', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('builds desktop and mobile starfields, updates twinkle time only on positive deltas, and closes skybox ImageBitmap on dispose', () => {
    const closeSpy = vi.fn()
    const fakeTex = new THREE.Texture()
    fakeTex.image = { close: closeSpy }
    vi.spyOn(TextureGenerator, 'loadStaticImageTexture').mockReturnValue(fakeTex)

    const scene = new THREE.Scene()
    const desktop = buildStarfield(scene, undefined, false)
    expect(desktop.starPoints.geometry.getAttribute('position').count).toBe(3200)
    expect(desktop.starMeshes.length).toBeGreaterThan(0)
    expect(scene.children).toContain(desktop.skybox)
    expect(scene.children).toContain(desktop.starPoints)

    const mat = desktop.starPoints.material as THREE.ShaderMaterial
    desktop.update(0)
    desktop.update(-1)
    expect(mat.uniforms.time.value).toBe(0)
    desktop.update(0.75)
    expect(mat.uniforms.time.value).toBeCloseTo(0.75, 5)

    desktop.dispose()
    expect(closeSpy).toHaveBeenCalledTimes(1)
    expect(scene.children).not.toContain(desktop.skybox)
    expect(scene.children).not.toContain(desktop.starPoints)
    expect(desktop.starMeshes.length).toBe(0)

    const mobile = buildStarfield(scene, undefined, true)
    expect(mobile.starPoints.geometry.getAttribute('position').count).toBe(1800)
    mobile.dispose()
  })

  it('falls back to THREE.TextureLoader when TextureGenerator.loadStaticImageTexture is unavailable', () => {
    const origLoader = TextureGenerator.loadStaticImageTexture
    const fallbackTex = new THREE.Texture<HTMLImageElement>()
    const loadSpy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(fallbackTex)

    try {
      ;(
        TextureGenerator as unknown as {
          loadStaticImageTexture?: typeof TextureGenerator.loadStaticImageTexture
        }
      ).loadStaticImageTexture = undefined

      const scene = new THREE.Scene()
      const handle = buildStarfield(scene)
      expect(loadSpy).toHaveBeenCalledTimes(1)
      expect((handle.skybox.material as THREE.MeshBasicMaterial).map).toBe(fallbackTex)
      expect(fallbackTex.colorSpace).toBe(THREE.SRGBColorSpace)
      expect(fallbackTex.generateMipmaps).toBe(false)
      handle.dispose()
    } finally {
      TextureGenerator.loadStaticImageTexture = origLoader
    }
  })
})
