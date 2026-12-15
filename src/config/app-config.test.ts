import { describe, expect, it } from 'vitest'

import { AVAILABLE_HEADER_SLOTS } from '../data/header-slots-data'
import { SolarSystemData } from '../data/planets-data'
import { isSupportedLanguage } from '../i18n'
import { sanitizeLoadedPreferences } from '../store/preferences-sanitizer'
import {
  APP_STORAGE_KEY,
  DEFAULT_HEADER_SLOTS,
  DEFAULT_PREFERENCES,
  LEGACY_LANGUAGE_STORAGE_KEY,
  LOCKED_HEADER_SLOTS,
  MAX_HEADER_SLOTS,
  PREWARM_WORLD_TEXTURES,
} from './app-config'
import * as configBarrel from './index'

describe('app-config', () => {
  it('defines canonical storage keys and re-exports every constant from index.ts', () => {
    expect(APP_STORAGE_KEY).toBe('solar-system-3d')
    expect(LEGACY_LANGUAGE_STORAGE_KEY).toBe('solar_system_language')

    expect(configBarrel.APP_STORAGE_KEY).toBe(APP_STORAGE_KEY)
    expect(configBarrel.LEGACY_LANGUAGE_STORAGE_KEY).toBe(LEGACY_LANGUAGE_STORAGE_KEY)
    expect(configBarrel.MAX_HEADER_SLOTS).toBe(MAX_HEADER_SLOTS)
    expect(configBarrel.LOCKED_HEADER_SLOTS).toBe(LOCKED_HEADER_SLOTS)
    expect(configBarrel.DEFAULT_HEADER_SLOTS).toBe(DEFAULT_HEADER_SLOTS)
    expect(configBarrel.DEFAULT_PREFERENCES).toBe(DEFAULT_PREFERENCES)
    expect(configBarrel.PREWARM_WORLD_TEXTURES).toBe(PREWARM_WORLD_TEXTURES)
  })

  it('keeps LOCKED_HEADER_SLOTS and DEFAULT_HEADER_SLOTS in sync with AVAILABLE_HEADER_SLOTS', () => {
    const slotIds = new Set(AVAILABLE_HEADER_SLOTS.map((slot) => slot.id))
    const lockedInData = AVAILABLE_HEADER_SLOTS.filter((slot) => slot.locked).map((slot) => slot.id)

    expect(LOCKED_HEADER_SLOTS).toEqual(lockedInData)
    expect(Object.isFrozen(LOCKED_HEADER_SLOTS)).toBe(true)

    expect(DEFAULT_HEADER_SLOTS.length).toBeLessThanOrEqual(MAX_HEADER_SLOTS)
    expect(new Set(DEFAULT_HEADER_SLOTS).size).toBe(DEFAULT_HEADER_SLOTS.length)
    expect(Object.isFrozen(DEFAULT_HEADER_SLOTS)).toBe(true)

    for (const id of DEFAULT_HEADER_SLOTS) {
      expect(slotIds.has(id), `Unknown default header slot '${id}'`).toBe(true)
    }
    for (const lockedId of LOCKED_HEADER_SLOTS) {
      expect(DEFAULT_HEADER_SLOTS).toContain(lockedId)
    }
  })

  it('defines frozen, sanitizer-clean DEFAULT_PREFERENCES', () => {
    expect(Object.isFrozen(DEFAULT_PREFERENCES)).toBe(true)
    expect(Object.isFrozen(DEFAULT_PREFERENCES.headerSlots)).toBe(true)
    expect(isSupportedLanguage(DEFAULT_PREFERENCES.language)).toBe(true)
    expect(DEFAULT_PREFERENCES.headerSlots).toEqual(DEFAULT_HEADER_SLOTS)
    expect(DEFAULT_PREFERENCES.maxFps).toBeGreaterThanOrEqual(0)

    const { preferences, migrated } = sanitizeLoadedPreferences({
      ...DEFAULT_PREFERENCES,
      headerSlots: [...DEFAULT_PREFERENCES.headerSlots],
    })
    expect(migrated).toBe(false)
    expect(preferences).toEqual(DEFAULT_PREFERENCES)
  })

  it('references valid, unique SolarSystemData worlds in PREWARM_WORLD_TEXTURES', () => {
    const bodyNames = new Set(SolarSystemData.map((body) => body.name))

    expect(Object.isFrozen(PREWARM_WORLD_TEXTURES)).toBe(true)
    expect(PREWARM_WORLD_TEXTURES.length).toBeGreaterThan(0)
    expect(new Set(PREWARM_WORLD_TEXTURES).size).toBe(PREWARM_WORLD_TEXTURES.length)

    for (const world of PREWARM_WORLD_TEXTURES) {
      expect(bodyNames.has(world), `Unknown prewarm planet '${world}'`).toBe(true)
    }
  })
})
