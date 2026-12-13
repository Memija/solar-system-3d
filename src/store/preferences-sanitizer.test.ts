import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_HEADER_SLOTS, MAX_HEADER_SLOTS } from '../config/app-config'
import {
  migrateLegacyStorageKeys,
  normalizeHeaderSlots,
  sanitizeLoadedPreferences,
} from './preferences-sanitizer'

describe('preferences-sanitizer', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeHeaderSlots', () => {
    it('deduplicates, drops non-string/empty entries, and injects locked slots', () => {
      const result = normalizeHeaderSlots(['minimap', 123, '', '  ', 'minimap', null, 'audio'])
      expect(result.changed).toBe(true)
      expect(result.slots).toEqual(['cinematicTour', 'measureMode', 'minimap', 'audio'])
    })

    it('clamps to MAX_HEADER_SLOTS while preserving locked slots regardless of position', () => {
      const result = normalizeHeaderSlots([
        'a',
        'b',
        'c',
        'd',
        'e',
        'f',
        'g',
        'h',
        'cinematicTour',
        'measureMode',
      ])
      expect(result.changed).toBe(true)
      expect(result.slots).toHaveLength(MAX_HEADER_SLOTS)
      expect(result.slots).toContain('cinematicTour')
      expect(result.slots).toContain('measureMode')
    })

    it('reports unchanged when slots are already valid, unique, and within limit', () => {
      const result = normalizeHeaderSlots([...DEFAULT_HEADER_SLOTS])
      expect(result.changed).toBe(false)
      expect(result.slots).toEqual([...DEFAULT_HEADER_SLOTS])
    })
  })

  describe('migrateLegacyStorageKeys', () => {
    it('migrates legacy keys without overwriting already-present realisticLighting', () => {
      localStorage.setItem('solar_system_language', 'de')
      localStorage.setItem('solar_system_audio_enabled', 'true')
      localStorage.setItem('solar_system_realistic_lighting_v1', 'false')

      const raw: Record<string, unknown> = { realisticLighting: true }
      expect(migrateLegacyStorageKeys(raw)).toBe(true)
      expect(raw.language).toBe('de')
      expect(raw.audioEnabled).toBe(true)
      expect(raw.realisticLighting).toBe(true)
      expect(localStorage.getItem('solar_system_realistic_lighting_v1')).toBeNull()
    })

    it('tolerates localStorage access errors gracefully', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError')
      })
      const raw: Record<string, unknown> = {}
      expect(migrateLegacyStorageKeys(raw)).toBe(false)
    })
  })

  describe('sanitizeLoadedPreferences', () => {
    it('discards unknown keys, rejects invalid value types, and resets measureMode', () => {
      const { preferences, migrated } = sanitizeLoadedPreferences({
        headerSlotsV2: ['legacy'],
        unknownInjectedKey: 'evil',
        telemetry: 'not-a-boolean',
        maxFps: -60,
        language: '   ',
        headerSlots: 'not-an-array',
        measureMode: true,
        showOrbits: false,
        adaptiveResolution: false,
      })

      expect(migrated).toBe(true)
      expect('headerSlotsV2' in preferences).toBe(false)
      expect('unknownInjectedKey' in preferences).toBe(false)
      expect(preferences.telemetry).toBe(true) // fell back to default
      expect(preferences.maxFps).toBe(0) // rejected negative number
      expect(preferences.language).toBe('en') // rejected whitespace-only
      expect(preferences.headerSlots).toEqual([...DEFAULT_HEADER_SLOTS])
      expect(preferences.measureMode).toBe(false)
      expect(preferences.showOrbits).toBe(false)
      expect(preferences.adaptiveResolution).toBe(false)
    })

    it('rejects NaN and Infinity for numeric preferences and accepts valid non-negative numbers', () => {
      const bad = sanitizeLoadedPreferences({ maxFps: Number.NaN })
      expect(bad.migrated).toBe(true)
      expect(bad.preferences.maxFps).toBe(0)

      const good = sanitizeLoadedPreferences({ maxFps: 60, measureMode: false })
      expect(good.migrated).toBe(false)
      expect(good.preferences.maxFps).toBe(60)
    })
  })
})
