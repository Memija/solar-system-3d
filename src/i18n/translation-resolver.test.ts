import { describe, expect, it } from 'vitest'

import { de } from './locales/de'
import { en } from './locales/en'
import {
  interpolateTemplate,
  resolveCatalogField,
  resolveLocalizedName,
  resolvePath,
  resolvePopupKeys,
  resolveWithAliases,
} from './translation-resolver'
import type { TranslationSchema } from './types'

describe('translation-resolver', () => {
  describe('resolvePath', () => {
    it('resolves nested keys and returns undefined for missing or invalid inputs', () => {
      expect(resolvePath(en, 'ui.simDate')).toBe(en.ui.simDate)
      expect(resolvePath(en, 'controls.speedPresets.realTime')).toBe(
        en.controls.speedPresets.realTime,
      )
      expect(resolvePath(null, 'ui.simDate')).toBeUndefined()
      expect(resolvePath('string', 'length')).toBeUndefined()
      expect(resolvePath(en, '')).toBeUndefined()
      expect(resolvePath(en, 'ui.missingKey')).toBeUndefined()
      expect(resolvePath(en, 'ui.simDate.nested')).toBeUndefined()
    })

    it('blocks prototype chain traversal', () => {
      expect(resolvePath(en, 'toString')).toBeUndefined()
      expect(resolvePath(en, 'constructor')).toBeUndefined()
      expect(resolvePath(en, '__proto__')).toBeUndefined()
      expect(resolvePath(en, 'ui.toString')).toBeUndefined()
      expect(resolvePath(en, 'ui.constructor')).toBeUndefined()
    })
  })

  describe('interpolateTemplate', () => {
    it('replaces named placeholders, repeated keys, and numeric values', () => {
      expect(interpolateTemplate('({a} -> {b} / {a}: {n})', { a: 'Earth', b: 'Mars', n: 42 })).toBe(
        '(Earth -> Mars / Earth: 42)',
      )
      expect(interpolateTemplate('Keep {unknown} intact', { known: 'yes' })).toBe(
        'Keep {unknown} intact',
      )
    })

    it('preserves special replacement patterns and regex characters safely', () => {
      expect(interpolateTemplate('Value: {val}', { val: '$& $$ $1 $`' })).toBe('Value: $& $$ $1 $`')
      expect(interpolateTemplate('Regex key: {a.b+c}', { 'a.b+c': 'ok' })).toBe('Regex key: ok')
      expect(interpolateTemplate('Proto: {toString} {constructor}', { x: '1' })).toBe(
        'Proto: {toString} {constructor}',
      )
    })
  })

  describe('resolveWithAliases', () => {
    it('resolves direct keys, alias candidates, and ignores prototype keys', () => {
      const map = { 'Cassini-Huygens': { name: 'Cassini' } }
      const aliases = { Cassini: ['Cassini-Huygens'], Missing: ['Nope'] }

      expect(resolveWithAliases(undefined, 'Cassini', aliases)).toBeUndefined()
      expect(resolveWithAliases(map, 'Cassini-Huygens', aliases)).toEqual({ name: 'Cassini' })
      expect(resolveWithAliases(map, 'Cassini', aliases)).toEqual({ name: 'Cassini' })
      expect(resolveWithAliases(map, 'Missing', aliases)).toBeUndefined()
      expect(resolveWithAliases(map, 'Unknown', aliases)).toBeUndefined()
      expect(resolveWithAliases(map, 'toString', aliases)).toBeUndefined()
    })
  })

  describe('resolveCatalogField', () => {
    it('prefers current locale and falls back to English when entry or field is missing', () => {
      expect(
        resolveCatalogField({
          current: de,
          fallback: en,
          section: 'bodies',
          canonicalName: 'Earth',
          field: 'name',
        }),
      ).toBe('Erde')

      const partialCurrent: TranslationSchema = {
        ...en,
        constellations: {
          Orion: { name: 'Orion Partial', description: '' },
        },
      }
      expect(
        resolveCatalogField({
          current: partialCurrent,
          fallback: en,
          section: 'constellations',
          canonicalName: 'Orion',
          field: 'family',
        }),
      ).toBe(en.constellations.Orion.family)

      expect(
        resolveCatalogField({
          current: partialCurrent,
          fallback: en,
          section: 'bodies',
          canonicalName: 'NonExistentWorld',
          field: 'name',
        }),
      ).toBeUndefined()
    })
  })

  describe('resolveLocalizedName', () => {
    it('resolves names with category hints and without masking non-body entries', () => {
      expect(resolveLocalizedName(de, en, '')).toBe('')
      expect(resolveLocalizedName(de, en, 'ISS', 'Spacecraft')).toBe(
        de.spacecraft['ISS (International Space Station)'].name,
      )
      expect(resolveLocalizedName(de, en, 'UnknownCraft', 'Spacecraft')).toBe('UnknownCraft')
      expect(resolveLocalizedName(de, en, 'Hale-Bopp', 'Comet')).toBe(
        de.comets['Comet Hale-Bopp'].name,
      )
      expect(resolveLocalizedName(de, en, 'UnknownComet', 'Comet')).toBe('UnknownComet')
      expect(resolveLocalizedName(de, en, 'Ursa Major', 'Constellation')).toBe(
        de.constellations['Ursa Major (Big Dipper)'].name,
      )
      expect(resolveLocalizedName(de, en, 'UnknownConst', 'Constellation')).toBe('UnknownConst')
      expect(resolveLocalizedName(de, en, 'Sirius', 'Star')).toBe(de.stars.Sirius.name)
      expect(resolveLocalizedName(de, en, 'Sun', 'Star')).toBe(de.bodies.Sun.name)
      expect(resolveLocalizedName(de, en, 'Earth', 'Star')).toBe(de.bodies.Earth.name)
      expect(resolveLocalizedName(de, en, 'UnknownStar', 'Star')).toBe('UnknownStar')

      // Unhinted lookup across all sections
      expect(resolveLocalizedName(de, en, 'Earth')).toBe('Erde')
      expect(resolveLocalizedName(de, en, 'Sirius')).toBe(de.stars.Sirius.name)
      expect(resolveLocalizedName(de, en, 'Orion')).toBe(de.constellations.Orion.name)
      expect(resolveLocalizedName(de, en, 'Hale-Bopp')).toBe(de.comets['Comet Hale-Bopp'].name)
      expect(resolveLocalizedName(de, en, 'Voyager 1')).toBe(de.spacecraft['Voyager 1'].name)
      expect(resolveLocalizedName(de, en, 'CompletelyUnknown')).toBe('CompletelyUnknown')
    })
  })

  describe('resolvePopupKeys', () => {
    it('resolves canonical keys, short aliases, and localized titles/descriptions', () => {
      expect(resolvePopupKeys([en, de], '')).toBeUndefined()
      expect(resolvePopupKeys([en, de], '  trueScale  ')).toEqual({
        titleKey: 'popups.trueScaleTitle',
        descKey: 'popups.trueScaleDesc',
      })
      expect(resolvePopupKeys([en, de], 'popups.meteorsTitle')).toEqual({
        titleKey: 'popups.meteorsTitle',
        descKey: 'popups.meteorsDesc',
      })
      expect(resolvePopupKeys([en, de], en.popups.trueScaleTitle.toUpperCase())).toEqual({
        titleKey: 'popups.trueScaleTitle',
        descKey: 'popups.trueScaleDesc',
      })
      expect(resolvePopupKeys([en, de], de.popups.trueScaleTitle.toLowerCase())).toEqual({
        titleKey: 'popups.trueScaleTitle',
        descKey: 'popups.trueScaleDesc',
      })
      expect(resolvePopupKeys([en, de], de.popups.meteorsDesc)).toEqual({
        titleKey: 'popups.meteorsTitle',
        descKey: 'popups.meteorsDesc',
      })
      expect(resolvePopupKeys([en, de], 'Unmatched Popup')).toBeUndefined()

      // Safely skips malformed entries missing popups
      const withoutPopups = { ...en, popups: undefined as unknown as TranslationSchema['popups'] }
      expect(resolvePopupKeys([withoutPopups, en], en.popups.meteorsTitle)).toEqual({
        titleKey: 'popups.meteorsTitle',
        descKey: 'popups.meteorsDesc',
      })
    })
  })
})
