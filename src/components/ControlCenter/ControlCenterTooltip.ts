import { buildTelemetryDetailListHtml, getSettingOptionInfo } from '../../data/setting-options-data'
import { i18n } from '../../i18n'

function tr(key: string, fallback: string): string {
  const val = i18n.t(key)
  return val && val !== key ? val : fallback
}

export class ControlCenterTooltipController {
  private readonly uiContainer: HTMLElement
  public tooltipElement: HTMLElement | null = null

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
    btn.textContent = 'i'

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
      this.show(optionId, btn)
    })
    return btn
  }

  public show(optionId: string, targetEl: HTMLElement): void {
    const info = getSettingOptionInfo(optionId)
    if (!info) {
      return
    }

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
      const tooltipWidth = isTelemetry ? 330 : 280
      let left = rect.left - tooltipWidth - 12

      if (left < 12) {
        if (rect.right + tooltipWidth + 12 < window.innerWidth) {
          left = rect.right + 12
        } else {
          left = Math.max(12, Math.min(rect.left, window.innerWidth - tooltipWidth - 12))
        }
      }

      let top = rect.top + rect.height / 2 - 24
      const maxTop = window.innerHeight - (isTelemetry ? 340 : 120)
      top = Math.max(12, Math.min(top, maxTop))

      tooltip.style.left = `${Math.round(left)}px`
      tooltip.style.top = `${Math.round(top)}px`
    }

    tooltip.classList.add('visible')
  }

  public hide(): void {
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
