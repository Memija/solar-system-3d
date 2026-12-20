import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CelestialBodyData, MoonData } from '../../../../types'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import { disposeSharedCelestialGeometries } from '../geometry/CelestialGeometry'
import {
  createAtmosphereMesh,
  createBodyMaterial,
  createEarthAuroraRig,
  createEarthCloudMesh,
  createPrimaryBodyMesh,
  createRingMesh,
  createSolarCoronaMesh,
} from './CelestialMaterials'

vi.mock('../../../../utils/rendering/sun-shader', () => ({
  vertexShader: 'sunVert',
  fragmentShader: 'sunFrag',
}))

describe('CelestialMaterials', () => {
  afterEach(() => {
    disposeSharedCelestialGeometries()
    vi.restoreAllMocks()
  })

  it('creates materials for Sun, Earth, Moon, gas giants, cratered ice moons, and fallback loaders', () => {
    const sunRes = createBodyMaterial({
      name: 'Sun',
      radius: 25,
      color: 0xffaa00,
    } as CelestialBodyData)
    expect(sunRes.shaderMaterial).toBe(sunRes.material)
    sunRes.material.dispose()

    // Earth with static image loader vs TextureLoader fallback
    const earthRes = createBodyMaterial({
      name: 'Earth',
      radius: 1,
      color: 0x0000ff,
    } as CelestialBodyData)
    expect(earthRes.material).toBeInstanceOf(THREE.MeshStandardMaterial)
    earthRes.material.dispose()

    const origStaticLoader = TextureGenerator.loadStaticImageTexture
    const origDefer = TextureGenerator.getOrDeferPlanetSurface
    const origCreateBitmap = globalThis.createImageBitmap
    try {
      ;(
        TextureGenerator as unknown as { loadStaticImageTexture?: unknown }
      ).loadStaticImageTexture = undefined
      vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
        const tex = new THREE.Texture(document.createElement('img'))
        onLoad?.(tex)
        return tex
      })
      const earthFallback = createBodyMaterial({
        name: 'Earth',
        radius: 1,
        color: 0x0000ff,
      } as CelestialBodyData)
      expect(earthFallback.material).toBeInstanceOf(THREE.MeshStandardMaterial)
      earthFallback.material.dispose()

      // Moon with TextureLoader fallback (when createImageBitmap is absent)
      ;(globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap = undefined
      const moonFallback = createBodyMaterial({
        name: 'Moon',
        radius: 0.27,
        color: 0x888888,
      } as MoonData)
      expect(moonFallback.material).toBeInstanceOf(THREE.MeshStandardMaterial)
      moonFallback.material.dispose()

      // Moon with deferred createImageBitmap path
      ;(globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap = vi.fn()
      const moonDeferred = createBodyMaterial({
        name: 'Moon',
        radius: 0.27,
        color: 0x888888,
      } as MoonData)
      expect(moonDeferred.material).toBeInstanceOf(THREE.MeshStandardMaterial)
      moonDeferred.material.dispose()

      // Standard bodies without deferred helper fall back to getPlanetTexture/getPlanetBumpMap
      ;(
        TextureGenerator as unknown as { getOrDeferPlanetSurface?: unknown }
      ).getOrDeferPlanetSurface = undefined
      vi.spyOn(TextureGenerator, 'getPlanetTexture').mockReturnValue(
        new THREE.CanvasTexture(document.createElement('canvas')),
      )
      vi.spyOn(TextureGenerator, 'getPlanetBumpMap').mockReturnValue(
        new THREE.CanvasTexture(document.createElement('canvas')),
      )

      const jupiterMat = createBodyMaterial({
        name: 'Jupiter',
        radius: 11,
        color: 0xddbb88,
      } as CelestialBodyData).material as THREE.MeshStandardMaterial
      expect(jupiterMat.metalness).toBe(0)
      expect(jupiterMat.roughness).toBe(0.95)
      jupiterMat.dispose()

      const mimasMat = createBodyMaterial({
        name: 'Mimas',
        radius: 0.2,
        color: 0xcccccc,
      } as MoonData).material as THREE.MeshStandardMaterial
      expect(mimasMat.bumpScale).toBe(6.5)
      mimasMat.dispose()

      const iapetusMat = createBodyMaterial({
        name: 'Iapetus',
        radius: 0.25,
        color: 0xaaaaaa,
      } as MoonData).material as THREE.MeshStandardMaterial
      expect(iapetusMat.bumpScale).toBe(6.0)
      iapetusMat.dispose()

      // Cloud mesh fallback when getOrDeferPlanetSurface is absent
      const cloudFallback = createEarthCloudMesh(1)
      expect(cloudFallback.receiveShadow).toBe(true)
      cloudFallback.geometry.dispose()
      ;(cloudFallback.material as THREE.Material).dispose()
    } finally {
      TextureGenerator.loadStaticImageTexture = origStaticLoader
      TextureGenerator.getOrDeferPlanetSurface = origDefer
      globalThis.createImageBitmap = origCreateBitmap
    }
  })

  it('builds primary meshes, solar corona, atmospheres, clouds, auroras, and rings cleanly', () => {
    const sunMeshRes = createPrimaryBodyMesh(
      { name: 'Sun', radius: 25, color: 0xffaa00 } as CelestialBodyData,
      false,
    )
    expect(sunMeshRes.mesh.castShadow).toBe(false)
    sunMeshRes.lowGeometry.dispose()
    ;(sunMeshRes.mesh.material as THREE.Material).dispose()

    const corona = createSolarCoronaMesh(25)
    expect(corona.matrixAutoUpdate).toBe(false)
    corona.geometry.dispose()
    ;(corona.material as THREE.Material).dispose()

    expect(createAtmosphereMesh('Mercury', 0.4)).toBeUndefined()
    const titanAtmo = createAtmosphereMesh('Titan', 0.4)
    expect(titanAtmo).toBeDefined()
    ;(titanAtmo!.material as THREE.Material).dispose()

    const clouds = createEarthCloudMesh(1)
    expect(clouds.receiveShadow).toBe(true)
    clouds.geometry.dispose()
    ;(clouds.material as THREE.Material).dispose()

    const aurora = createEarthAuroraRig(1)
    expect(aurora.north.position.y).toBeCloseTo(0.96, 4)
    expect(aurora.south.position.y).toBeCloseTo(-0.96, 4)
    aurora.north.geometry.dispose()
    aurora.south.geometry.dispose()
    aurora.material.dispose()

    expect(createRingMesh({ name: 'Earth', radius: 1 } as CelestialBodyData)).toBeNull()
    expect(
      createRingMesh({ name: 'Earth', radius: 1, rings: [] } as unknown as CelestialBodyData),
    ).toBeNull()
    const saturnRings = createRingMesh({
      name: 'Saturn',
      radius: 9,
      rings: [{ innerRadius: 11, outerRadius: 20, color: 0xffffff, opacity: 0.8 }],
    } as CelestialBodyData)
    expect(saturnRings).not.toBeNull()
    expect(saturnRings!.castShadow).toBe(false)
    expect(saturnRings!.receiveShadow).toBe(true)
    saturnRings!.geometry.dispose()
    ;(saturnRings!.material as THREE.Material).dispose()
  })
})
