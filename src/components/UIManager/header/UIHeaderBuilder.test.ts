import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { de } from '../../../i18n/locales/de'
import { buildObservatoryHeader, getTargetIcon, updateTargetPillDisplay } from './UIHeaderBuilder'

describe('UIHeaderBuilder', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('resolves distinct SVG icons across stars, moons, constellations, comets, spacecraft, Earth, and planets', () => {
    expect(getTargetIcon('Sun')).toContain('<svg')
    expect(getTargetIcon('Sirius', 'Star')).toBe(getTargetIcon('Sun'))
    expect(getTargetIcon('Moon')).toContain('<svg')
    expect(getTargetIcon('Europa', 'Moon')).toBe(getTargetIcon('Moon'))
    expect(getTargetIcon('Orion', 'Constellation')).toContain('<svg')
    expect(getTargetIcon("Halley's Comet", 'Comet')).toContain('<svg')
    expect(getTargetIcon('Cassini')).toBe(getTargetIcon('ISS'))
    expect(getTargetIcon('JWST')).toBe(getTargetIcon('Voyager 1'))
    expect(getTargetIcon('Apollo 11')).toBe(getTargetIcon('Sputnik 1'))
    expect(getTargetIcon('Earth')).toContain('<svg')
    expect(getTargetIcon('Mars')).toContain('<svg')
    expect(getTargetIcon('Earth')).not.toBe(getTargetIcon('Mars'))
  })

  it('builds a keyboard-operable brand button and updates localized header labels', () => {
    const onBrandClick = vi.fn()
    const onSlotAddClick = vi.fn()
    const onControlsClick = vi.fn()

    const header = buildObservatoryHeader({
      initialTargetName: 'Earth',
      typeSelect: document.createElement('select'),
      bodySelect: document.createElement('select'),
      datePanel: document.createElement('div'),
      headerSlotContext: {},
      onBrandClick,
      onSlotAddClick,
      onControlsClick,
    })

    const brand = header.menuContainer.querySelector<HTMLButtonElement>('button.obs-brand')
    expect(brand).not.toBeNull()
    expect(brand!.type).toBe('button')
    expect(brand!.title).toBe('Solar System — Deep Space Astronomical Observatory')

    brand!.click()
    expect(onBrandClick).toHaveBeenCalledTimes(1)

    header.slotAddBtn.click()
    expect(onSlotAddClick).toHaveBeenCalledTimes(1)

    header.controlsBtn.click()
    expect(onControlsClick).toHaveBeenCalledTimes(1)

    // Null guard on updateTargetPillDisplay
    expect(() => updateTargetPillDisplay(null, 'Earth')).not.toThrow()

    // Translations update brand title, controls label, and target pill
    i18n.setLanguage('de')
    header.updateTranslations('Mars')
    expect(brand!.title).toBe(`Solar System — ${de.loading.subtitle}`)
    expect(header.controlsBtn.querySelector('.ctrl-label')?.textContent).toBe(de.ui.controls)
    expect(header.targetPill.querySelector('.target-name')?.textContent).toBe('Mars')

    header.languageSwitcher.dispose()
  })
})
