import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_STORAGE_KEY } from '../config/app-config'
import { AVAILABLE_LOCALES } from './locale-meta'
import {
  detectNotFoundLanguage,
  getNotFoundLocaleMeta,
  isSupportedNotFoundLanguage,
  NOT_FOUND_LOCALES,
  NOT_FOUND_TRANSLATIONS,
  persistNotFoundLanguage,
} from './not-found-locales'
import type { SupportedLanguage } from './types'

const ORIGINAL_NAVIGATOR_LANGUAGE = Object.getOwnPropertyDescriptor(navigator, 'language')

function setNavigatorLanguage(value: string): void {
  Object.defineProperty(navigator, 'language', {
    value,
    configurable: true,
  })
}

describe('not-found-locales', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setNavigatorLanguage('en-US')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    if (ORIGINAL_NAVIGATOR_LANGUAGE) {
      Object.defineProperty(navigator, 'language', ORIGINAL_NAVIGATOR_LANGUAGE)
    }
  })

  it('shares locale metadata with AVAILABLE_LOCALES and defines complete 404 translations', () => {
    expect(NOT_FOUND_LOCALES).toBe(AVAILABLE_LOCALES)

    for (const locale of NOT_FOUND_LOCALES) {
      const dict = NOT_FOUND_TRANSLATIONS[locale.code]
      expect(dict).toBeDefined()
      expect(dict.observatoryName).toBe('Solar System')
      expect(dict.pageTitle).not.toContain('Solar System 3D')
      for (const value of Object.values(dict)) {
        expect(value.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('validates supported 404 language codes', () => {
    expect(isSupportedNotFoundLanguage('bs')).toBe(true)
    expect(isSupportedNotFoundLanguage('sr')).toBe(true)
    expect(isSupportedNotFoundLanguage('xx')).toBe(false)
    expect(isSupportedNotFoundLanguage(null)).toBe(false)
    expect(isSupportedNotFoundLanguage(undefined)).toBe(false)
  })

  it('detects language from preferences storage, legacy key, or browser fallback', () => {
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ language: 'pl' }))
    expect(detectNotFoundLanguage()).toBe('pl')

    // Invalid preference language falls through to legacy key
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ language: 'invalid' }))
    window.localStorage.setItem('solar_system_language', 'de')
    expect(detectNotFoundLanguage()).toBe('de')

    // Corrupt JSON ignores storage error and falls back to browser language
    window.localStorage.setItem(APP_STORAGE_KEY, '{corrupt')
    setNavigatorLanguage('hr-HR')
    expect(detectNotFoundLanguage()).toBe('bs')

    // Clean storage uses browser language
    window.localStorage.clear()
    setNavigatorLanguage('id-ID')
    expect(detectNotFoundLanguage()).toBe('id')

    setNavigatorLanguage('fr-FR')
    expect(detectNotFoundLanguage()).toBe('en')
  })

  it('persists language while preserving existing preferences and ignoring storage errors', () => {
    window.localStorage.setItem(
      APP_STORAGE_KEY,
      JSON.stringify({ showOrbits: false, language: 'en' }),
    )
    persistNotFoundLanguage('sr')
    expect(JSON.parse(window.localStorage.getItem(APP_STORAGE_KEY) || '{}')).toEqual({
      showOrbits: false,
      language: 'sr',
    })

    // Handles non-object JSON payload cleanly
    window.localStorage.setItem(APP_STORAGE_KEY, '[1, 2, 3]')
    persistNotFoundLanguage('de')
    expect(JSON.parse(window.localStorage.getItem(APP_STORAGE_KEY) || '{}')).toEqual({
      language: 'de',
    })

    // Swallows storage exceptions gracefully
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => persistNotFoundLanguage('pl')).not.toThrow()
    setItemSpy.mockRestore()
  })

  it('returns matching locale metadata and falls back to English for unknown codes', () => {
    expect(getNotFoundLocaleMeta('sr').nativeName).toBe('Српски')
    expect(getNotFoundLocaleMeta('de').flagFile).toBe('de.png')
    expect(getNotFoundLocaleMeta('unknown' as SupportedLanguage).code).toBe('en')
  })
})
