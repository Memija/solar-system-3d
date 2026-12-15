import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../i18n'
import type { SupportedLanguage } from '../i18n/types'
import type { TelemetryMetricKey } from '../types'
import {
  buildTelemetryDetailListHtml,
  EPHEMERIS_TIME_DETAILS,
  getEphemerisTimeDetails,
  getTelemetryMetricDetails,
  TELEMETRY_METRIC_DETAILS,
} from './telemetry-details'

const ALL_LOCALES: SupportedLanguage[] = ['en', 'bs', 'sr', 'de', 'id', 'pl']
const METRIC_KEYS: TelemetryMetricKey[] = ['fps', 'ms', 'calls', 'tris', 'tex', 'mem']

describe('telemetry-details', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('defines complete ephemeris and telemetry copy across all 6 locales without truncated German compounds', () => {
    for (const lang of ALL_LOCALES) {
      const eph = EPHEMERIS_TIME_DETAILS[lang]
      expect(eph).toBeDefined()
      for (const value of Object.values(eph)) {
        expect(value.trim().length).toBeGreaterThan(0)
        expect(value).not.toContain('Solar System 3D')
        if (lang === 'de') {
          expect(value).not.toMatch(/[A-Za-zÄÖÜäöüß]-(?:,|\s+(?:und|oder|bzw|sowie)\b)/)
        }
      }

      const metrics = TELEMETRY_METRIC_DETAILS[lang]
      expect(Object.keys(metrics)).toEqual(METRIC_KEYS)
      for (const key of METRIC_KEYS) {
        const item = metrics[key]
        expect(item.key).toBe(key)
        expect(item.badge.trim().length).toBeGreaterThan(0)
        expect(item.title.trim().length).toBeGreaterThan(0)
        expect(item.desc.trim().length).toBeGreaterThan(0)
        if (lang === 'de') {
          expect(item.desc).not.toMatch(/[A-Za-zÄÖÜäöüß]-(?:,|\s+(?:und|oder|bzw|sowie)\b)/)
        }
      }
    }
  })

  it('resolves ephemeris and telemetry details for active locale and falls back to English for unknown codes', () => {
    for (const lang of ALL_LOCALES) {
      i18n.setLanguage(lang)
      expect(getEphemerisTimeDetails()).toBe(EPHEMERIS_TIME_DETAILS[lang])
      expect(getTelemetryMetricDetails()).toBe(TELEMETRY_METRIC_DETAILS[lang])
    }

    vi.spyOn(i18n, 'currentLanguage', 'get').mockReturnValue('fr')
    expect(getEphemerisTimeDetails()).toBe(EPHEMERIS_TIME_DETAILS.en)
    expect(getTelemetryMetricDetails()).toBe(TELEMETRY_METRIC_DETAILS.en)

    vi.spyOn(i18n, 'currentLanguage', 'get').mockReturnValue('toString')
    expect(getEphemerisTimeDetails()).toBe(EPHEMERIS_TIME_DETAILS.en)
    expect(getTelemetryMetricDetails()).toBe(TELEMETRY_METRIC_DETAILS.en)
  })

  it('builds localized telemetry detail HTML with all 6 metrics and no inline styles', () => {
    i18n.setLanguage('de')
    const html = buildTelemetryDetailListHtml()
    expect(html).not.toContain('style=')

    const container = document.createElement('div')
    container.innerHTML = html
    const items = container.querySelectorAll('.telemetry-detail-item')
    expect(items).toHaveLength(METRIC_KEYS.length)

    METRIC_KEYS.forEach((key, idx) => {
      const item = items[idx]
      expect(item.getAttribute('data-metric')).toBe(key)
      expect(item.querySelector('.ephemeris-detail-badge')?.textContent).toBe(
        TELEMETRY_METRIC_DETAILS.de[key].badge,
      )
      expect(item.querySelector('.ephemeris-detail-title')?.textContent).toBe(
        TELEMETRY_METRIC_DETAILS.de[key].title,
      )
      expect(item.querySelector('.ephemeris-detail-desc')?.textContent).toBe(
        TELEMETRY_METRIC_DETAILS.de[key].desc,
      )
    })
  })
})
