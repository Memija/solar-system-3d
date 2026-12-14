import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PreferencesManager } from '../store/preferences-manager'
import { I18nManager } from './i18n-manager'
import { i18n } from './index'
import { de } from './locales/de'
import { en } from './locales/en'
import type { TranslationSchema } from './types'

describe('I18nManager', () => {
  beforeEach(() => {
    window.localStorage.clear()
    PreferencesManager.set('language', 'en')
  })

  afterEach(() => {
    window.localStorage.clear()
    PreferencesManager.set('language', 'en')
    document.documentElement.lang = 'en'
  })

  it('resolves body, spacecraft, comet, constellation, and star names with canonical fallbacks', async () => {
    const manager = new I18nManager()
    await manager.preloadLocale('de')
    manager.setLanguage('de')

    expect(manager.getBodyName('Earth')).toBe('Erde')
    expect(manager.getBodyName('UnknownWorld')).toBe('UnknownWorld')

    expect(manager.getSpacecraftName('ISS')).toBe(
      de.spacecraft['ISS (International Space Station)'].name,
    )
    expect(manager.getSpacecraftName('UnknownProbe')).toBe('UnknownProbe')

    expect(manager.getCometName('Hale-Bopp')).toBe(de.comets['Comet Hale-Bopp'].name)
    expect(manager.getCometName('UnknownComet')).toBe('UnknownComet')

    expect(manager.getConstellationName('Ursa Major')).toBe(
      de.constellations['Ursa Major (Big Dipper)'].name,
    )
    expect(manager.getConstellationName('UnknownConst')).toBe('UnknownConst')

    expect(manager.getStarName('Sirius')).toBe(de.stars.Sirius.name)
    expect(manager.getStarName('UnknownStar')).toBe('UnknownStar')
  })

  it('resolves catalog descriptions and constellation families with custom and empty fallbacks', async () => {
    const manager = new I18nManager()
    await manager.preloadLocale('de')
    manager.setLanguage('de')

    expect(manager.getBodyDescription('Earth')).toBe(de.bodies.Earth.description)
    expect(manager.getBodyDescription('UnknownWorld', 'Fallback body')).toBe('Fallback body')
    expect(manager.getBodyDescription('UnknownWorld')).toBe('')

    expect(manager.getSpacecraftDescription('JWST')).toBe(
      de.spacecraft['James Webb Space Telescope'].description,
    )
    expect(manager.getSpacecraftDescription('UnknownProbe', 'Fallback craft')).toBe(
      'Fallback craft',
    )
    expect(manager.getSpacecraftDescription('UnknownProbe')).toBe('')

    expect(manager.getCometDescription('Hale-Bopp')).toBe(de.comets['Comet Hale-Bopp'].description)
    expect(manager.getCometDescription('UnknownComet', 'Fallback comet')).toBe('Fallback comet')
    expect(manager.getCometDescription('UnknownComet')).toBe('')

    expect(manager.getConstellationDescription('Cygnus')).toBe(
      de.constellations['Cygnus (The Swan)'].description,
    )
    expect(manager.getConstellationDescription('UnknownConst', 'Fallback const')).toBe(
      'Fallback const',
    )
    expect(manager.getConstellationDescription('UnknownConst')).toBe('')

    expect(manager.getConstellationFamily('Ursa Major')).toBe(
      de.constellations['Ursa Major (Big Dipper)'].family,
    )
    expect(manager.getConstellationFamily('UnknownConst', 'Custom Family')).toBe('Custom Family')
    expect(manager.getConstellationFamily('UnknownConst')).toBe('')

    expect(manager.getStarDescription('Sirius')).toBe(de.stars.Sirius.description)
    expect(manager.getStarDescription('UnknownStar', 'Fallback star')).toBe('Fallback star')
    expect(manager.getStarDescription('UnknownStar')).toBe('')
  })

  it('resolves localized display names across catalogs with and without category hints', async () => {
    const manager = new I18nManager()
    await manager.preloadLocale('de')
    manager.setLanguage('de')

    expect(manager.getLocalizedName('')).toBe('')
    expect(manager.getLocalizedName('Earth')).toBe('Erde')
    expect(manager.getLocalizedName('ISS', 'Spacecraft')).toBe(
      de.spacecraft['ISS (International Space Station)'].name,
    )
    expect(manager.getLocalizedName('Hale-Bopp', 'Comet')).toBe(de.comets['Comet Hale-Bopp'].name)
    expect(manager.getLocalizedName('Orion', 'Constellation')).toBe(de.constellations.Orion.name)
    expect(manager.getLocalizedName('Sirius', 'Star')).toBe(de.stars.Sirius.name)
    expect(manager.getLocalizedName('Sun', 'Star')).toBe(de.bodies.Sun.name)
    expect(manager.getLocalizedName('Voyager 1')).toBe(de.spacecraft['Voyager 1'].name)
    expect(manager.getLocalizedName('CompletelyUnknown')).toBe('CompletelyUnknown')
  })

  it('returns defensive copies of months and weekdays and falls back to English on invalid lengths', () => {
    const manager = new I18nManager()

    const months = manager.getMonths()
    expect(months).toEqual(en.datepicker.months)
    months[0] = 'Mutated'
    expect(manager.getMonths()[0]).toBe('January')

    const weekdays = manager.getWeekdays()
    expect(weekdays).toEqual(en.datepicker.weekdays)
    weekdays[0] = 'Mutated'
    expect(manager.getWeekdays()[0]).toBe(en.datepicker.weekdays[0])

    // Custom locale with truncated arrays falls back to English without polluting global i18n
    const frenchTranslations: TranslationSchema = {
      ...en,
      categories: {
        ...en.categories,
        planet: '🪐 Planètes',
      },
      datepicker: {
        ...en.datepicker,
        months: ['Janvier'],
        weekdays: ['Di'],
      },
      bodies: {
        ...en.bodies,
        Earth: { name: 'Terre', description: 'Notre planète bleue.' },
      },
    }

    manager.registerLocale(
      'fr',
      { code: 'fr', label: 'French', nativeName: 'Français', flag: '🇫🇷' },
      frenchTranslations,
    )
    expect(i18n.getAvailableLocales().some((l) => l.code === 'fr')).toBe(false)

    manager.setLanguage('fr')
    expect(manager.getBodyName('Earth')).toBe('Terre')
    expect(manager.getBodyDescription('Earth')).toBe('Notre planète bleue.')
    expect(manager.getMonths()).toEqual(en.datepicker.months)
    expect(manager.getWeekdays()).toEqual(en.datepicker.weekdays)
  })

  it('resolves popups across loaded locales and falls back cleanly for unknown identifiers', async () => {
    const manager = new I18nManager()
    await manager.preloadLocale('de')
    manager.setLanguage('de')

    expect(manager.resolvePopup('trueScale')).toEqual({
      titleKey: 'popups.trueScaleTitle',
      descKey: 'popups.trueScaleDesc',
    })
    expect(manager.resolvePopup(en.popups.meteorsTitle)).toEqual({
      titleKey: 'popups.meteorsTitle',
      descKey: 'popups.meteorsDesc',
    })
    expect(manager.resolvePopup('unknown.popup')).toBeUndefined()

    expect(manager.getPopupTitle('trueScale')).toBe(de.popups.trueScaleTitle)
    expect(manager.getPopupTitle('ui.close')).toBe(de.ui.close)

    expect(manager.getPopupDescription(en.popups.meteorsTitle)).toBe(de.popups.meteorsDesc)
    expect(manager.getPopupDescription('unknown.popup', 'ui.close')).toBe(de.ui.close)
    expect(manager.getPopupDescription('unknown.popup')).toBe('')
  })
})
