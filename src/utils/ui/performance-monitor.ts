/**
 * Real-time performance telemetry HUD widget.
 * Tracks FPS, frame time, draw calls, triangles, active textures, and memory.
 */

import type * as THREE from 'three'

import { buildTelemetryDetailListHtml, getSettingOptionInfo } from '../../data/setting-options-data'
import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import { isMobileViewport } from './device-capabilities'

const DOM_UPDATE_INTERVAL_MS = 250
const MAX_SAMPLE_DELTA_MS = 1000
const COLOR_WARN = '#facc15'
const COLOR_CRIT = '#f87171'

function pickFpsColor(fps: number): string {
  if (fps >= 50) {
    return '#38bdf8'
  }
  return fps >= 30 ? COLOR_WARN : COLOR_CRIT
}

function pickLowerBetterColor(
  value: number,
  goodMax: number,
  warnMax: number,
  goodColor: string,
  warnColor: string = COLOR_WARN,
): string {
  if (value <= goodMax) {
    return goodColor
  }
  return value <= warnMax ? warnColor : COLOR_CRIT
}

export class PerformanceMonitor {
  private readonly renderer: THREE.WebGLRenderer
  private readonly container: HTMLElement
  private readonly domElement: HTMLElement
  public tooltipElement: HTMLElement | null = null
  private isVisible: boolean = true
  private unregisterI18n: (() => void) | null = null
  private readonly onDocumentClickBound: (e: MouseEvent) => void

  private lastTimestamp: number = 0
  private lastDomUpdate: number = 0
  private currentFps: number = 60
  private currentFrameTime: number = 16.6

  private readonly fpsBadge: HTMLElement
  private readonly msBadge: HTMLElement
  private readonly callsBadge: HTMLElement
  private readonly trisBadge: HTMLElement
  private readonly texBadge: HTMLElement
  private readonly memBadge: HTMLElement
  private readonly memContainer: HTMLElement
  private readonly callsLabel: HTMLElement
  private readonly trisLabel: HTMLElement
  private readonly texLabel: HTMLElement
  private readonly memLabel: HTMLElement

  constructor(
    renderer: THREE.WebGLRenderer,
    container: HTMLElement = document.body,
    initialVisible?: boolean,
  ) {
    this.renderer = renderer
    this.container = container
    this.isVisible =
      initialVisible !== undefined ? initialVisible : PreferencesManager.get('telemetry')

    this.domElement = document.createElement('div')
    this.domElement.className = 'perf-monitor-hud'
    this.domElement.style.display = this.isVisible ? 'flex' : 'none'
    this.domElement.setAttribute('role', 'status')
    this.domElement.setAttribute('aria-label', i18n.t('ui.telemetry'))
    this.domElement.tabIndex = 0

    this.domElement.innerHTML = `
      <div class="perf-row main">
        <span class="perf-metric fps-metric" data-metric="fps"><span class="perf-val" id="perfFps">60</span> <span class="perf-unit">FPS</span></span>
        <span class="perf-metric ms-metric" data-metric="ms"><span class="perf-val" id="perfMs">16.6</span> <span class="perf-unit">ms</span></span>
      </div>
      <div class="perf-row sub">
        <span class="perf-metric" data-metric="calls"><span class="perf-lbl" data-perf-lbl="calls"></span>: <strong id="perfCalls">0</strong></span>
        <span class="perf-metric" data-metric="tris"><span class="perf-lbl" data-perf-lbl="tris"></span>: <strong id="perfTris">0</strong></span>
        <span class="perf-metric" data-metric="tex"><span class="perf-lbl" data-perf-lbl="tex"></span>: <strong id="perfTex">0</strong></span>
        <span class="perf-metric" id="perfMemContainer" data-metric="mem"><span class="perf-lbl" data-perf-lbl="mem"></span>: <strong id="perfMem">0</strong></span>
      </div>
    `

    this.domElement.addEventListener('mouseenter', () => this.showTelemetryTooltip())
    this.domElement.addEventListener('mouseleave', () => this.hideTelemetryTooltip())
    this.domElement.addEventListener('focus', () => this.showTelemetryTooltip())
    this.domElement.addEventListener('blur', () => this.hideTelemetryTooltip())
    this.domElement.addEventListener('click', (e) => {
      e.stopPropagation()
      if (this.isTooltipVisible()) {
        this.hideTelemetryTooltip()
      } else {
        this.showTelemetryTooltip()
      }
    })

    this.onDocumentClickBound = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (this.isTooltipVisible() && target && !this.domElement.contains(target)) {
        this.hideTelemetryTooltip()
      }
    }
    document.addEventListener('click', this.onDocumentClickBound)

    this.fpsBadge = this.domElement.querySelector('#perfFps') as HTMLElement
    this.msBadge = this.domElement.querySelector('#perfMs') as HTMLElement
    this.callsBadge = this.domElement.querySelector('#perfCalls') as HTMLElement
    this.trisBadge = this.domElement.querySelector('#perfTris') as HTMLElement
    this.texBadge = this.domElement.querySelector('#perfTex') as HTMLElement
    this.memBadge = this.domElement.querySelector('#perfMem') as HTMLElement
    this.memContainer = this.domElement.querySelector('#perfMemContainer') as HTMLElement
    this.callsLabel = this.domElement.querySelector('[data-perf-lbl="calls"]') as HTMLElement
    this.trisLabel = this.domElement.querySelector('[data-perf-lbl="tris"]') as HTMLElement
    this.texLabel = this.domElement.querySelector('[data-perf-lbl="tex"]') as HTMLElement
    this.memLabel = this.domElement.querySelector('[data-perf-lbl="mem"]') as HTMLElement

    this.syncLabels()

    this.unregisterI18n = i18n.onLanguageChange(() => {
      this.syncLabels()
    })

    this.container.appendChild(this.domElement)

    if (this.isVisible && !isMobileViewport()) {
      this.renderMetrics()
    }
  }

  private syncLabels(): void {
    this.domElement.setAttribute('aria-label', i18n.t('ui.telemetry'))
    this.callsLabel.textContent = i18n.t('ui.perfCalls') || 'Calls'
    this.trisLabel.textContent = i18n.t('ui.perfTris') || 'Tris'
    this.texLabel.textContent = i18n.t('ui.perfTex') || 'Tex'
    this.memLabel.textContent = i18n.t('ui.perfMem') || 'Mem'
    if (this.tooltipElement?.classList.contains('visible')) {
      this.showTelemetryTooltip()
    }
  }

  public showTelemetryTooltip(): void {
    const info = getSettingOptionInfo('telemetry')
    if (!info) {
      return
    }

    if (!this.tooltipElement) {
      const tooltip = document.createElement('div')
      tooltip.className = 'ctrl-info-tooltip datepicker-ephemeris-tooltip perf-telemetry-tooltip'
      tooltip.style.pointerEvents = 'none'
      tooltip.setAttribute('role', 'tooltip')
      this.container.appendChild(tooltip)
      this.tooltipElement = tooltip
    }

    const tooltip = this.tooltipElement
    const kbdHtml = info.kbd ? `<kbd class="ctrl-kbd-badge">${info.kbd}</kbd>` : ''
    tooltip.innerHTML = `
      <div class="ctrl-info-tooltip-header">
        <div class="ctrl-info-tooltip-title-wrap">
          <span class="ctrl-info-tooltip-icon">${info.icon}</span>
          <span class="ctrl-info-tooltip-title">${info.title}</span>
        </div>
        ${kbdHtml}
      </div>
      <p class="ctrl-info-tooltip-desc">${info.summary}</p>
      ${buildTelemetryDetailListHtml()}
    `

    const rect = this.domElement.getBoundingClientRect()
    const margin = 12
    const tooltipWidth = Math.min(440, window.innerWidth - margin * 2)
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - tooltipWidth - margin))
    tooltip.style.left = `${Math.round(left)}px`

    const maxVerticalOffset = Math.max(margin, window.innerHeight - margin - 120)
    if (rect.top > window.innerHeight * 0.45) {
      tooltip.style.top = 'auto'
      const rawBottom = Math.max(margin, Math.round(window.innerHeight - rect.top + 10))
      tooltip.style.bottom = `${Math.min(rawBottom, maxVerticalOffset)}px`
    } else {
      tooltip.style.bottom = 'auto'
      const rawTop = Math.max(margin, Math.round(rect.bottom + 10))
      tooltip.style.top = `${Math.min(rawTop, maxVerticalOffset)}px`
    }

    tooltip.classList.add('visible')
  }

  public hideTelemetryTooltip(): void {
    if (this.tooltipElement) {
      this.tooltipElement.classList.remove('visible')
    }
  }

  public isTooltipVisible(): boolean {
    return Boolean(this.tooltipElement?.classList.contains('visible'))
  }

  public update(timestamp: number): void {
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = timestamp
      this.lastDomUpdate = timestamp
      return
    }

    const delta = timestamp - this.lastTimestamp
    this.lastTimestamp = timestamp

    // Ignore multi-second gaps (e.g. tab hidden/suspended) so EMA frame time does not spike
    if (delta > 0 && delta <= MAX_SAMPLE_DELTA_MS) {
      const instantFps = 1000 / delta
      this.currentFps = Math.round(this.currentFps * 0.85 + instantFps * 0.15)
      this.currentFrameTime = Math.round((this.currentFrameTime * 0.85 + delta * 0.15) * 10) / 10
    }

    if (
      this.isVisible &&
      !isMobileViewport() &&
      timestamp - this.lastDomUpdate > DOM_UPDATE_INTERVAL_MS
    ) {
      this.lastDomUpdate = timestamp
      this.renderMetrics()
    }
  }

  private renderMetrics(): void {
    if (!this.renderer?.info) {
      return
    }

    this.fpsBadge.textContent = String(this.currentFps)
    this.fpsBadge.style.color = pickFpsColor(this.currentFps)

    this.msBadge.textContent = this.currentFrameTime.toFixed(1)
    this.msBadge.style.color = pickLowerBetterColor(this.currentFrameTime, 20.0, 33.3, '#34d399')

    const { calls, triangles } = this.renderer.info.render
    const { textures } = this.renderer.info.memory

    this.callsBadge.textContent = String(calls)
    this.callsBadge.style.color = pickLowerBetterColor(calls, 300, 600, '#a78bfa')

    this.trisBadge.textContent =
      triangles > 1000 ? `${(triangles / 1000).toFixed(1)}k` : String(triangles)
    this.trisBadge.style.color = pickLowerBetterColor(triangles, 300000, 600000, '#2dd4bf')

    this.texBadge.textContent = String(textures)
    this.texBadge.style.color = pickLowerBetterColor(textures, 80, 140, '#fbbf24', '#fb923c')

    if (typeof performance !== 'undefined' && performance.memory) {
      this.memContainer.style.display = ''
      const usedMb = Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
      this.memBadge.textContent = `${usedMb}MB`
      this.memBadge.style.color = pickLowerBetterColor(usedMb, 300, 600, '#f472b6')
    } else {
      this.memContainer.style.display = 'none'
    }
  }

  public toggle(): boolean {
    return this.setVisible(!this.isVisible)
  }

  public setVisible(visible: boolean): boolean {
    this.isVisible = visible
    this.domElement.style.display = visible ? 'flex' : 'none'
    if (visible && !isMobileViewport()) {
      this.renderMetrics()
    } else if (!visible) {
      this.hideTelemetryTooltip()
    }
    PreferencesManager.set('telemetry', visible)
    return this.isVisible
  }

  public getVisible(): boolean {
    return this.isVisible
  }

  public dispose(): void {
    this.hideTelemetryTooltip()
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', this.onDocumentClickBound)
    }
    if (this.tooltipElement?.parentNode) {
      this.tooltipElement.parentNode.removeChild(this.tooltipElement)
      this.tooltipElement = null
    }
    if (this.unregisterI18n) {
      this.unregisterI18n()
      this.unregisterI18n = null
    }
    if (this.domElement.parentNode) {
      this.domElement.parentNode.removeChild(this.domElement)
    }
  }
}
