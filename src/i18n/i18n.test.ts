import { beforeEach, describe, expect, it } from 'vitest'

import { AVAILABLE_LOCALES, getLocaleFlagUrl, i18n } from './index'
import { bs } from './locales/bs'
import { de } from './locales/de'
import { en } from './locales/en'
import { id } from './locales/id'
import { pl } from './locales/pl'
import { sr } from './locales/sr'
import type { SupportedLanguage, TranslationSchema } from './types'

const ALL_LOCALE_DICTS: Record<SupportedLanguage, TranslationSchema> = {
  en,
  id,
  bs,
  de,
  pl,
  sr,
}

function collectLeafPaths(obj: unknown, prefix = ''): Map<string, unknown> {
  const result = new Map<string, unknown>()
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    result.set(prefix, obj)
    return result
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const nextPath = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childPath, childVal] of collectLeafPaths(value, nextPath)) {
        result.set(childPath, childVal)
      }
    } else {
      result.set(nextPath, value)
    }
  }
  return result
}

describe('I18n System', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  it('should support all 6 mandated languages', () => {
    const locales = i18n.getAvailableLocales()
    const codes = locales.map((l) => l.code)
    expect(codes).toContain('en')
    expect(codes).toContain('id')
    expect(codes).toContain('bs')
    expect(codes).toContain('de')
    expect(codes).toContain('pl')
    expect(codes).toContain('sr')
    expect(locales.length).toBe(6)
  })

  it('should maintain complete key parity, non-empty strings, and branding rules across all 6 locales', () => {
    const enLeaves = collectLeafPaths(en)
    const enKeys = Array.from(enLeaves.keys()).sort()

    for (const [code, dict] of Object.entries(ALL_LOCALE_DICTS)) {
      const leaves = collectLeafPaths(dict)
      const keys = Array.from(leaves.keys()).sort()
      expect(keys, `Key mismatch in locale '${code}'`).toEqual(enKeys)

      for (const [keyPath, value] of leaves) {
        if (typeof value === 'string') {
          expect(value.trim().length, `Empty string at ${code}.${keyPath}`).toBeGreaterThan(0)
          expect(value, `Disallowed branding at ${code}.${keyPath}`).not.toContain(
            'Solar System 3D',
          )
          if (code === 'de') {
            expect(value, `Truncated German compound at de.${keyPath}`).not.toMatch(
              /[A-Za-zÄÖÜäöüß]-(?:,|\s+(?:und|oder|bzw|sowie)\b)/,
            )
          }
        }
      }
    }
  })

  it('should switch languages and notify listeners via onLanguageChange and subscribe', () => {
    let notifiedLang = ''
    let subscribedLang = ''
    const unsubA = i18n.onLanguageChange((lang) => {
      notifiedLang = lang
    })
    const unsubB = i18n.subscribe((lang) => {
      subscribedLang = lang
    })

    i18n.setLanguage('bs')
    expect(i18n.currentLanguage).toBe('bs')
    expect(notifiedLang).toBe('bs')
    expect(subscribedLang).toBe('bs')

    unsubA()
    unsubB()
    i18n.setLanguage('de')
    expect(i18n.currentLanguage).toBe('de')
    expect(notifiedLang).toBe('bs')
    expect(subscribedLang).toBe('bs')
  })

  it('should translate UI strings and categories across languages', () => {
    i18n.setLanguage('en')
    expect(i18n.t('categories.planet')).toBe('🪐 Planets')

    i18n.setLanguage('id')
    expect(i18n.t('categories.planet')).toBe('🪐 Planet')

    i18n.setLanguage('bs')
    expect(i18n.t('categories.planet')).toBe('🪐 Planete')

    i18n.setLanguage('de')
    expect(i18n.t('categories.planet')).toBe('🪐 Planeten')

    i18n.setLanguage('pl')
    expect(i18n.t('categories.planet')).toBe('🪐 Planety')

    i18n.setLanguage('sr')
    expect(i18n.t('categories.planet')).toBe('🪐 Планете')
  })

  it('should support parameter interpolation safely including special replacement sequences', () => {
    i18n.setLanguage('en')
    expect(i18n.t('ui.orbiting', { planet: 'Earth' })).toBe('(orbiting Earth)')
    expect(i18n.t('ui.orbiting', { planet: '$& $$ $1' })).toBe('(orbiting $& $$ $1)')

    i18n.setLanguage('id')
    expect(i18n.t('ui.orbiting', { planet: 'Bumi' })).toBe('(mengorbit Bumi)')

    i18n.setLanguage('bs')
    expect(i18n.t('ui.orbiting', { planet: 'Zemlja' })).toBe('(orbitira oko: Zemlja)')
  })

  it('should resolve body, star, spacecraft, comet, and constellation helpers with fallbacks', () => {
    i18n.setLanguage('en')
    expect(i18n.getBodyName('Earth')).toBe('Earth')
    expect(i18n.getBodyDescription('Earth')).toContain('third planet from the Sun')
    expect(i18n.getBodyDescription('UnknownBody', 'Fallback body')).toBe('Fallback body')
    expect(i18n.getBodyDescription('UnknownBody')).toBe('')

    expect(i18n.getStarName('Sirius')).toBe('Sirius')
    expect(i18n.getStarName('UnknownStar')).toBe('UnknownStar')
    expect(i18n.getStarDescription('Sirius')).toBeTruthy()
    expect(i18n.getStarDescription('UnknownStar', 'Fallback star')).toBe('Fallback star')
    expect(i18n.getStarDescription('UnknownStar')).toBe('')

    expect(i18n.getSpacecraftDescription('ISS')).toBeTruthy()
    expect(i18n.getSpacecraftDescription('UnknownCraft', 'Fallback craft')).toBe('Fallback craft')
    expect(i18n.getSpacecraftDescription('UnknownCraft')).toBe('')

    expect(i18n.getCometDescription('Hale-Bopp')).toBeTruthy()
    expect(i18n.getCometDescription('UnknownComet', 'Fallback comet')).toBe('Fallback comet')
    expect(i18n.getCometDescription('UnknownComet')).toBe('')

    expect(i18n.getConstellationDescription('Ursa Major')).toBeTruthy()
    expect(i18n.getConstellationDescription('UnknownConst', 'Fallback const')).toBe(
      'Fallback const',
    )
    expect(i18n.getConstellationDescription('UnknownConst')).toBe('')
    expect(i18n.getConstellationFamily('Orion')).toBeTruthy()
    expect(i18n.getConstellationFamily('UnknownConst', 'Custom Family')).toBe('Custom Family')
    expect(i18n.getConstellationFamily('UnknownConst')).toBe('')

    i18n.setLanguage('bs')
    expect(i18n.getBodyName('Earth')).toBe('Zemlja')
    expect(i18n.getBodyDescription('Earth')).toContain('treća planeta od Sunca')

    i18n.setLanguage('id')
    expect(i18n.getBodyName('Earth')).toBe('Bumi')

    i18n.setLanguage('sr')
    expect(i18n.getBodyName('Earth')).toBe('Земља')

    i18n.setLanguage('de')
    expect(i18n.getBodyName('Earth')).toBe('Erde')

    i18n.setLanguage('pl')
    expect(i18n.getBodyName('Earth')).toBe('Ziemia')
  })

  it('should resolve localized month and weekday names as defensive copies', () => {
    i18n.setLanguage('en')
    const monthsEn = i18n.getMonths()
    expect(monthsEn[0]).toBe('January')
    monthsEn[0] = 'Mutated'
    expect(i18n.getMonths()[0]).toBe('January')

    const weekdaysEn = i18n.getWeekdays()
    expect(weekdaysEn).toHaveLength(7)
    weekdaysEn[0] = 'Mutated'
    expect(i18n.getWeekdays()[0]).not.toBe('Mutated')

    i18n.setLanguage('bs')
    expect(i18n.getMonths()[0]).toBe('Januar')

    i18n.setLanguage('de')
    const monthsDe = i18n.getMonths()
    expect(monthsDe[0]).toBe('Januar')
    expect(monthsDe[9]).toBe('Oktober')

    i18n.setLanguage('pl')
    expect(i18n.getMonths()[0]).toBe('Styczeń')

    i18n.setLanguage('sr')
    expect(i18n.getMonths()[0]).toBe('Јануар')
  })

  it('should fallback cleanly for missing keys and block prototype-chain lookups', () => {
    i18n.setLanguage('de')
    expect(i18n.t('ui.simDate')).toBeTruthy()
    expect(i18n.t('nonexistent.nested.key')).toBe('nonexistent.nested.key')
    expect(i18n.t('toString')).toBe('toString')
    expect(i18n.t('ui.constructor')).toBe('ui.constructor')
  })

  it('should resolve popups by key, alias, and localized content', () => {
    i18n.setLanguage('de')
    expect(i18n.getPopupTitle('trueScale')).toBe(de.popups.trueScaleTitle)
    expect(i18n.getPopupDescription('trueScale')).toBe(de.popups.trueScaleDesc)
    expect(i18n.getPopupTitle(en.popups.meteorsTitle)).toBe(de.popups.meteorsTitle)
    expect(i18n.getPopupDescription(en.popups.meteorsTitle)).toBe(de.popups.meteorsDesc)
    expect(i18n.getPopupTitle('ui.close')).toBe(de.ui.close)
    expect(i18n.getPopupDescription('unknown.popup', 'ui.close')).toBe(de.ui.close)
    expect(i18n.getPopupDescription('unknown.popup')).toBe('')
  })

  it('should resolve spacecraft, comet, and constellation aliases across all 6 languages', () => {
    const languages: SupportedLanguage[] = ['en', 'bs', 'de', 'id', 'pl', 'sr']

    languages.forEach((lang) => {
      i18n.setLanguage(lang)

      const issName = i18n.getSpacecraftName('ISS')
      expect(issName).toBeTruthy()
      expect(i18n.getSpacecraftName('ISS (International Space Station)')).toBe(issName)

      const jwstName = i18n.getSpacecraftName('JWST')
      expect(jwstName).toBeTruthy()
      expect(i18n.getSpacecraftName('James Webb Space Telescope')).toBe(jwstName)

      const cassiniName = i18n.getSpacecraftName('Cassini-Huygens')
      expect(cassiniName).toBeTruthy()
      expect(i18n.getSpacecraftName('Cassini')).toBe(cassiniName)

      const hbName = i18n.getCometName('Comet Hale-Bopp')
      expect(hbName).toBeTruthy()
      expect(i18n.getCometName('Hale-Bopp')).toBe(hbName)

      const umName = i18n.getConstellationName('Ursa Major')
      expect(umName).toBeTruthy()
      expect(i18n.getConstellationName('Ursa Major (Big Dipper)')).toBe(umName)

      const cygName = i18n.getConstellationName('Cygnus')
      expect(cygName).toBeTruthy()
      expect(i18n.getConstellationName('Cygnus (The Swan)')).toBe(cygName)
    })
  })

  it('should correctly localize numbers across different languages', () => {
    i18n.setLanguage('en')
    expect(i18n.formatNumber(6371)).toBe('6,371')
    expect(i18n.formatNumber(10.97)).toBe('10.97')

    i18n.setLanguage('de')
    expect(i18n.formatNumber(6371)).toBe('6.371')
    expect(i18n.formatNumber(10.97)).toBe('10,97')

    i18n.setLanguage('bs')
    expect(i18n.formatNumber(10.97)).toBe('10,97')
  })

  it('should provide flag images and valid URLs for all supported locales', () => {
    AVAILABLE_LOCALES.forEach((loc) => {
      expect(loc.flagFile).toBeTruthy()
      const url = getLocaleFlagUrl(loc)
      expect(url).toContain('flags/')
      expect(url.endsWith('.png')).toBe(true)
    })

    expect(getLocaleFlagUrl('en')).toContain('flags/gb.png')
    expect(getLocaleFlagUrl('bs')).toContain('flags/ba.png')
    expect(getLocaleFlagUrl('id')).toContain('flags/id.png')
    expect(getLocaleFlagUrl('de')).toContain('flags/de.png')
    expect(getLocaleFlagUrl('pl')).toContain('flags/pl.png')
    expect(getLocaleFlagUrl('sr')).toContain('flags/rs.png')
  })

  it('should list native language names in order with Serbian in Cyrillic', () => {
    const nativeNames = AVAILABLE_LOCALES.map((l) => l.nativeName)
    expect(nativeNames).toEqual([
      'Bahasa Indonesia',
      'Bosanski',
      'Deutsch',
      'English',
      'Polski',
      'Српски',
    ])

    const serbian = AVAILABLE_LOCALES.find((l) => l.code === 'sr')
    expect(serbian).toBeDefined()
    expect(serbian?.label).toBe('Serbian')
    expect(serbian?.nativeName).toBe('Српски')
  })

  it('should enforce WCAG 2.5.3 Label in Name and getLocalizedName resolution across all 6 locales', async () => {
    const codes: SupportedLanguage[] = ['en', 'id', 'bs', 'de', 'pl', 'sr']
    await Promise.all(codes.map((c) => i18n.preloadLocale(c)))

    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[.\u2026]/g, '')
        .trim()

    for (const code of codes) {
      i18n.setLanguage(code)
      expect(normalize(i18n.t('ui.controlsToggle'))).toContain(normalize(i18n.t('ui.controls')))
      expect(normalize(i18n.t('modal.audioGuideAria'))).toContain(
        normalize(i18n.t('modal.audioGuide')),
      )
      expect(normalize(i18n.t('modal.audioGuidePlayingAria'))).toContain(
        normalize(i18n.t('modal.audioPlaying')),
      )
    }

    i18n.setLanguage('sr')
    expect(i18n.getLocalizedName('Voyager 1')).toBe('Војаџер 1')
    expect(i18n.getLocalizedName('Orion')).toBe('Орион (Ловац)')
  })
})
