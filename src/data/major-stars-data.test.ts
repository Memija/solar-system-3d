/// <reference types="node" />

import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { en } from '../i18n/locales/en'
import { MajorStarsData } from './major-stars-data'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(currentDir, '../../public')

describe('MajorStarsData', () => {
  it('defines valid equatorial coordinates, unique names, HTTPS links, and i18n entries', () => {
    expect(MajorStarsData.length).toBeGreaterThan(0)
    const names = new Set<string>()

    for (const star of MajorStarsData) {
      expect(star.name.trim().length).toBeGreaterThan(0)
      expect(names.has(star.name)).toBe(false)
      names.add(star.name)

      expect(star.ra).toBeGreaterThanOrEqual(0)
      expect(star.ra).toBeLessThan(24)
      expect(star.dec).toBeGreaterThanOrEqual(-90)
      expect(star.dec).toBeLessThanOrEqual(90)
      const localized = en.stars[star.name]
      expect(localized, `Missing i18n entry for star '${star.name}'`).toBeDefined()
      expect(localized.name.trim().length).toBeGreaterThan(0)
      expect(localized.description.trim().length).toBeGreaterThan(0)
      star.links?.forEach((link) => {
        expect(link.title.trim().length).toBeGreaterThan(0)
        expect(link.url).toMatch(/^https:\/\//)
      })
    }
  })

  it('references existing non-empty image assets for every major star', () => {
    for (const star of MajorStarsData) {
      const assets = [star.imageUrl, ...(star.images ?? [])].filter((p): p is string => Boolean(p))
      expect(assets.length, `Star '${star.name}' should define image assets`).toBeGreaterThan(0)
      for (const assetPath of assets) {
        const fullPath = path.join(publicDir, assetPath.replace(/^\//, ''))
        expect(fs.existsSync(fullPath), `Missing image "${assetPath}" for ${star.name}`).toBe(true)
        expect(fs.statSync(fullPath).size).toBeGreaterThan(0)
      }
    }
  })
})
