import { getLocalizedEventName } from '../../../data/historical-events'
import { i18n } from '../../../i18n'
import type { HistoricalSpaceEvent } from '../../../types'

const MS_PER_DAY = 86_400_000
const UNIX_EPOCH_JD = 2440587.5
const J2000_JD = 2451545.0
export const MAX_EPHEMERIS_YEAR = 100_000

export function clampEphemerisYear(year: number): number {
  return Math.max(-MAX_EPHEMERIS_YEAR, Math.min(MAX_EPHEMERIS_YEAR, year))
}

export function isValidEphemerisDate(date: Date): boolean {
  const t = date.getTime()
  if (Number.isNaN(t)) {
    return false
  }
  const y = date.getUTCFullYear()
  return y >= -MAX_EPHEMERIS_YEAR && y <= MAX_EPHEMERIS_YEAR
}

export function getJulianDate(d: Date): number {
  return d.getTime() / MS_PER_DAY + UNIX_EPOCH_JD
}

export function tr(
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
): string {
  const val = i18n.t(key, params)
  return val && val !== key ? val : fallback
}

export function formatYear(year: number): string {
  const bc = i18n.t('datepicker.bc') || 'BC'
  return year <= 0 ? `${Math.abs(year) + 1} ${bc}` : year.toString()
}

export function parseYearInput(rawInput: string): number | null {
  const raw = rawInput.trim()
  if (!raw) {
    return null
  }
  const bcToken = (i18n.t('datepicker.bc') || 'BC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const isBC = new RegExp(`(bc|${bcToken})`, 'i').test(raw)
  const isNegative = !isBC && raw.startsWith('-')
  const num = parseInt(raw.replace(/[^0-9]/g, ''), 10)
  if (Number.isNaN(num)) {
    return null
  }
  const parsedYear = (isBC ? 1 - Math.max(1, num) : isNegative ? -num : num) || 0
  return clampEphemerisYear(parsedYear)
}

export function getShortChipLabel(evt: HistoricalSpaceEvent): string {
  const shortKey = `datepicker.milestones.${evt.id}.shortName`
  const shortVal = i18n.t(shortKey)
  if (shortVal && shortVal !== shortKey) {
    return shortVal
  }
  const locName = getLocalizedEventName(evt)
  return locName
    .replace(/ Launch| Moon Landing| First Module/gi, '')
    .replace(/\s*Space Telescope|\s*Telescope/gi, '')
    .trim()
}

export function formatHeroBannerDate(date: Date): string {
  const months = i18n.getMonths()
  const mName = months[date.getUTCMonth()] || ''
  const yName = formatYear(date.getUTCFullYear())
  const dNum = date.getUTCDate()
  return `${dNum} ${mName} ${yName}`
}

export function formatHeroJdReadout(date: Date): string {
  const jd = getJulianDate(date)
  const j2000d = jd - J2000_JD
  const sign = j2000d >= 0 ? '+' : ''
  const jdAbbrev = tr('datepicker.julianDayAbbrev', 'JD')
  const dayUnit = tr('datepicker.stepUnits.day', 'd')
  const isEn = i18n.currentLanguage === 'en'
  const jdStr = isEn
    ? jd.toFixed(1)
    : i18n.formatNumber(jd, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
        useGrouping: false,
      })
  const j2000Str = isEn
    ? j2000d.toFixed(1)
    : i18n.formatNumber(j2000d, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
        useGrouping: false,
      })
  return `${jdAbbrev} ${jdStr}  •  J2000 ${sign}${j2000Str}${dayUnit}`
}
