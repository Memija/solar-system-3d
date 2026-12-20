import { i18n } from '../../../i18n'
import type { CustomModalData, LinkData } from '../../../types'
import type { ModalInputData } from './ModalFormatters'
import {
  escapeAttr,
  formatImageUrl,
  formatLaunchDateLabel,
  getMissionStatusNotice,
  sanitizeLinkUrl,
  shouldShowLaunchDateButton,
} from './ModalFormatters'
import { buildExtraInfoHtml } from './ModalStatsBuilder'

export { buildExtraInfoHtml }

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
          <img src="${escapeAttr(formatImageUrl(img))}" alt="${escapeAttr(altText)}" class="gallery-img" data-index="${index}">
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
    return `<div class="gallery-container"><img src="${escapeAttr(formatImageUrl(data.imageUrl))}" alt="${escapeAttr(altBase)}" class="gallery-img"></div>`
  }
  return ''
}

export function buildLinksHtml<TModal>(data: ModalInputData<TModal>): string {
  if (data.links && data.links.length > 0) {
    const sortedLinks: LinkData[] = [...data.links].sort((a, b) => a.title.localeCompare(b.title))
    return `
      <div class="modal-links-section">
        <h3>${escapeAttr(i18n.t('modal.resourcesHeader'))}</h3>
        <ul>
          ${sortedLinks
            .map(
              (link) => `
                <li>
                  <a href="${escapeAttr(sanitizeLinkUrl(link.url))}" target="_blank" rel="noopener noreferrer">${escapeAttr(link.title)} ↗</a>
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

export interface ResolvedModalDisplayText {
  displayName: string
  displayDesc: string | undefined
  resolvedTitleKey?: string
}

export function resolveModalDisplayText<TModal>(
  data: ModalInputData<TModal>,
): ResolvedModalDisplayText {
  const custom = data as CustomModalData<TModal>
  if (custom.titleKey) {
    return {
      displayName: i18n.t(custom.titleKey),
      displayDesc: custom.descKey ? i18n.t(custom.descKey) : data.description,
      resolvedTitleKey: custom.titleKey,
    }
  }

  const popup = i18n.resolvePopup?.(data.name)
  if (popup) {
    return {
      displayName: i18n.t(popup.titleKey),
      displayDesc: i18n.t(popup.descKey),
      resolvedTitleKey: popup.titleKey,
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

/**
 * Patches the mission status banner and Launch Date action button in place when the
 * active simulation date changes, preserving audio narration and gallery state.
 */
export function syncModalSimDate<TModal>(
  contentElement: HTMLElement,
  data: ModalInputData<TModal>,
  activeDate: Date | null | undefined,
  bindJumpToDateButton: (btn: HTMLElement) => void,
): void {
  if (!('launchDate' in data) || !data.launchDate) {
    return
  }

  const shouldShow = shouldShowLaunchDateButton(data, activeDate)
  const existingBtn = contentElement.querySelector<HTMLElement>('.jump-to-date-btn')
  const statusNotice = getMissionStatusNotice(data, activeDate)
  const existingBanner = contentElement.querySelector<HTMLElement>('.mission-status-banner')

  if (!statusNotice && existingBanner) {
    existingBanner.remove()
  } else if (statusNotice) {
    const banner = existingBanner || document.createElement('div')
    banner.className = `mission-status-banner is-${statusNotice.kind}`
    banner.textContent = statusNotice.text
    if (!existingBanner) {
      const anchor = existingBtn || contentElement.querySelector('.modal-links-section')
      if (anchor) {
        contentElement.insertBefore(banner, anchor)
      } else {
        contentElement.appendChild(banner)
      }
    }
  }

  if (!shouldShow && existingBtn) {
    existingBtn.remove()
  } else if (shouldShow && !existingBtn) {
    const launchDate = data.launchDate
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'jump-to-date-btn'
    btn.setAttribute('data-date', launchDate)
    btn.textContent = i18n.t('ui.jumpToDate', { date: formatLaunchDateLabel(launchDate) })
    bindJumpToDateButton(btn)

    const linksSection = contentElement.querySelector('.modal-links-section')
    if (linksSection) {
      contentElement.insertBefore(btn, linksSection)
    } else {
      contentElement.appendChild(btn)
    }
  }
}
