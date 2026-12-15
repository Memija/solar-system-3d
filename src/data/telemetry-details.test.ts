import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../i18n'
import { bs } from '../i18n/locales/bs'
import { de } from '../i18n/locales/de'
import { en } from '../i18n/locales/en'
import { id } from '../i18n/locales/id'
import { pl } from '../i18n/locales/pl'
import { sr } from '../i18n/locales/sr'
import type { SupportedLanguage, TranslationSchema } from '../i18n/types'
import type { TelemetryMetricKey } from '../types'
import {
  buildTelemetryDetailListHtml,
  getEphemerisTimeDetails,
  getTelemetryMetricDetails,
} from './telemetry-details'

const LOCALE_DICTS: Record<SupportedLanguage, TranslationSchema> = {
  en,
  bs,
  sr,
  de,
  id,
  pl,
}
const ALL_LOCALES: SupportedLanguage[] = ['en', 'bs', 'sr', 'de', 'id', 'pl']
const METRIC_KEYS: TelemetryMetricKey[] = ['fps', 'ms', 'calls', 'tris', 'tex', 'mem']

describe('telemetry-details', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('resolves ephemeris and telemetry details from i18n across all 6 locales', () => {
    for (const lang of ALL_LOCALES) {
      i18n.setLanguage(lang)
      const dict = LOCALE_DICTS[lang]

      expect(getEphemerisTimeDetails()).toEqual(dict.ephemerisTime)

      const metrics = getTelemetryMetricDetails()
      expect(Object.keys(metrics)).toEqual(METRIC_KEYS)
      for (const key of METRIC_KEYS) {
        expect(metrics[key].key).toBe(key)
        expect(metrics[key].badge.trim().length).toBeGreaterThan(0)
        expect(metrics[key].title).toBe(dict.telemetryMetrics[key].title)
        expect(metrics[key].desc).toBe(dict.telemetryMetrics[key].desc)
      }
    }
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
      expect(item.querySelector('.ephemeris-detail-title')?.textContent).toBe(
        de.telemetryMetrics[key].title,
      )
      expect(item.querySelector('.ephemeris-detail-desc')?.textContent).toBe(
        de.telemetryMetrics[key].desc,
      )
    })
  })
})
