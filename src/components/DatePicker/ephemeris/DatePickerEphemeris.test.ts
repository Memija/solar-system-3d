import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { HISTORICAL_SPACE_EVENTS } from '../../../data/historical-events'
import { i18n } from '../../../i18n'
import type { HistoricalSpaceEvent } from '../../../types'
import {
  clampEphemerisYear,
  formatHeroBannerDate,
  formatHeroJdReadout,
  formatYear,
  getJulianDate,
  getShortChipLabel,
  isValidEphemerisDate,
  MAX_EPHEMERIS_YEAR,
  parseYearInput,
  tr,
} from './DatePickerEphemeris'

describe('DatePickerEphemeris', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('clamps ephemeris years and validates dates within range', () => {
    expect(clampEphemerisYear(2026)).toBe(2026)
    expect(clampEphemerisYear(MAX_EPHEMERIS_YEAR + 500)).toBe(MAX_EPHEMERIS_YEAR)
    expect(clampEphemerisYear(-MAX_EPHEMERIS_YEAR - 500)).toBe(-MAX_EPHEMERIS_YEAR)

    expect(isValidEphemerisDate(new Date('invalid'))).toBe(false)
    expect(isValidEphemerisDate(new Date(Date.UTC(2026, 0, 1)))).toBe(true)
    expect(isValidEphemerisDate(new Date(Date.UTC(150_000, 0, 1)))).toBe(false)
  })

  it('computes Julian Date accurately at J2000.0 and formats hero readouts across locales', () => {
    const j2000 = new Date('2000-01-01T12:00:00Z')
    expect(getJulianDate(j2000)).toBeCloseTo(2451545.0, 6)
    expect(formatHeroBannerDate(j2000)).toBe('1 January 2000')
    expect(formatHeroJdReadout(j2000)).toBe('JD 2451545.0  •  J2000 +0.0d')

    const beforeJ2000 = new Date('1999-12-31T12:00:00Z')
    expect(formatHeroJdReadout(beforeJ2000)).toBe('JD 2451544.0  •  J2000 -1.0d')

    i18n.setLanguage('de')
    expect(formatHeroJdReadout(beforeJ2000)).toContain('-1,0T')
  })

  it('formats and parses AD, negative, BC, localized BC, zero-BC, and invalid year inputs', () => {
    expect(formatYear(2026)).toBe('2026')
    expect(formatYear(0)).toBe('1 BC')
    expect(formatYear(-43)).toBe('44 BC')

    expect(parseYearInput('')).toBeNull()
    expect(parseYearInput('not-a-year')).toBeNull()
    expect(parseYearInput('2026')).toBe(2026)
    expect(parseYearInput('-500')).toBe(-500)
    expect(parseYearInput('44 BC')).toBe(-43)
    expect(parseYearInput('1 BC')).toBe(0)
    expect(parseYearInput('0 BC')).toBe(0)
    expect(parseYearInput('999999999')).toBe(MAX_EPHEMERIS_YEAR)

    i18n.setLanguage('de')
    expect(parseYearInput('45 v. Chr.')).toBe(-44)
  })

  it('resolves translations with fallback and derives short milestone chip labels', () => {
    expect(tr('datepicker.bc', 'FALLBACK')).toBe('BC')
    expect(tr('datepicker.nonexistentKeyXYZ', 'FALLBACK')).toBe('FALLBACK')

    const known = HISTORICAL_SPACE_EVENTS.find((e) => e.id === 'iss')!
    expect(getShortChipLabel(known)).toBe('ISS')

    const synthetic: HistoricalSpaceEvent = {
      id: 'synthetic-mission' as HistoricalSpaceEvent['id'],
      name: 'Kepler Space Telescope Launch',
      impact: 'Exoplanet survey',
      iconName: 'rocket',
      date: new Date('2009-03-07T03:49:00Z'),
    }
    expect(getShortChipLabel(synthetic)).toBe('Kepler')
  })
})
