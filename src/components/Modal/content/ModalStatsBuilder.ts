import { SolarSystemData } from '../../../data/solar-system-data'
import { i18n } from '../../../i18n'
import type {
  CelestialBodyData,
  CometData,
  ConstellationData,
  SpacecraftData,
} from '../../../types'
import type { ModalInputData } from './ModalFormatters'
import {
  createLaunchDateButtonHtml,
  createMissionStatusBannerHtml,
  escapeAttr,
  formatPeriodText,
  formatRadius,
  getMissionStatusNotice,
  shouldShowLaunchDateButton,
} from './ModalFormatters'

interface StatChipDescriptor {
  label: string
  value: string
  tooltipTitle: string
  tooltipText: string
  subValue?: string
}

const MOON_NAMES: ReadonlySet<string> = new Set(
  SolarSystemData.flatMap((planet) => planet.moons?.map((moon) => moon.name) ?? []),
)

function createStatChipHtml(stat: StatChipDescriptor): string {
  const safeLabel = escapeAttr(stat.label)
  const safeValue = escapeAttr(stat.value)
  const safeTitle = escapeAttr(stat.tooltipTitle)
  const safeText = escapeAttr(stat.tooltipText)
  const subHtml = stat.subValue
    ? `<span class="stat-subvalue">${escapeAttr(stat.subValue)}</span>`
    : ''

  return `
    <div class="stat-chip">
      <div class="stat-label-wrap">
        <span class="stat-label">${safeLabel}</span>
        <button type="button" class="info-btn gui-info-icon" aria-label="${safeTitle}" data-title="${safeTitle}" data-text="${safeText}"><span aria-hidden="true">i</span></button>
      </div>
      <span class="stat-value">${safeValue}</span>
      ${subHtml}
    </div>
  `
}

function collectCometStats(comet: CometData, stats: StatChipDescriptor[]): void {
  const displayRadius = comet.displayRadius !== undefined ? comet.displayRadius : comet.radius
  const radiusInfo = formatRadius(displayRadius)
  const smaFormatted = i18n.formatNumber(comet.semiMajorAxis, { maximumFractionDigits: 2 })
  const eccFormatted = i18n.formatNumber(comet.eccentricity, { maximumFractionDigits: 4 })

  stats.push(
    {
      label: i18n.t('modal.labels.radius'),
      value: radiusInfo.value,
      tooltipTitle: i18n.t('modal.tooltipTitles.radius'),
      tooltipText: i18n.t('modal.tooltips.cometRadius'),
    },
    {
      label: i18n.t('modal.labels.semiMajorAxis'),
      value: `${smaFormatted} ${i18n.t('measurement.unitAU') || 'AU'}`,
      tooltipTitle: i18n.t('modal.tooltipTitles.semiMajorAxis'),
      tooltipText: i18n.t('modal.tooltips.semiMajorAxis'),
    },
    {
      label: i18n.t('modal.labels.eccentricity'),
      value: `${eccFormatted}`,
      tooltipTitle: i18n.t('modal.tooltipTitles.eccentricity'),
      tooltipText: i18n.t('modal.tooltips.eccentricity'),
    },
    {
      label: i18n.t('modal.labels.period'),
      value: formatPeriodText(comet.period),
      tooltipTitle: i18n.t('modal.tooltipTitles.period'),
      tooltipText: i18n.t('modal.tooltips.cometPeriod'),
    },
  )
}

function collectBodyStats(body: CelestialBodyData, stats: StatChipDescriptor[]): void {
  const displayRadius = body.displayRadius !== undefined ? body.displayRadius : body.radius
  const isMoon = MOON_NAMES.has(body.name)
  const displayDistance = body.distanceAU ?? body.distance
  const radiusInfo = formatRadius(displayRadius)
  const distFormatted = i18n.formatNumber(displayDistance, { maximumFractionDigits: 3 })

  if (body.name !== 'Earth') {
    stats.push({
      label: i18n.t('modal.labels.radius'),
      value: radiusInfo.value,
      subValue: radiusInfo.subValue,
      tooltipTitle: i18n.t('modal.tooltipTitles.radius'),
      tooltipText: i18n.t('modal.tooltips.radiusEarth'),
    })
  }

  const isSun = body.name === 'Sun' || (body.distance === 0 && body.period === 0 && !isMoon)
  if (!isSun) {
    stats.push(
      {
        label: i18n.t('modal.labels.distance'),
        value: `${distFormatted} ${i18n.t('measurement.unitAU') || 'AU'}`,
        tooltipTitle: i18n.t('modal.tooltipTitles.distance'),
        tooltipText: isMoon
          ? i18n.t('modal.tooltips.distPlanet')
          : i18n.t('modal.tooltips.distSun'),
      },
      {
        label: i18n.t('modal.labels.period'),
        value: formatPeriodText(body.period),
        tooltipTitle: i18n.t('modal.tooltipTitles.period'),
        tooltipText: isMoon
          ? i18n.t('modal.tooltips.orbitPlanet')
          : i18n.t('modal.tooltips.orbitSun'),
      },
    )
  }

  if (body.axialTilt !== undefined) {
    const tiltFormatted = i18n.formatNumber(body.axialTilt, { maximumFractionDigits: 2 })
    stats.push({
      label: i18n.t('modal.labels.axialTilt'),
      value: `${tiltFormatted}°`,
      tooltipTitle: i18n.t('modal.tooltipTitles.axialTilt'),
      tooltipText: i18n.t('modal.tooltips.axialTilt'),
    })
  }
}

function collectConstellationStats(
  constellation: ConstellationData,
  stats: StatChipDescriptor[],
): void {
  if (constellation.stars && constellation.stars.length > 0) {
    stats.push({
      label: i18n.t('modal.labels.stars'),
      value: `${i18n.formatNumber(constellation.stars.length)}`,
      tooltipTitle: i18n.t('modal.tooltipTitles.stars'),
      tooltipText: i18n.t('modal.tooltips.constellationStars'),
    })
  }
  if (constellation.brightestStar) {
    stats.push({
      label: i18n.t('modal.labels.brightest'),
      value: constellation.brightestStar,
      tooltipTitle: i18n.t('modal.tooltipTitles.brightest'),
      tooltipText: i18n.t('modal.tooltips.brightestStar'),
    })
  }
  if (constellation.area) {
    const areaFormatted =
      typeof constellation.area === 'number'
        ? i18n.formatNumber(constellation.area)
        : constellation.area
    stats.push({
      label: i18n.t('modal.labels.area'),
      value: `${areaFormatted} sq°`,
      tooltipTitle: i18n.t('modal.tooltipTitles.area'),
      tooltipText: i18n.t('modal.tooltips.constellationArea'),
    })
  }
  if (constellation.family) {
    const familyName = i18n.getConstellationFamily(constellation.name, constellation.family)
    stats.push({
      label: i18n.t('modal.labels.family'),
      value: familyName,
      tooltipTitle: i18n.t('modal.tooltipTitles.family'),
      tooltipText: i18n.t('modal.tooltips.constellationFamily'),
    })
  }
}

export function buildExtraInfoHtml<TModal>(
  data: ModalInputData<TModal>,
  currentSimDate?: Date | null,
): string {
  const stats: StatChipDescriptor[] = []
  let additionalHtml = ''

  if ('targetBody' in data || 'escaping' in data || 'launchDate' in data) {
    stats.push({
      label: i18n.t('modal.labels.type'),
      value: i18n.t('modal.labels.spacecraftType'),
      tooltipTitle: i18n.t('modal.tooltipTitles.spacecraft'),
      tooltipText: i18n.t('modal.tooltips.spacecraft'),
    })

    const statusNotice = getMissionStatusNotice(data, currentSimDate)
    if (statusNotice) {
      additionalHtml += createMissionStatusBannerHtml(statusNotice)
    }

    if (shouldShowLaunchDateButton(data, currentSimDate)) {
      const sc = data as SpacecraftData
      if (sc.launchDate) {
        additionalHtml += createLaunchDateButtonHtml(sc.launchDate)
      }
    }
  }

  if ('ra' in data && data.ra !== undefined && 'dec' in data && data.dec !== undefined) {
    const raFormatted = i18n.formatNumber(data.ra, { maximumFractionDigits: 2 })
    const decFormatted = i18n.formatNumber(data.dec, { maximumFractionDigits: 2 })
    stats.push(
      {
        label: i18n.t('modal.labels.rightAsc'),
        value: `${raFormatted}h`,
        tooltipTitle: i18n.t('modal.tooltipTitles.rightAsc'),
        tooltipText: i18n.t('modal.tooltips.rightAsc'),
      },
      {
        label: i18n.t('modal.labels.declination'),
        value: `${decFormatted}°`,
        tooltipTitle: i18n.t('modal.tooltipTitles.declination'),
        tooltipText: i18n.t('modal.tooltips.declination'),
      },
    )
  }

  if ('semiMajorAxis' in data) {
    collectCometStats(data as CometData, stats)
  } else if ('radius' in data) {
    collectBodyStats(data as CelestialBodyData, stats)
  } else if ('stars' in data && 'connections' in data) {
    collectConstellationStats(data as ConstellationData, stats)
  }

  const gridHtml =
    stats.length > 0
      ? `<div class="telemetry-grid">${stats.map(createStatChipHtml).join('')}</div>`
      : ''

  return gridHtml + additionalHtml
}
