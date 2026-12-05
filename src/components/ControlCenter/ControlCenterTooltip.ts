import { buildTelemetryDetailListHtml, getSettingOptionInfo } from '../../data/setting-options-data'
import { i18n } from '../../i18n'

function tr(key: string, fallback: string): string {
  const val = i18n.t(key)
  return val && val !== key ? val : fallback
}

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
    const infoWord = tr('ui.help', 'Information')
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

    const kbdHtml = info.kbd ? `<kbd class="ctrl-kbd-badge">${info.kbd}</kbd>` : ''
    const extraDetailsHtml = isTelemetry ? buildTelemetryDetailListHtml() : ''

    tooltip.innerHTML = `
      <div class="ctrl-info-tooltip-header">
        <div class="ctrl-info-tooltip-title-wrap">
          <span class="ctrl-info-tooltip-icon">${info.icon}</span>
          <span class="ctrl-info-tooltip-title">${info.title}</span>
        </div>
        ${kbdHtml}
      </div>
      <p class="ctrl-info-tooltip-desc">${info.summary}</p>
      ${extraDetailsHtml}
    `

    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const rect = targetEl.getBoundingClientRect()
      const margin = 12
      const maxWidth = Math.max(180, window.innerWidth - margin * 2)
      const measuredW = tooltip.offsetWidth
      const tooltipWidth = Math.min(maxWidth, measuredW > 0 ? measuredW : isTelemetry ? 330 : 280)
      const measuredH = tooltip.offsetHeight
      const tooltipHeight = Math.min(
        window.innerHeight - margin * 2,
        measuredH > 0 ? measuredH : isTelemetry ? 340 : 120,
      )

      let left = rect.left - tooltipWidth - 12
      let top = rect.top + rect.height / 2 - 24

      if (left < margin) {
        if (rect.right + tooltipWidth + 12 <= window.innerWidth - margin) {
          left = rect.right + 12
        } else {
          left = Math.max(margin, Math.min(rect.left, window.innerWidth - tooltipWidth - margin))
          // Place below or above target so touch users aren't blocked from re-tapping the (i) button
          if (rect.bottom + tooltipHeight + 8 <= window.innerHeight - margin) {
            top = rect.bottom + 8
          } else if (rect.top - tooltipHeight - 8 >= margin) {
            top = rect.top - tooltipHeight - 8
          }
        }
      }

      const maxTop = Math.max(margin, window.innerHeight - tooltipHeight - margin)
      top = Math.max(margin, Math.min(top, maxTop))

      tooltip.style.left = `${Math.round(left)}px`
      tooltip.style.top = `${Math.round(top)}px`
    }

    tooltip.classList.add('visible')
  }

  public hide(): void {
    this.activeOptionId = null
    if (this.tooltipElement) {
      this.tooltipElement.classList.remove('visible')
    }
  }

  public isVisible(): boolean {
    return Boolean(this.tooltipElement?.classList.contains('visible'))
  }

  public destroy(): void {
    this.hide()
    if (this.tooltipElement?.parentElement) {
      this.tooltipElement.parentElement.removeChild(this.tooltipElement)
      this.tooltipElement = null
    }
  }
}
