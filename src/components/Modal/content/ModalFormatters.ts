import { HISTORICAL_SPACE_EVENTS } from '../../../data/historical-events'
import { i18n } from '../../../i18n'
import type { CelestialModalData, CustomModalData } from '../../../types'

export type ModalInputData<TModal = unknown> = CelestialModalData | CustomModalData<TModal>

export interface MissionStatusNotice {
  kind: 'ended' | 'prelaunch'
  text: string
}

const EARTH_RADIUS_KM = 6371
const SHORT_MISSION_WINDOW_MS = 14 * 86_400_000
const SAFE_LINK_PROTOCOL = /^(?:https?:\/\/|\/(?!\/)|#)/i

export function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Allows only `https://`, `http://`, same-origin `/...` paths, or `#...` anchors
 * so untrusted link fields cannot inject `javascript:` or `data:` URLs.
 */
export function sanitizeLinkUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed || !SAFE_LINK_PROTOCOL.test(trimmed)) {
    return '#'
  }
  return trimmed
}

export function formatImageUrl(url: string): string {
  if (!url) {
    return ''
  }
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url
  }
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`
  const cleanUrl = url.startsWith('/') ? url.slice(1) : url
  return `${base}${cleanUrl}`
}

export function isSameUtcDate(a: Date, b: Date): boolean {
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return false
  }
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  )
}

export function formatLaunchDateLabel(launchDateStr: string): string {
  const parsed = new Date(launchDateStr)
  if (Number.isNaN(parsed.getTime())) {
    return launchDateStr
  }
  const yyyy = String(parsed.getUTCFullYear()).padStart(4, '0')
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(parsed.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function shouldShowLaunchDateButton<TModal>(
  data: ModalInputData<TModal>,
  currentSimDate?: Date | null,
): boolean {
  if (!('launchDate' in data) || !data.launchDate) {
    return false
  }
  const launchDateObj = new Date(data.launchDate)
  if (Number.isNaN(launchDateObj.getTime())) {
    return false
  }

  if (!(currentSimDate instanceof Date) || Number.isNaN(currentSimDate.getTime())) {
    return true
  }

  if (isSameUtcDate(currentSimDate, launchDateObj)) {
    return false
  }

  if (
    HISTORICAL_SPACE_EVENTS.some(
      (evt) => evt.target === data.name && isSameUtcDate(currentSimDate, evt.date),
    )
  ) {
    return false
  }

  if ('endDate' in data && data.endDate) {
    const endDateObj = new Date(data.endDate)
    if (
      !Number.isNaN(endDateObj.getTime()) &&
      endDateObj.getTime() - launchDateObj.getTime() <= SHORT_MISSION_WINDOW_MS
    ) {
      const launchUtcDayStart = Date.UTC(
        launchDateObj.getUTCFullYear(),
        launchDateObj.getUTCMonth(),
        launchDateObj.getUTCDate(),
      )
      const endUtcDayEnd = Date.UTC(
        endDateObj.getUTCFullYear(),
        endDateObj.getUTCMonth(),
        endDateObj.getUTCDate(),
        23,
        59,
        59,
        999,
      )
      const curMs = currentSimDate.getTime()
      if (curMs >= launchUtcDayStart && curMs <= endUtcDayEnd) {
        return false
      }
    }
  }

  return true
}

export function getMissionStatusNotice<TModal>(
  data: ModalInputData<TModal>,
  currentSimDate?: Date | null,
): MissionStatusNotice | null {
  if (!(currentSimDate instanceof Date) || Number.isNaN(currentSimDate.getTime())) {
    return null
  }
  const curMs = currentSimDate.getTime()

  if ('endDate' in data && data.endDate) {
    const endObj = new Date(data.endDate)
    if (!Number.isNaN(endObj.getTime()) && curMs > endObj.getTime()) {
      const formatted = formatLaunchDateLabel(data.endDate)
      const msg = i18n.t('journey.missionEndedNotice', { date: formatted })
      return {
        kind: 'ended',
        text:
          msg && msg !== 'journey.missionEndedNotice'
            ? msg
            : `Mission ended on ${formatted} — not in space on the selected date.`,
      }
    }
  }

  if ('launchDate' in data && data.launchDate) {
    const launchObj = new Date(data.launchDate)
    if (!Number.isNaN(launchObj.getTime()) && curMs < launchObj.getTime()) {
      const formatted = formatLaunchDateLabel(data.launchDate)
      const msg = i18n.t('journey.notYetLaunchedNotice', { date: formatted })
      return {
        kind: 'prelaunch',
        text:
          msg && msg !== 'journey.notYetLaunchedNotice'
            ? msg
            : `Not yet launched (${formatted}) — not in space on the selected date.`,
      }
    }
  }

  return null
}

export function createLaunchDateButtonHtml(launchDate: string): string {
  const formatted = formatLaunchDateLabel(launchDate)
  const label = escapeAttr(i18n.t('ui.jumpToDate', { date: formatted }))
  return `<button type="button" class="jump-to-date-btn" data-date="${escapeAttr(launchDate)}">${label}</button>`
}

export function createMissionStatusBannerHtml(notice: MissionStatusNotice): string {
  return `<div class="mission-status-banner is-${notice.kind}">${escapeAttr(notice.text)}</div>`
}

export function formatPeriodText(years: number): string {
  const yr = i18n.t('modal.periodUnits.year')
  const m = i18n.t('modal.periodUnits.month')
  const d = i18n.t('modal.periodUnits.day')
  const absYears = Math.abs(years)

  if (absYears >= 1 || absYears === 0) {
    return `${i18n.formatNumber(absYears, { maximumFractionDigits: 2 })} ${yr}`
  }

  const totalDays = absYears * 365.25
  const months = Math.floor(totalDays / 30.4375)
  const days = Math.round(totalDays - months * 30.4375)

  const parts: string[] = []
  if (months > 0) {
    parts.push(`${i18n.formatNumber(months)}${m}`)
  }
  if (days > 0) {
    parts.push(`${i18n.formatNumber(days)}${d}`)
  }

  if (parts.length === 0) {
    return `${i18n.formatNumber(absYears, { maximumFractionDigits: 2 })} ${yr}`
  }

  return parts.join(' ')
}

export function formatRadius(displayRadius: number): { value: string; subValue: string } {
  const km = displayRadius * EARTH_RADIUS_KM
  let valueStr: string

  if (km >= 1000) {
    valueStr = `${i18n.formatNumber(Math.round(km))} km`
  } else if (km >= 10) {
    valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} km`
  } else if (km >= 1) {
    valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
  } else {
    valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`
  }

  const earthName = i18n.t('bodies.Earth.name')
  let ratioStr: string
  if (displayRadius >= 100) {
    ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} × ${earthName}`
  } else if (displayRadius === 1) {
    ratioStr = `${i18n.formatNumber(1, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} × ${earthName}`
  } else if (displayRadius >= 0.05) {
    ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} × ${earthName}`
  } else if (displayRadius < 0.005) {
    ratioStr = `< ${i18n.formatNumber(0.01, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} × ${earthName}`
  } else {
    ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} × ${earthName}`
  }

  return { value: valueStr, subValue: ratioStr }
}
