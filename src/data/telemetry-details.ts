import { i18n, isSupportedLanguage } from '../i18n'
import type { SupportedLanguage } from '../i18n/types'
import type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
} from '../types'
import { EPHEMERIS_TIME_DETAILS } from './telemetry/ephemeris-time-details'
import { TELEMETRY_METRIC_DETAILS } from './telemetry/telemetry-metric-details'

export { EPHEMERIS_TIME_DETAILS, TELEMETRY_METRIC_DETAILS }
export type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
}

function resolveTelemetryLanguage(): SupportedLanguage {
  const currentLang = i18n.currentLanguage
  return isSupportedLanguage(currentLang) ? currentLang : 'en'
}

export function getEphemerisTimeDetails(): EphemerisTimeDetails {
  return EPHEMERIS_TIME_DETAILS[resolveTelemetryLanguage()]
}

export function getTelemetryMetricDetails(): TelemetryMetricDetails {
  return TELEMETRY_METRIC_DETAILS[resolveTelemetryLanguage()]
}

export function buildTelemetryDetailListHtml(): string {
  const details = getTelemetryMetricDetails()
  const items = [details.fps, details.ms, details.calls, details.tris, details.tex, details.mem]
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
