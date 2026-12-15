/// <reference types="node" />

import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { en } from '../i18n/locales/en'
import { MajorConstellations } from './constellation-data'
import { CometDataList, SolarSystemData, SpacecraftDataList } from './solar-system-data'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(currentDir, '../../public')

function verifyAssetExists(assetPath: string, context: string) {
  const cleanPath = assetPath.replace(/^\//, '')
  const fullPath = path.join(publicDir, cleanPath)
  const exists = fs.existsSync(fullPath)
  expect(exists, `Asset "${cleanPath}" for ${context} should exist at ${fullPath}`).toBe(true)
  if (exists) {
    const stat = fs.statSync(fullPath)
    expect(stat.size, `Asset "${cleanPath}" for ${context} should not be empty`).toBeGreaterThan(0)
  }
}

describe('SolarSystemData', () => {
  it('should have spacecraft data', () => {
    expect(SpacecraftDataList.length).toBeGreaterThan(0)
    expect(SpacecraftDataList[0].name).toBeDefined()
  })

  it('should have comet data', () => {
    expect(CometDataList.length).toBeGreaterThan(0)
    expect(CometDataList[0].name).toBeDefined()
  })

  it('should have solar system data with Sun as the central body', () => {
    expect(SolarSystemData.length).toBeGreaterThan(0)
    const sun = SolarSystemData.find((b) => b.name === 'Sun')
    expect(sun).toBeDefined()
    expect(sun!.imageUrl).toBeDefined()
    expect(sun!.images).toBeDefined()
    expect(sun!.images!.length).toBe(3)

    // Verify Sun's images all exist and have non-zero file size
    verifyAssetExists(sun!.imageUrl!, 'Sun primary imageUrl')
    sun!.images!.forEach((img, idx) => {
      verifyAssetExists(img, `Sun image [${idx}]`)
    })
  })

  it('should have all valid images for Uranus', () => {
    const uranus = SolarSystemData.find((b) => b.name === 'Uranus')
    expect(uranus).toBeDefined()
    expect(uranus!.imageUrl).toBeDefined()
    verifyAssetExists(uranus!.imageUrl!, 'Uranus primary imageUrl')
    uranus!.images?.forEach((img, idx) => {
      verifyAssetExists(img, `Uranus image [${idx}]`)
    })
  })

  it('should have existing images and textures for all celestial bodies and moons', () => {
    SolarSystemData.forEach((body) => {
      if (body.imageUrl) {
        verifyAssetExists(body.imageUrl, `${body.name} imageUrl`)
      }
      if (body.images) {
        body.images.forEach((img, idx) => {
          verifyAssetExists(img, `${body.name} image [${idx}]`)
        })
      }
      if (body.texture) {
        verifyAssetExists(body.texture, `${body.name} texture`)
      }

      if ('moons' in body && body.moons) {
        body.moons.forEach((moon) => {
          if (moon.imageUrl) {
            verifyAssetExists(moon.imageUrl, `${body.name} Moon ${moon.name} imageUrl`)
          }
          if (moon.images) {
            moon.images.forEach((img, idx) => {
              verifyAssetExists(img, `${body.name} Moon ${moon.name} image [${idx}]`)
            })
          }
          if (moon.texture) {
            verifyAssetExists(moon.texture, `${body.name} Moon ${moon.name} texture`)
          }
        })
      }
    })
  })

  it('should ensure all moons have orbits strictly outside their parent body radius and rings', () => {
    SolarSystemData.forEach((body) => {
      if ('moons' in body && body.moons) {
        const maxRingRadius =
          'rings' in body && body.rings ? Math.max(...body.rings.map((r) => r.outerRadius)) : 0
        const minAllowedDistance = Math.max(body.radius, maxRingRadius)

        body.moons.forEach((moon) => {
          expect(
            moon.distance,
            `${moon.name} orbital distance (${moon.distance}) should be greater than ${body.name} clearance limit (${minAllowedDistance})`,
          ).toBeGreaterThan(minAllowedDistance)
        })
      }
    })
  })

  it('should have existing images for all spacecraft', () => {
    SpacecraftDataList.forEach((craft) => {
      if (craft.imageUrl) {
        verifyAssetExists(craft.imageUrl, `Spacecraft ${craft.name} imageUrl`)
      }
      if (craft.images) {
        craft.images.forEach((img, idx) => {
          verifyAssetExists(img, `Spacecraft ${craft.name} image [${idx}]`)
        })
      }
    })
  })

  it('should have existing images for all comets', () => {
    CometDataList.forEach((comet) => {
      if (comet.imageUrl) {
        verifyAssetExists(comet.imageUrl, `Comet ${comet.name} imageUrl`)
      }
      if (comet.images) {
        comet.images.forEach((img, idx) => {
          verifyAssetExists(img, `Comet ${comet.name} image [${idx}]`)
        })
      }
    })
  })

  it('should have existing images for all major constellations', () => {
    MajorConstellations.forEach((constellation) => {
      if (constellation.imageUrl) {
        verifyAssetExists(constellation.imageUrl, `Constellation ${constellation.name} imageUrl`)
      }
      if (constellation.images) {
        constellation.images.forEach((img, idx) => {
          verifyAssetExists(img, `Constellation ${constellation.name} image [${idx}]`)
        })
      }
    })
  })

  it('should define valid orbital bounds, dates, unique names, and HTTPS links across catalogs', () => {
    const bodyNames = new Set<string>()
    for (const body of SolarSystemData) {
      expect(bodyNames.has(body.name), `Duplicate body name: ${body.name}`).toBe(false)
      bodyNames.add(body.name)
      expect(body.radius).toBeGreaterThan(0)
      expect(body.eccentricity).toBeGreaterThanOrEqual(0)
      expect(body.eccentricity).toBeLessThan(1)
      if (body.name !== 'Sun') {
        expect(body.distanceAU).toBeGreaterThan(0)
        expect(body.period).toBeGreaterThan(0)
      }
      body.links?.forEach((link) => {
        expect(link.url).toMatch(/^https:\/\//)
      })
      body.moons?.forEach((moon) => {
        expect(moon.radius).toBeGreaterThan(0)
        expect(moon.period).toBeGreaterThan(0)
        expect(moon.eccentricity).toBeGreaterThanOrEqual(0)
        expect(moon.eccentricity).toBeLessThan(1)
      })
    }

    const cometNames = new Set<string>()
    for (const comet of CometDataList) {
      expect(cometNames.has(comet.name)).toBe(false)
      cometNames.add(comet.name)
      expect(comet.eccentricity).toBeGreaterThanOrEqual(0)
      expect(comet.eccentricity).toBeLessThan(1)
      expect(comet.period).toBeGreaterThan(0)
      comet.links?.forEach((link) => {
        expect(link.url).toMatch(/^https:\/\//)
      })
    }

    const spacecraftNames = new Set<string>()
    for (const craft of SpacecraftDataList) {
      expect(spacecraftNames.has(craft.name)).toBe(false)
      spacecraftNames.add(craft.name)
      expect(craft.launchDate).toBeDefined()
      expect(Number.isFinite(Date.parse(craft.launchDate!))).toBe(true)
      if (craft.endDate) {
        expect(Date.parse(craft.endDate)).toBeGreaterThan(Date.parse(craft.launchDate!))
      }
      craft.links?.forEach((link) => {
        expect(link.url).toMatch(/^https:\/\//)
      })
    }
  })

  it('should provide localized English names and descriptions in i18n for every catalog item', () => {
    for (const body of SolarSystemData) {
      expect(
        en.bodies[body.name]?.name.trim().length,
        `Missing en.bodies.${body.name}`,
      ).toBeGreaterThan(0)
      expect(en.bodies[body.name]?.description.trim().length).toBeGreaterThan(0)
      for (const moon of body.moons ?? []) {
        expect(
          en.bodies[moon.name]?.name.trim().length,
          `Missing en.bodies.${moon.name}`,
        ).toBeGreaterThan(0)
        expect(en.bodies[moon.name]?.description.trim().length).toBeGreaterThan(0)
      }
    }
    for (const comet of CometDataList) {
      expect(
        en.comets[comet.name]?.name.trim().length,
        `Missing en.comets.${comet.name}`,
      ).toBeGreaterThan(0)
      expect(en.comets[comet.name]?.description.trim().length).toBeGreaterThan(0)
    }
    for (const craft of SpacecraftDataList) {
      expect(
        en.spacecraft[craft.name]?.name.trim().length,
        `Missing en.spacecraft.${craft.name}`,
      ).toBeGreaterThan(0)
      expect(en.spacecraft[craft.name]?.description.trim().length).toBeGreaterThan(0)
    }
  })
})
