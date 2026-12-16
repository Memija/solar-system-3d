import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import { de } from '../../../i18n/locales/de'
import { getOrbitalVelocity, UITelemetryTicker } from './UITelemetryTicker'

describe('UITelemetryTicker', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('resolves orbital velocities and localized labels across Sun, planets, spacecraft, comets, and fallbacks', () => {
    expect(getOrbitalVelocity('')).toEqual({ speedKmS: 29.8, label: 'Earth' })
    expect(getOrbitalVelocity('Sun').speedKmS).toBe(220)
    expect(getOrbitalVelocity('Sun').label).toContain('Milky Way')
    expect(getOrbitalVelocity('Mercury').speedKmS).toBe(47.4)
    expect(getOrbitalVelocity('UnknownExoplanet')).toEqual({
      speedKmS: 29.8,
      label: 'UnknownExoplanet',
    })

    // German localization must NOT be masked by English canonical fallbacks
    i18n.setLanguage('de')
    expect(getOrbitalVelocity('ISS')).toEqual({
      speedKmS: 7.7,
      label: de.spacecraft['ISS (International Space Station)'].name,
    })
    expect(getOrbitalVelocity('Hubble Space Telescope')).toEqual({
      speedKmS: 7.6,
      label: de.spacecraft['Hubble Space Telescope'].name,
    })
    expect(getOrbitalVelocity('Voyager 2')).toEqual({
      speedKmS: 15.4,
      label: de.spacecraft['Voyager 2'].name,
    })
    expect(getOrbitalVelocity('Voyager 1')).toEqual({
      speedKmS: 17.0,
      label: de.spacecraft['Voyager 1'].name,
    })
    expect(getOrbitalVelocity("Halley's Comet")).toEqual({
      speedKmS: 54.6,
      label: de.comets["Halley's Comet"].name,
    })
    expect(getOrbitalVelocity('Hale-Bopp')).toEqual({
      speedKmS: 44.0,
      label: de.comets['Comet Hale-Bopp'].name,
    })
  })

  it('tracks accumulated orbital distance, switches formatting past 1000 km, and refreshes translations', () => {
    const ticker = new UITelemetryTicker()
    expect(ticker.element.style.display).toBe('none')

    // Non-real-time keeps ticker hidden while syncing timestamp
    const t0 = new Date('2026-06-01T00:00:00Z')
    ticker.update(false, t0, 'Earth', 100)
    expect(ticker.element.style.display).toBe('none')
    ticker.updateTranslations('Earth') // No-op when hidden

    // Real-time shows ticker and accumulates elapsed distance
    ticker.update(true, t0, 'Earth', 200)
    expect(ticker.element.style.display).toBe('flex')
    expect(ticker.element.querySelector('.ticker-body')?.textContent).toBe('Earth')
    expect(ticker.element.querySelector('.ticker-speed')?.textContent).toBe('29.8 km/s')

    // Advance 2 seconds at 29.8 km/s -> +59.6 km
    const t1 = new Date(t0.getTime() + 2000)
    ticker.update(true, t1, 'Earth', 400)
    expect(ticker.element.querySelector('.ticker-dist')?.textContent).toContain('59.6 km')

    // Large time jump (>= 5s) is ignored to prevent warp spikes
    const tJump = new Date(t1.getTime() + 60_000)
    ticker.update(true, tJump, 'Earth', 600)
    expect(ticker.element.querySelector('.ticker-dist')?.textContent).toContain('59.6 km')

    // Accumulate past 1000 km using Sun (220 km/s) across 5 × 1s steps
    ticker.syncDateMs(tJump.getTime())
    ticker.update(true, tJump, 'Sun', 700)
    let cur = tJump.getTime()
    for (let i = 1; i <= 5; i++) {
      cur += 1000
      ticker.update(true, new Date(cur), 'Sun', 700 + i * 150)
    }
    expect(ticker.element.querySelector('.ticker-dist')?.textContent).toMatch(/1,160 km|1,159 km/)

    // Language switch updates body, speed, and distance formatting
    i18n.setLanguage('de')
    ticker.updateTranslations('Earth')
    expect(ticker.element.querySelector('.ticker-body')?.textContent).toBe('Erde')
    expect(ticker.element.querySelector('.ticker-speed')?.textContent).toBe('29,8 km/s')

    // Reset cache and hide cleanly
    ticker.resetCache()
    ticker.update(false, null, 'Earth', 2000)
    expect(ticker.element.style.display).toBe('none')
  })
})
