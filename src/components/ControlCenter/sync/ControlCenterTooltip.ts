import {
  buildTelemetryDetailListHtml,
  getSettingOptionInfo,
} from '../../../data/setting-options-data'
import { escapeAttr } from '../../Modal'
import { trControlCenter } from '../panels/ControlCenterPanelHelpers'

const TOOLTIP_MARGIN_PX = 12
const TOOLTIP_OFFSET_Y_PX = 8
const MIN_TOOLTIP_WIDTH_PX = 180
const DEFAULT_TOOLTIP_WIDTH_PX = 280
const DEFAULT_TOOLTIP_HEIGHT_PX = 120
const TELEMETRY_TOOLTIP_WIDTH_PX = 330
const TELEMETRY_TOOLTIP_HEIGHT_PX = 340

export class ControlCenterTooltipController {
  private readonly uiContainer: HTMLElement
  public tooltipElement: HTMLElement | null = null
  private activeOptionId: string | null = null

  constructor(uiContainer: HTMLElement) {
    this.uiContainer = uiContainer
  }

  public createInfoButton(optionId: string, label: string): HTMLButtonElement {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'ctrl-info-btn'
    btn.dataset.optionId = optionId
    const info = getSettingOptionInfo(optionId)
    const infoWord = trControlCenter('ui.help', 'Information')
    btn.setAttribute('aria-label', `${infoWord}: ${info?.title || label}`)
    btn.innerHTML = '<span aria-hidden="true">i</span>'

    btn.addEventListener('mouseenter', () => {
      this.show(optionId, btn)
    })
    btn.addEventListener('mouseleave', () => {
      this.hide()
    })
    btn.addEventListener('focus', () => {
      this.show(optionId, btn)
    })
    btn.addEventListener('blur', () => {
      this.hide()
    })
    btn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (this.isVisible() && this.activeOptionId === optionId) {
        this.hide()
      } else {
        this.show(optionId, btn)
      }
    })
    return btn
  }

  public show(optionId: string, targetEl: HTMLElement): void {
    const info = getSettingOptionInfo(optionId)
    if (!info) {
      return
    }
    this.activeOptionId = optionId

    if (!this.tooltipElement) {
      const tooltip = document.createElement('div')
      tooltip.className = 'ctrl-info-tooltip'
      tooltip.setAttribute('role', 'tooltip')
      this.uiContainer.appendChild(tooltip)
      this.tooltipElement = tooltip
    }

    const tooltip = this.tooltipElement
    const isTelemetry = optionId === 'telemetry'
    tooltip.classList.toggle('datepicker-ephemeris-tooltip', isTelemetry)
    tooltip.classList.toggle('perf-telemetry-tooltip', isTelemetry)

    const kbdHtml = info.kbd ? `<kbd class="ctrl-kbd-badge">${escapeAttr(info.kbd)}</kbd>` : ''
    const extraDetailsHtml = isTelemetry ? buildTelemetryDetailListHtml() : ''

    tooltip.innerHTML = `
      <div class="ctrl-info-tooltip-header">
        <div class="ctrl-info-tooltip-title-wrap">
          <span class="ctrl-info-tooltip-icon" aria-hidden="true">${info.icon}</span>
          <span class="ctrl-info-tooltip-title">${escapeAttr(info.title)}</span>
        </div>
        ${kbdHtml}
      </div>
      <p class="ctrl-info-tooltip-desc">${escapeAttr(info.summary)}</p>
      ${extraDetailsHtml}
    `

    this.position(tooltip, targetEl, isTelemetry)
    tooltip.classList.add('visible')
  }

  private position(tooltip: HTMLElement, targetEl: HTMLElement, isTelemetry: boolean): void {
    const rect = targetEl.getBoundingClientRect()
    const margin = TOOLTIP_MARGIN_PX
    const maxWidth = Math.max(MIN_TOOLTIP_WIDTH_PX, window.innerWidth - margin * 2)
    const measuredW = tooltip.offsetWidth
    const defaultW = isTelemetry ? TELEMETRY_TOOLTIP_WIDTH_PX : DEFAULT_TOOLTIP_WIDTH_PX
    const tooltipWidth = Math.min(maxWidth, measuredW > 0 ? measuredW : defaultW)
    const measuredH = tooltip.offsetHeight
    const defaultH = isTelemetry ? TELEMETRY_TOOLTIP_HEIGHT_PX : DEFAULT_TOOLTIP_HEIGHT_PX
    const tooltipHeight = Math.min(
      window.innerHeight - margin * 2,
      measuredH > 0 ? measuredH : defaultH,
    )

    let left = rect.left - tooltipWidth - margin
    let top = rect.top + rect.height / 2 - 24

    if (left < margin) {
      if (rect.right + tooltipWidth + margin <= window.innerWidth - margin) {
        left = rect.right + margin
      } else {
        left = Math.max(margin, Math.min(rect.left, window.innerWidth - tooltipWidth - margin))
        if (rect.bottom + tooltipHeight + TOOLTIP_OFFSET_Y_PX <= window.innerHeight - margin) {
          top = rect.bottom + TOOLTIP_OFFSET_Y_PX
        } else if (rect.top - tooltipHeight - TOOLTIP_OFFSET_Y_PX >= margin) {
          top = rect.top - tooltipHeight - TOOLTIP_OFFSET_Y_PX
        }
      }
    }

    const maxTop = Math.max(margin, window.innerHeight - tooltipHeight - margin)
    top = Math.max(margin, Math.min(top, maxTop))

    tooltip.style.left = `${Math.round(left)}px`
    tooltip.style.top = `${Math.round(top)}px`
  }

  public hide(): void {
    this.activeOptionId = null
    this.tooltipElement?.classList.remove('visible')
  }

  public isVisible(): boolean {
    return Boolean(this.tooltipElement?.classList.contains('visible'))
  }

  public destroy(): void {
    this.hide()
    if (this.tooltipElement?.parentElement) {
      this.tooltipElement.parentElement.removeChild(this.tooltipElement)
    }
    this.tooltipElement = null
  }
}
