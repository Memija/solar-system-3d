import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_STORAGE_KEY } from '../config/app-config'
import { PreferencesManager } from '../store/preferences-manager'
import { LOCALE_LOADERS } from './locale-loader'
import { LocaleStore } from './locale-store'
import { bs } from './locales/bs'
import { de } from './locales/de'
import { en } from './locales/en'
import { pl } from './locales/pl'
import type { TranslationSchema } from './types'

const ORIGINAL_NAVIGATOR_LANGUAGE = Object.getOwnPropertyDescriptor(navigator, 'language')

function setNavigatorLanguage(value: string): void {
  Object.defineProperty(navigator, 'language', {
    value,
    configurable: true,
  })
}

describe('LocaleStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    PreferencesManager.set('language', 'en')
    setNavigatorLanguage('en-US')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    PreferencesManager.set('language', 'en')
    document.documentElement.lang = 'en'
    if (ORIGINAL_NAVIGATOR_LANGUAGE) {
      Object.defineProperty(navigator, 'language', ORIGINAL_NAVIGATOR_LANGUAGE)
    }
  })

  it('detects initial language from localStorage, PreferencesManager, or navigator', () => {
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ language: 'pl' }))
    const fromStorage = new LocaleStore()
    expect(fromStorage.currentLanguage).toBe('pl')
    expect(document.documentElement.lang).toBe('pl')

    // Explicit 'en' in storage overrides browser language
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ language: 'en' }))
    setNavigatorLanguage('de-DE')
    const explicitEn = new LocaleStore()
    expect(explicitEn.currentLanguage).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    // Corrupt JSON in localStorage falls back to PreferencesManager
    window.localStorage.setItem(APP_STORAGE_KEY, '{corrupt')
    const prefSpy = vi.spyOn(PreferencesManager, 'get').mockReturnValue('bs' as never)
    const fromPrefs = new LocaleStore()
    expect(fromPrefs.currentLanguage).toBe('bs')
    prefSpy.mockRestore()

    // Empty storage + default 'en' preference falls back to navigator.language
    window.localStorage.clear()
    PreferencesManager.set('language', 'en')
    setNavigatorLanguage('sr-RS')
    const fromBrowser = new LocaleStore()
    expect(fromBrowser.currentLanguage).toBe('sr')
  })

  it('registers custom locales, resolves metadata, and invalidates path cache', () => {
    const store = new LocaleStore()
    expect(store.getAvailableLocales()).toHaveLength(6)
    expect(store.getLocaleInfo().code).toBe('en')
    expect(store.getLocaleInfo('unknown').code).toBe('en')

    const customV1: TranslationSchema = {
      ...en,
      categories: { ...en.categories, planet: '🪐 Planètes' },
    }
    store.registerLocale(
      'fr',
      { code: 'fr', label: 'French', nativeName: 'Français', flag: '🇫🇷' },
      customV1,
    )
    store.setLanguage('fr')
    expect(store.getLocaleInfo('fr').nativeName).toBe('Français')
    expect(store.getLocaleInfo().code).toBe('fr')
    expect(store.t('categories.planet')).toBe('🪐 Planètes')

    // Re-registering clears cached paths for that locale
    const customV2: TranslationSchema = {
      ...en,
      categories: { ...en.categories, planet: '🪐 Planètes v2' },
    }
    store.registerLocale(
      'fr',
      { code: 'fr', label: 'French', nativeName: 'Français', flag: '🇫🇷' },
      customV2,
    )
    expect(store.t('categories.planet')).toBe('🪐 Planètes v2')
  })

  it('handles unregistered locales, listener errors, snapshot iteration, and subscribe alias', async () => {
    const store = new LocaleStore()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    store.setLanguage('klingon')
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(store.currentLanguage).toBe('en')

    const calls: string[] = []
    let unsubSecond: () => void = () => {}
    store.onLanguageChange(() => {
      calls.push('first-throws')
      unsubSecond()
      throw new Error('Listener failure')
    })
    unsubSecond = store.subscribe((lang) => {
      calls.push(`second:${lang}`)
    })

    store.setLanguage('de')
    expect(calls).toEqual(['first-throws', 'second:de'])
    expect(errorSpy).toHaveBeenCalled()
    expect(document.documentElement.lang).toBe('de')

    await store.preloadLocale('de')
    expect(store.t('categories.planet')).toBe(de.categories.planet)

    // Calling setLanguage with the same already-loaded locale is a no-op
    const countBefore = calls.length
    store.setLanguage('de')
    expect(calls.length).toBe(countBefore)
  })

  it('deduplicates concurrent preloadLocale calls and retries cleanly after loader failure', async () => {
    const store = new LocaleStore()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    // Already loaded ('en') and non-existent ('xx') return immediately
    await expect(store.preloadLocale('en')).resolves.toBeUndefined()
    await expect(store.preloadLocale('xx')).resolves.toBeUndefined()

    // Concurrent loads for the same locale invoke the loader only once
    let resolvePl: (val: TranslationSchema) => void = () => {}
    const deferredPl = new Promise<TranslationSchema>((resolve) => {
      resolvePl = resolve
    })
    const plSpy = vi.spyOn(LOCALE_LOADERS, 'pl').mockReturnValue(deferredPl)

    // While 'pl' is unloaded, t() falls back to English without poisoning the cache
    store.setLanguage('pl')
    expect(store.t('categories.planet')).toBe(en.categories.planet)

    const p1 = store.preloadLocale('pl')
    const p2 = store.preloadLocale('pl')
    expect(plSpy).toHaveBeenCalledTimes(1)

    resolvePl(pl)
    await Promise.all([p1, p2])
    expect(store.t('categories.planet')).toBe(pl.categories.planet)

    // Loader rejection logs cleanly, clears inflight state, and retries when re-selected
    const bsSpy = vi.spyOn(LOCALE_LOADERS, 'bs').mockRejectedValueOnce(new Error('Network down'))
    store.setLanguage('bs')
    await store.preloadLocale('bs')
    expect(bsSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalled()

    // Re-selecting active unloaded locale retries lazy loading
    bsSpy.mockResolvedValueOnce(bs)
    store.setLanguage('bs')
    await store.preloadLocale('bs')
    expect(store.t('categories.planet')).toBe(bs.categories.planet)
  })

  it('resolves, caches, interpolates, and stringifies translations safely', () => {
    const store = new LocaleStore()

    // Cached lookup and interpolation
    expect(store.t('ui.orbiting', { planet: 'Mars' })).toBe('(orbiting Mars)')
    expect(store.t('ui.orbiting', { planet: '$& $$ $1' })).toBe('(orbiting $& $$ $1)')

    // Missing keys & prototype traversal return the raw path
    expect(store.t('missing.key.path')).toBe('missing.key.path')
    expect(store.t('toString')).toBe('toString')
    expect(store.t('ui.constructor')).toBe('ui.constructor')

    // Non-string resolved values are converted via String(val)
    expect(store.t('datepicker.months')).toContain('January')
  })

  it('formats numbers per locale, falls back to en-US on invalid tags, and bounds cache size', () => {
    const store = new LocaleStore()
    expect(store.formatNumber(1234.5)).toBe('1,234.5')

    store.registerLocale(
      'invalid_locale_tag!',
      { code: 'invalid_locale_tag!', label: 'Bad', nativeName: 'Bad', flag: '🏳️' },
      en,
    )
    store.setLanguage('invalid_locale_tag!')
    expect(store.formatNumber(1234.5)).toBe('1,234.5')

    // Exercise cache eviction past MAX_NUMBER_FORMAT_CACHE_SIZE (128 distinct option keys)
    store.setLanguage('en')
    for (let i = 0; i < 135; i++) {
      const formatted = store.formatNumber(1.2345, {
        minimumIntegerDigits: Math.floor(i / 15) + 1,
        maximumFractionDigits: i % 15,
      })
      expect(formatted).toBeTruthy()
    }
  })
})
