import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import {
  AU_SCENE_UNITS,
  DAYS_PER_YEAR,
  daysPerSecondToTimeScale,
  DEFAULT_TIME_SCALE,
  EARTH_YEAR_SIM_SECONDS,
  easeInOutCubic,
  easeInOutQuad,
  formatTimeSpeed,
  getSimTimePassedForDate,
  REALISTIC_TIME_SCALE,
  SOLAR_LIGHT_INTENSITY,
  SPEED_PRESETS,
  timeScaleToDaysPerSecond,
  YEAR_MS,
} from './SceneTypes'

describe('SceneTypes', () => {
  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('exposes consistent astronomical constants and round-trip speed conversions', () => {
    expect(AU_SCENE_UNITS).toBe(130)
    expect(DAYS_PER_YEAR).toBe(365.25)
    expect(YEAR_MS).toBe(DAYS_PER_YEAR * 86_400_000)
    expect(EARTH_YEAR_SIM_SECONDS).toBeCloseTo(4 * Math.PI, 10)
    expect(SOLAR_LIGHT_INTENSITY.pointRealistic).toBeGreaterThan(
      SOLAR_LIGHT_INTENSITY.ambientRealistic,
    )
    expect(DEFAULT_TIME_SCALE).toBe(SPEED_PRESETS.realTime)
    expect(REALISTIC_TIME_SCALE).toBe(SPEED_PRESETS.oneDay)

    expect(timeScaleToDaysPerSecond(daysPerSecondToTimeScale(14))).toBeCloseTo(14, 10)
    expect(timeScaleToDaysPerSecond(SPEED_PRESETS.oneWeek)).toBeCloseTo(7, 10)
  })

  it('computes elapsed simulation seconds relative to J2000 baseDate', () => {
    const base = new Date(Date.UTC(2000, 0, 1, 12, 0, 0))
    const oneYearLater = new Date(base.getTime() + YEAR_MS)
    const halfYearBefore = new Date(base.getTime() - YEAR_MS * 0.5)

    expect(getSimTimePassedForDate(base, base)).toBe(0)
    expect(getSimTimePassedForDate(oneYearLater, base)).toBeCloseTo(EARTH_YEAR_SIM_SECONDS, 10)
    expect(getSimTimePassedForDate(halfYearBefore, base)).toBeCloseTo(
      -EARTH_YEAR_SIM_SECONDS * 0.5,
      10,
    )
  })

  it('evaluates quadratic and cubic ease-in-out symmetrically at endpoints and midpoint', () => {
    expect(easeInOutQuad(0)).toBe(0)
    expect(easeInOutQuad(0.25)).toBeCloseTo(0.125, 10)
    expect(easeInOutQuad(0.5)).toBeCloseTo(0.5, 10)
    expect(easeInOutQuad(0.75)).toBeCloseTo(0.875, 10)
    expect(easeInOutQuad(1)).toBe(1)

    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625, 10)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10)
    expect(easeInOutCubic(0.75)).toBeCloseTo(0.9375, 10)
    expect(easeInOutCubic(1)).toBe(1)
  })

  it('formats simulation speed across all tiers in English and localized German', () => {
    i18n.setLanguage('en')
    expect(formatTimeSpeed(0)).toBe('Paused')
    expect(formatTimeSpeed(SPEED_PRESETS.realTime)).toBe('Real-Time (1:1)')
    expect(formatTimeSpeed(daysPerSecondToTimeScale(0.001))).toContain('min/s')
    expect(formatTimeSpeed(SPEED_PRESETS.oneHour)).toBe('1.0 hr/s')
    expect(formatTimeSpeed(SPEED_PRESETS.oneDay)).toBe('1.0 day/s')
    expect(formatTimeSpeed(SPEED_PRESETS.oneWeek)).toBe('1.0 wk/s')
    expect(formatTimeSpeed(SPEED_PRESETS.oneMonth)).toBe('1.0 mo/s')

    i18n.setLanguage('de')
    expect(formatTimeSpeed(0)).not.toBe('Paused')
    expect(formatTimeSpeed(SPEED_PRESETS.realTime)).toBeTruthy()
    expect(formatTimeSpeed(daysPerSecondToTimeScale(0.001))).toContain(',')
    expect(formatTimeSpeed(SPEED_PRESETS.oneHour)).toContain(',')
    expect(formatTimeSpeed(SPEED_PRESETS.oneDay)).toContain(',')
    expect(formatTimeSpeed(SPEED_PRESETS.oneWeek)).toContain(',')
    expect(formatTimeSpeed(SPEED_PRESETS.oneMonth)).toContain(',')
  })
})
