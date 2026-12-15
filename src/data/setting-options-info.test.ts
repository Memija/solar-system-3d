import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../i18n'
import { bs } from '../i18n/locales/bs'
import { de } from '../i18n/locales/de'
import { en } from '../i18n/locales/en'
import { id } from '../i18n/locales/id'
import { pl } from '../i18n/locales/pl'
import { sr } from '../i18n/locales/sr'
import type { SettingOptionId, SupportedLanguage, TranslationSchema } from '../i18n/types'
import { getSettingOptionInfo, SETTING_OPTIONS_INFO } from './setting-options-info'

const LOCALE_DICTS: Record<SupportedLanguage, TranslationSchema> = {
  en,
  bs,
  sr,
  de,
  id,
  pl,
}
const ALL_LOCALES: SupportedLanguage[] = ['en', 'bs', 'sr', 'de', 'id', 'pl']

describe('setting-options-info', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('aligns SETTING_OPTIONS_INFO keys with i18n settingSummaries across all 6 locales', () => {
    const optionKeys = Object.keys(SETTING_OPTIONS_INFO).sort()
    expect(optionKeys.length).toBeGreaterThan(0)

    for (const [key, info] of Object.entries(SETTING_OPTIONS_INFO)) {
      expect(info.id).toBe(key)
    }

    for (const lang of ALL_LOCALES) {
      const summaryKeys = Object.keys(LOCALE_DICTS[lang].settingSummaries).sort()
      expect(summaryKeys, `Summary key mismatch in locale '${lang}'`).toEqual(optionKeys)
    }
  })

  it('resolves every setting option across all 6 locales with SVG icons and stripped shortcut hints', () => {
    for (const lang of ALL_LOCALES) {
      i18n.setLanguage(lang)
      for (const optionId of Object.keys(SETTING_OPTIONS_INFO) as SettingOptionId[]) {
        const resolved = getSettingOptionInfo(optionId)
        expect(resolved, `Failed to resolve '${optionId}' in '${lang}'`).toBeDefined()
        expect(resolved!.id).toBe(optionId)
        expect(resolved!.icon).toContain('<svg')
        expect(resolved!.title.length).toBeGreaterThan(0)
        expect(resolved!.title).not.toMatch(/\([A-Z0-9?/\s-]+\)$/i)
        expect(resolved!.category.length).toBeGreaterThan(0)
        expect(resolved!.summary).toBe(LOCALE_DICTS[lang].settingSummaries[optionId])
      }
    }
  })

  it('returns undefined for unknown or prototype keys and falls back cleanly on unresolved labels', () => {
    expect(getSettingOptionInfo('nonexistent')).toBeUndefined()
    expect(getSettingOptionInfo('toString')).toBeUndefined()
    expect(getSettingOptionInfo('constructor')).toBeUndefined()

    // Unresolved i18n keys fall back to fallbackTitle, fallbackCategory, and empty summary
    vi.spyOn(i18n, 't').mockImplementation((key: string) => key)
    const fallbackResolved = getSettingOptionInfo('showOrbits')
    expect(fallbackResolved?.title).toBe(SETTING_OPTIONS_INFO.showOrbits.fallbackTitle)
    expect(fallbackResolved?.category).toBe(SETTING_OPTIONS_INFO.showOrbits.fallbackCategory)
    expect(fallbackResolved?.summary).toBe('')
  })
})
