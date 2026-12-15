import { SolarSystemData } from '../../data/solar-system-data'
import { i18n } from '../../i18n'
import type {
  CelestialBodyData,
  CometData,
  ConstellationData,
  CustomModalData,
  LinkData,
  SpacecraftData,
} from '../../types'
import type { ModalInputData } from './ModalFormatters'
import {
  createLaunchDateButtonHtml,
  createMissionStatusBannerHtml,
  escapeAttr,
  formatImageUrl,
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

export function buildGalleryHtml<TModal>(
  data: ModalInputData<TModal>,
  displayName?: string,
): string {
  const altBase = displayName || data.name
  if (data.images && data.images.length > 0) {
    const total = data.images.length
    const imagesHtml = data.images
      .map((img: string, index: number) => {
        const altText = total > 1 ? `${altBase} (${index + 1}/${total})` : altBase
        return `
          <img src="${formatImageUrl(img)}" alt="${escapeAttr(altText)}" class="gallery-img" data-index="${index}">
        `
      })
      .join('')

    const navHtml =
      total > 1
        ? `
          <button type="button" class="gallery-btn prev-btn" aria-label="${escapeAttr(i18n.t('modal.prevImageAria') || 'Previous image')}"><span aria-hidden="true">❮</span></button>
          <button type="button" class="gallery-btn next-btn" aria-label="${escapeAttr(i18n.t('modal.nextImageAria') || 'Next image')}"><span aria-hidden="true">❯</span></button>
        `
        : ''

    return `<div class="gallery-container">${imagesHtml}${navHtml}</div>`
  }
  if (data.imageUrl) {
    return `<div class="gallery-container"><img src="${formatImageUrl(data.imageUrl)}" alt="${escapeAttr(altBase)}" class="gallery-img"></div>`
  }
  return ''
}

export function buildLinksHtml<TModal>(data: ModalInputData<TModal>): string {
  if (data.links && data.links.length > 0) {
    const sortedLinks: LinkData[] = [...data.links].sort((a, b) => a.title.localeCompare(b.title))
    return `
      <div class="modal-links-section">
        <h3>${i18n.t('modal.resourcesHeader')}</h3>
        <ul>
          ${sortedLinks
            .map(
              (link) => `
                <li>
                  <a href="${escapeAttr(link.url)}" target="_blank" rel="noopener noreferrer">${link.title} ↗</a>
                </li>
              `,
            )
            .join('')}
        </ul>
      </div>
    `
  }
  return ''
}

function createStatChipHtml(stat: StatChipDescriptor): string {
  return `
    <div class="stat-chip">
      <div class="stat-label-wrap">
        <span class="stat-label">${stat.label}</span>
        <button type="button" class="info-btn gui-info-icon" aria-label="${escapeAttr(stat.tooltipTitle)}" data-title="${escapeAttr(stat.tooltipTitle)}" data-text="${escapeAttr(stat.tooltipText)}"><span aria-hidden="true">i</span></button>
      </div>
      <span class="stat-value">${stat.value}</span>
      ${stat.subValue ? `<span class="stat-subvalue">${stat.subValue}</span>` : ''}
    </div>
  `
}

function isBodyMoon(bodyName: string): boolean {
  for (const planet of SolarSystemData) {
    if (planet.moons?.some((moon) => moon.name === bodyName)) {
      return true
    }
  }
  return false
}

function collectCometStats(comet: CometData, stats: StatChipDescriptor[]): void {
  const displayRadius = comet.displayRadius !== undefined ? comet.displayRadius : comet.radius
  const radiusInfo = formatRadius(displayRadius)
  const smaFormatted =
    typeof comet.semiMajorAxis === 'number'
      ? i18n.formatNumber(comet.semiMajorAxis, { maximumFractionDigits: 2 })
      : comet.semiMajorAxis
  const eccFormatted =
    typeof comet.eccentricity === 'number'
      ? i18n.formatNumber(comet.eccentricity, { maximumFractionDigits: 4 })
      : comet.eccentricity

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
  const isMoon = isBodyMoon(body.name)
  const displayDistance = body.distanceAU ?? body.distance
  const radiusInfo = formatRadius(displayRadius)
  const distFormatted =
    typeof displayDistance === 'number'
      ? i18n.formatNumber(displayDistance, { maximumFractionDigits: 3 })
      : displayDistance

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
    const tiltFormatted =
      typeof body.axialTilt === 'number'
        ? i18n.formatNumber(body.axialTilt, { maximumFractionDigits: 2 })
        : body.axialTilt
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
      value: `${constellation.brightestStar}`,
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
      value: `${familyName}`,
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
    const raFormatted =
      typeof data.ra === 'number'
        ? i18n.formatNumber(data.ra, { maximumFractionDigits: 2 })
        : data.ra
    const decFormatted =
      typeof data.dec === 'number'
        ? i18n.formatNumber(data.dec, { maximumFractionDigits: 2 })
        : data.dec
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

export function resolveModalDisplayText<TModal>(data: ModalInputData<TModal>): {
  displayName: string
  displayDesc: string | undefined
} {
  const custom = data as CustomModalData<TModal>
  if (custom.titleKey) {
    return {
      displayName: i18n.t(custom.titleKey),
      displayDesc: custom.descKey ? i18n.t(custom.descKey) : data.description,
    }
  }

  const popup = i18n.resolvePopup?.(data.name)
  if (popup) {
    custom.titleKey = popup.titleKey
    custom.descKey = popup.descKey
    return {
      displayName: i18n.t(popup.titleKey),
      displayDesc: i18n.t(popup.descKey),
    }
  }

  if ('targetBody' in data || 'escaping' in data || 'launchDate' in data) {
    return {
      displayName: i18n.getSpacecraftName(data.name),
      displayDesc: i18n.getSpacecraftDescription(data.name, data.description),
    }
  }
  if ('semiMajorAxis' in data) {
    return {
      displayName: i18n.getCometName(data.name),
      displayDesc: i18n.getCometDescription(data.name, data.description),
    }
  }
  if ('stars' in data && 'connections' in data) {
    return {
      displayName: i18n.getConstellationName(data.name),
      displayDesc: i18n.getConstellationDescription(data.name, data.description),
    }
  }
  if ('ra' in data && 'dec' in data) {
    return {
      displayName: i18n.getStarName(data.name),
      displayDesc: i18n.getStarDescription(data.name, data.description),
    }
  }

  return {
    displayName: i18n.getBodyName(data.name),
    displayDesc: i18n.getBodyDescription(data.name, data.description),
  }
}
