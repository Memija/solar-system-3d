import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AVAILABLE_LOCALES,
  DEFAULT_LOCALE,
  detectBrowserLanguage,
  FLAG_CODE_MAP,
  getLocaleFlagUrl,
  isSupportedLanguage,
} from './locale-meta'
import type { LocaleInfo } from './types'

const ORIGINAL_NAVIGATOR_LANGUAGE = Object.getOwnPropertyDescriptor(navigator, 'language')

function setNavigatorLanguage(value: string | undefined): void {
  Object.defineProperty(navigator, 'language', {
    value,
    configurable: true,
  })
}

describe('locale-meta', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    if (ORIGINAL_NAVIGATOR_LANGUAGE) {
      Object.defineProperty(navigator, 'language', ORIGINAL_NAVIGATOR_LANGUAGE)
    } else {
      setNavigatorLanguage('en-US')
    }
  })

  it('exposes the 6 built-in locales with English as DEFAULT_LOCALE', () => {
    expect(AVAILABLE_LOCALES).toHaveLength(6)
    expect(DEFAULT_LOCALE.code).toBe('en')
    expect(DEFAULT_LOCALE.flagFile).toBe('gb.png')
    for (const locale of AVAILABLE_LOCALES) {
      expect(FLAG_CODE_MAP[locale.code]).toBe(locale.flagFile)
    }
  })

  it('validates supported language codes strictly', () => {
    for (const code of ['en', 'id', 'bs', 'de', 'pl', 'sr']) {
      expect(isSupportedLanguage(code)).toBe(true)
    }
    expect(isSupportedLanguage('fr')).toBe(false)
    expect(isSupportedLanguage('')).toBe(false)
    expect(isSupportedLanguage(null)).toBe(false)
    expect(isSupportedLanguage(undefined)).toBe(false)
    expect(isSupportedLanguage('toString')).toBe(false)
  })

  it('detects browser languages across all supported prefixes and regional aliases', () => {
    const cases: Array<[string | undefined, string]> = [
      ['id', 'id'],
      ['id-ID', 'id'],
      ['bs-BA', 'bs'],
      ['hr-HR', 'bs'],
      ['sh', 'bs'],
      ['cnr-ME', 'bs'],
      ['de-AT', 'de'],
      ['pl-PL', 'pl'],
      ['sr-RS', 'sr'],
      ['en-GB', 'en'],
      ['fr-FR', 'en'],
      ['', 'en'],
      [undefined, 'en'],
    ]

    for (const [navLang, expected] of cases) {
      setNavigatorLanguage(navLang)
      expect(detectBrowserLanguage()).toBe(expected)
    }
  })

  it('builds flag URLs from language codes, LocaleInfo objects, and custom BASE_URL', () => {
    expect(getLocaleFlagUrl('en')).toMatch(/\/flags\/gb\.png$/)
    expect(getLocaleFlagUrl('bs')).toMatch(/\/flags\/ba\.png$/)
    expect(getLocaleFlagUrl('sr')).toMatch(/\/flags\/rs\.png$/)
    expect(getLocaleFlagUrl('fr')).toMatch(/\/flags\/fr\.png$/)
    expect(getLocaleFlagUrl('toString')).toMatch(/\/flags\/toString\.png$/)

    const withCustomFlag: LocaleInfo = {
      code: 'custom',
      label: 'Custom',
      nativeName: 'Custom',
      flag: '🏳️',
      flagFile: 'custom-flag.png',
    }
    expect(getLocaleFlagUrl(withCustomFlag)).toMatch(/\/flags\/custom-flag\.png$/)

    const withoutFlagFile: LocaleInfo = {
      code: 'de',
      label: 'German',
      nativeName: 'Deutsch',
      flag: '🇩🇪',
    }
    expect(getLocaleFlagUrl(withoutFlagFile)).toMatch(/\/flags\/de\.png$/)

    const emptyCodeLocale: LocaleInfo = {
      code: '',
      label: 'Empty',
      nativeName: 'Empty',
      flag: '',
    }
    expect(getLocaleFlagUrl(emptyCodeLocale)).toMatch(/\/flags\/gb\.png$/)

    vi.stubEnv('BASE_URL', '/observatory')
    expect(getLocaleFlagUrl('pl')).toBe('/observatory/flags/pl.png')

    vi.stubEnv('BASE_URL', '/observatory/')
    expect(getLocaleFlagUrl('pl')).toBe('/observatory/flags/pl.png')

    vi.stubEnv('BASE_URL', '')
    expect(getLocaleFlagUrl('id')).toBe('/flags/id.png')
  })
})
