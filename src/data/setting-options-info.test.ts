import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../i18n'
import type { SupportedLanguage } from '../i18n/types'
import {
  getSettingOptionInfo,
  SETTING_OPTIONS_INFO,
  SETTING_SUMMARIES,
} from './setting-options-info'

const ALL_LOCALES: SupportedLanguage[] = ['en', 'bs', 'sr', 'de', 'id', 'pl']

describe('setting-options-info', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('maintains complete key parity across all 6 locales and derives English summaries cleanly', () => {
    const optionKeys = Object.keys(SETTING_OPTIONS_INFO).sort()
    expect(optionKeys.length).toBeGreaterThan(0)

    for (const [id, info] of Object.entries(SETTING_OPTIONS_INFO)) {
      expect(info.id).toBe(id)
      expect(SETTING_SUMMARIES.en[id]).toBe(info.summary)
    }

    for (const lang of ALL_LOCALES) {
      const summaryKeys = Object.keys(SETTING_SUMMARIES[lang]).sort()
      expect(summaryKeys, `Summary key mismatch in locale '${lang}'`).toEqual(optionKeys)
      for (const [key, summary] of Object.entries(SETTING_SUMMARIES[lang])) {
        expect(summary.trim().length, `Empty summary for ${lang}.${key}`).toBeGreaterThan(0)
        expect(summary).not.toContain('Solar System 3D')
        if (lang === 'de') {
          expect(summary, `Truncated German compound at de.${key}`).not.toMatch(
            /[A-Za-zÄÖÜäöüß]-(?:,|\s+(?:und|oder|bzw|sowie)\b)/,
          )
        }
      }
    }
  })

  it('resolves every setting option across all 6 locales with SVG icons and stripped shortcut hints', () => {
    for (const lang of ALL_LOCALES) {
      i18n.setLanguage(lang)
      for (const id of Object.keys(SETTING_OPTIONS_INFO)) {
        const resolved = getSettingOptionInfo(id)
        expect(resolved, `Failed to resolve '${id}' in '${lang}'`).toBeDefined()
        expect(resolved!.id).toBe(id)
        expect(resolved!.icon).toContain('<svg')
        expect(resolved!.title.length).toBeGreaterThan(0)
        expect(resolved!.title).not.toMatch(/\([A-Z0-9?/\s-]+\)$/i)
        expect(resolved!.category.length).toBeGreaterThan(0)
        expect(resolved!.summary).toBe(SETTING_SUMMARIES[lang][id])
      }
    }
  })

  it('returns undefined for unknown or prototype keys and falls back cleanly on unsupported locale or unresolved labels', () => {
    expect(getSettingOptionInfo('nonexistent')).toBeUndefined()
    expect(getSettingOptionInfo('toString')).toBeUndefined()
    expect(getSettingOptionInfo('constructor')).toBeUndefined()

    // Unsupported active language falls back to English summary
    vi.spyOn(i18n, 'currentLanguage', 'get').mockReturnValue('fr')
    const resolvedUnknownLang = getSettingOptionInfo('showOrbits')
    expect(resolvedUnknownLang?.summary).toBe(SETTING_SUMMARIES.en.showOrbits)

    // Unresolved i18n keys fall back to fallbackTitle and fallbackCategory
    vi.spyOn(i18n, 't').mockImplementation((key: string) => key)
    const fallbackResolved = getSettingOptionInfo('showOrbits')
    expect(fallbackResolved?.title).toBe(SETTING_OPTIONS_INFO.showOrbits.fallbackTitle)
    expect(fallbackResolved?.category).toBe(SETTING_OPTIONS_INFO.showOrbits.fallbackCategory)
  })
})
