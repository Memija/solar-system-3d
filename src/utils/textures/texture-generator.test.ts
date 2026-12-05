import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { TextureGenerator } from './texture-generator'

describe('TextureGenerator', () => {
  afterEach(() => {
    TextureGenerator.dispose()
  })

  it('generates and caches procedural textures across inner, outer, moon, and dwarf worlds', () => {
    const origWidth = window.innerWidth
    try {
      // Exercise desktop resolution on a representative world
      Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true })
      const desktopEarth = TextureGenerator.getPlanetTexture('Earth')
      expect(desktopEarth).toBeInstanceOf(THREE.Texture)
      TextureGenerator.dispose()

      // Exercise all 24 world generators at mobile 512x256 resolution to keep CI fast
      Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
      const worlds = [
        'Mercury',
        'Venus',
        'Earth',
        'EarthClouds',
        'Moon',
        'Mars',
        'Jupiter',
        'Saturn',
        'Uranus',
        'Neptune',
        'Io',
        'Europa',
        'Ganymede',
        'Callisto',
        'Titan',
        'Enceladus',
        'Triton',
        'Iapetus',
        'Mimas',
        'Pluto',
        'Ceres',
        'Haumea',
        'Makemake',
        'UnknownWorld',
      ]

      for (const world of worlds) {
        const tex = TextureGenerator.getPlanetTexture(world)
        expect(tex).toBeInstanceOf(THREE.Texture)
        expect(TextureGenerator.hasCachedTexture(world)).toBe(true)
      }

      // Subsequent call returns cached instance
      const cachedMars = TextureGenerator.getPlanetTexture('Mars')
      expect(cachedMars).toBe(TextureGenerator.getPlanetTexture('Mars'))
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origWidth, configurable: true })
    }
  })

  it('generates bump maps, ring textures, roughness maps, and Earth night lights', () => {
    expect(TextureGenerator.hasBumpMap('Mars')).toBe(true)
    expect(TextureGenerator.hasBumpMap('Jupiter')).toBe(false)

    const iapetusBump = TextureGenerator.getPlanetBumpMap('Iapetus')
    const mimasBump = TextureGenerator.getPlanetBumpMap('Mimas')
    const marsBump = TextureGenerator.getPlanetBumpMap('Mars')
    const saturnRing = TextureGenerator.getRingTexture('Saturn')
    const uranusRing = TextureGenerator.getRingTexture('Uranus')
    const earthRoughness = TextureGenerator.getPlanetRoughnessMap('Earth')
    const earthLights = TextureGenerator.getEarthNightLightsMap()

    expect(iapetusBump).toBeInstanceOf(THREE.Texture)
    expect(mimasBump).toBeInstanceOf(THREE.Texture)
    expect(marsBump).toBeInstanceOf(THREE.Texture)
    expect(saturnRing).toBeInstanceOf(THREE.Texture)
    expect(uranusRing).toBeInstanceOf(THREE.Texture)
    expect(earthRoughness).toBeInstanceOf(THREE.Texture)
    expect(earthLights).toBeInstanceOf(THREE.Texture)
  })

  it('updates maxAnisotropy and clears cache on dispose', () => {
    TextureGenerator.setMaxAnisotropy(8)
    expect(TextureGenerator.maxAnisotropy).toBe(8)

    const tex = TextureGenerator.getPlanetTexture('Venus')
    expect(tex.anisotropy).toBe(8)

    TextureGenerator.dispose()
    expect(TextureGenerator.hasCachedTexture('Venus')).toBe(false)
  })
})
