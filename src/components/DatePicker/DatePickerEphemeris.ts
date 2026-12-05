import { getLocalizedEventName } from '../../data/historical-events'
import { getEphemerisTimeDetails, getSettingOptionInfo } from '../../data/setting-options-data'
import { i18n } from '../../i18n'
import type { HistoricalSpaceEvent } from '../../types'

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

export class DatePickerEphemerisTooltip {
  private readonly portalContainer: HTMLElement | null
  private tooltipEl: HTMLElement | null = null
  private activeTargetEl: HTMLElement | null = null

  constructor(portalContainer: HTMLElement | null) {
    this.portalContainer = portalContainer
  }

  public show(targetEl: HTMLElement): void {
    const info = getSettingOptionInfo('ephemeris')
    if (!info) {
      return
    }
    const details = getEphemerisTimeDetails()
    this.activeTargetEl = targetEl

    if (!this.tooltipEl) {
      const tooltip = document.createElement('div')
      tooltip.className = 'ctrl-info-tooltip datepicker-ephemeris-tooltip'
      tooltip.setAttribute('role', 'tooltip')
      const host = this.portalContainer || document.getElementById('ui-container') || document.body
      host.appendChild(tooltip)
      this.tooltipEl = tooltip
    }

    const tooltip = this.tooltipEl
    tooltip.innerHTML = `
      <div class="ctrl-info-tooltip-header">
        <div class="ctrl-info-tooltip-title-wrap">
          <span class="ctrl-info-tooltip-icon">${info.icon}</span>
          <span class="ctrl-info-tooltip-title">${info.title}</span>
        </div>
      </div>
      <p class="ctrl-info-tooltip-desc">${info.summary}</p>
      <div class="ephemeris-detail-list">
        <div class="ephemeris-detail-item">
          <div class="ephemeris-detail-head">
            <span class="ephemeris-detail-badge">${details.jdBadge}</span>
            <span class="ephemeris-detail-title">${details.jdTitle}</span>
          </div>
          <p class="ephemeris-detail-desc">${details.jdDesc}</p>
        </div>
        <div class="ephemeris-detail-item">
          <div class="ephemeris-detail-head">
            <span class="ephemeris-detail-badge">${details.j2000Badge}</span>
            <span class="ephemeris-detail-title">${details.j2000Title}</span>
          </div>
          <p class="ephemeris-detail-desc">${details.j2000Desc}</p>
        </div>
      </div>
    `

    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const rect = targetEl.getBoundingClientRect()
      const margin = 12
      const maxWidth = Math.max(180, window.innerWidth - margin * 2)
      const measuredW = tooltip.offsetWidth
      const tooltipWidth = Math.min(maxWidth, measuredW > 0 ? measuredW : 330)
      const measuredH = tooltip.offsetHeight
      const tooltipHeight = Math.min(
        window.innerHeight - margin * 2,
        measuredH > 0 ? measuredH : 240,
      )
      const left = Math.max(
        margin,
        Math.min(rect.right - tooltipWidth, window.innerWidth - tooltipWidth - margin),
      )
      let top = rect.bottom + 8
      if (
        top + tooltipHeight > window.innerHeight - margin &&
        rect.top - tooltipHeight - 8 >= margin
      ) {
        top = rect.top - tooltipHeight - 8
      }
      const maxTop = Math.max(margin, window.innerHeight - tooltipHeight - margin)
      top = Math.max(margin, Math.min(top, maxTop))
      tooltip.style.left = `${Math.round(left)}px`
      tooltip.style.top = `${Math.round(top)}px`
    }

    tooltip.classList.add('visible')
  }

  public isVisibleFor(targetEl: HTMLElement): boolean {
    return Boolean(
      this.tooltipEl?.classList.contains('visible') && this.activeTargetEl === targetEl,
    )
  }

  public toggle(targetEl: HTMLElement): void {
    if (this.isVisibleFor(targetEl)) {
      this.hide()
    } else {
      this.show(targetEl)
    }
  }

  public hide(): void {
    if (this.tooltipEl) {
      this.tooltipEl.classList.remove('visible')
    }
  }

  public refreshIfVisible(fallbackTarget?: HTMLElement | null): void {
    if (!this.tooltipEl?.classList.contains('visible')) {
      return
    }
    const target = this.activeTargetEl || fallbackTarget
    if (target) {
      this.show(target)
    }
  }

  public dispose(): void {
    this.hide()
    if (this.tooltipEl?.parentElement) {
      this.tooltipEl.parentElement.removeChild(this.tooltipEl)
      this.tooltipEl = null
    }
    this.activeTargetEl = null
  }
}
