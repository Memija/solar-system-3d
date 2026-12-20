import { getEphemerisTimeDetails, getSettingOptionInfo } from '../../../data/setting-options-data'
import { escapeAttr } from '../../Modal'

const TOOLTIP_MARGIN_PX = 12
const TOOLTIP_OFFSET_Y_PX = 8
const DEFAULT_TOOLTIP_WIDTH_PX = 330
const DEFAULT_TOOLTIP_HEIGHT_PX = 240
const MIN_TOOLTIP_WIDTH_PX = 180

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
          <span class="ctrl-info-tooltip-icon" aria-hidden="true">${info.icon}</span>
          <span class="ctrl-info-tooltip-title">${escapeAttr(info.title)}</span>
        </div>
      </div>
      <p class="ctrl-info-tooltip-desc">${escapeAttr(info.summary)}</p>
      <div class="ephemeris-detail-list">
        <div class="ephemeris-detail-item">
          <div class="ephemeris-detail-head">
            <span class="ephemeris-detail-badge">${escapeAttr(details.jdBadge)}</span>
            <span class="ephemeris-detail-title">${escapeAttr(details.jdTitle)}</span>
          </div>
          <p class="ephemeris-detail-desc">${escapeAttr(details.jdDesc)}</p>
        </div>
        <div class="ephemeris-detail-item">
          <div class="ephemeris-detail-head">
            <span class="ephemeris-detail-badge">${escapeAttr(details.j2000Badge)}</span>
            <span class="ephemeris-detail-title">${escapeAttr(details.j2000Title)}</span>
          </div>
          <p class="ephemeris-detail-desc">${escapeAttr(details.j2000Desc)}</p>
        </div>
      </div>
    `

    this.position(tooltip, targetEl)
    tooltip.classList.add('visible')
  }

  private position(tooltip: HTMLElement, targetEl: HTMLElement): void {
    const rect = targetEl.getBoundingClientRect()
    const maxWidth = Math.max(MIN_TOOLTIP_WIDTH_PX, window.innerWidth - TOOLTIP_MARGIN_PX * 2)
    const measuredW = tooltip.offsetWidth
    const tooltipWidth = Math.min(maxWidth, measuredW > 0 ? measuredW : DEFAULT_TOOLTIP_WIDTH_PX)
    const measuredH = tooltip.offsetHeight
    const tooltipHeight = Math.min(
      window.innerHeight - TOOLTIP_MARGIN_PX * 2,
      measuredH > 0 ? measuredH : DEFAULT_TOOLTIP_HEIGHT_PX,
    )
    const left = Math.max(
      TOOLTIP_MARGIN_PX,
      Math.min(rect.right - tooltipWidth, window.innerWidth - tooltipWidth - TOOLTIP_MARGIN_PX),
    )
    let top = rect.bottom + TOOLTIP_OFFSET_Y_PX
    if (
      top + tooltipHeight > window.innerHeight - TOOLTIP_MARGIN_PX &&
      rect.top - tooltipHeight - TOOLTIP_OFFSET_Y_PX >= TOOLTIP_MARGIN_PX
    ) {
      top = rect.top - tooltipHeight - TOOLTIP_OFFSET_Y_PX
    }
    const maxTop = Math.max(
      TOOLTIP_MARGIN_PX,
      window.innerHeight - tooltipHeight - TOOLTIP_MARGIN_PX,
    )
    top = Math.max(TOOLTIP_MARGIN_PX, Math.min(top, maxTop))
    tooltip.style.left = `${Math.round(left)}px`
    tooltip.style.top = `${Math.round(top)}px`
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
    this.tooltipEl?.classList.remove('visible')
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
    }
    this.tooltipEl = null
    this.activeTargetEl = null
  }
}
