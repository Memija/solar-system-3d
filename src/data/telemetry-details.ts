import { i18n } from '../i18n'
import type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
} from '../types'

export type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
}

const TELEMETRY_METRIC_ORDER: readonly TelemetryMetricKey[] = [
  'fps',
  'ms',
  'calls',
  'tris',
  'tex',
  'mem',
]

const TELEMETRY_METRIC_BADGES: Record<TelemetryMetricKey, string> = {
  fps: 'FPS',
  ms: 'ms',
  calls: 'Calls',
  tris: 'Tris',
  tex: 'Tex',
  mem: 'Mem',
}

export function getEphemerisTimeDetails(): EphemerisTimeDetails {
  return {
    jdBadge: i18n.t('ephemerisTime.jdBadge'),
    jdTitle: i18n.t('ephemerisTime.jdTitle'),
    jdDesc: i18n.t('ephemerisTime.jdDesc'),
    j2000Badge: i18n.t('ephemerisTime.j2000Badge'),
    j2000Title: i18n.t('ephemerisTime.j2000Title'),
    j2000Desc: i18n.t('ephemerisTime.j2000Desc'),
  }
}

export function getTelemetryMetricDetails(): TelemetryMetricDetails {
  return TELEMETRY_METRIC_ORDER.reduce((acc, key) => {
    acc[key] = {
      key,
      badge: TELEMETRY_METRIC_BADGES[key],
      title: i18n.t(`telemetryMetrics.${key}.title`),
      desc: i18n.t(`telemetryMetrics.${key}.desc`),
    }
    return acc
  }, {} as TelemetryMetricDetails)
}

export function buildTelemetryDetailListHtml(): string {
  const details = getTelemetryMetricDetails()
  const items = TELEMETRY_METRIC_ORDER.map((key) => details[key])
  return `
        <div class="ephemeris-detail-list telemetry-detail-list">
            ${items
              .map(
                (item) => `
                <div class="ephemeris-detail-item telemetry-detail-item" data-metric="${item.key}">
                    <div class="ephemeris-detail-head">
                        <span class="ephemeris-detail-badge" data-metric="${item.key}">${item.badge}</span>
                        <span class="ephemeris-detail-title">${item.title}</span>
                    </div>
                    <p class="ephemeris-detail-desc">${item.desc}</p>
                </div>`,
              )
              .join('')}
        </div>
    `
}
