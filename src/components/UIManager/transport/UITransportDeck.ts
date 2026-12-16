import { i18n } from '../../../i18n'
import type { CustomDatePicker } from '../../DatePicker'
import { SceneManager } from '../../Scene/SceneManager'
import { getFocusedBodyName } from '../UIModalFactory'
import { UITelemetryTicker } from './UITelemetryTicker'
import {
  buildDateLabelInnerHtml,
  buildTransportDeckDom,
  resolveLiveBadgeLabel,
} from './UITransportDeckBuilder'

export const UI_SPEED_TIERS: readonly number[] = [
  0,
  SceneManager.SPEED_PRESETS.realTime,
  SceneManager.SPEED_PRESETS.oneHour,
  SceneManager.SPEED_PRESETS.oneDay,
  SceneManager.SPEED_PRESETS.oneWeek,
  SceneManager.SPEED_PRESETS.oneMonth,
]

export interface UITransportDeckHost {
  sceneManager: SceneManager
  uiContainer: HTMLElement
  previousTimeSpeed: number | null
  fastOrbiterSavedTimeScale?: number | null
  _modal: { syncSimDate?: (date: Date) => void } | null
  minimap?: { invalidate?: () => void } | null
  controlCenter: { syncTimePanel: () => void } | null
  audioManager: { playTick?: () => void } | null
  applySimDateChange: (newDate: Date, syncDatePickerDisplay?: boolean) => void
  pauseSimulationPreservingSpeed: () => void
  dismissOverlaysForDatePicker?: () => void
  syncTransportState: () => void
  slowDown: () => void
  speedUp: () => void
  togglePause: () => void
  updateJourneyHud: () => void
}

/**
 * Owns the Mission Clock panel, date picker trigger, UTC badge, transport deck
 * (slow down / play-pause / speed up), live 1:1 indicator, and orbital telemetry ticker.
 */
export class UITransportDeck {
  private readonly host: UITransportDeckHost
  public readonly panel: HTMLElement
  public readonly dateLabel: HTMLElement
  public customDatePicker: CustomDatePicker | null
  public readonly timeBadge: HTMLElement
  private readonly timeNumsEl: HTMLElement
  public readonly transportDeck: HTMLElement
  public readonly slowDownBtn: HTMLButtonElement
  public readonly speedBadge: HTMLButtonElement
  public readonly speedUpBtn: HTMLButtonElement
  public readonly liveIndicator: HTMLElement
  private readonly liveTextEl: HTMLElement
  public readonly telemetryTicker: UITelemetryTicker

  private lastFormattedTime: string = ''
  private lastUtcSecond: number = NaN
  private lastModalSyncedUtcDay: number = NaN
  private lastSyncedTimeScale: number = NaN

  constructor(host: UITransportDeckHost) {
    this.host = host
    this.telemetryTicker = new UITelemetryTicker()

    const initialScale = host.sceneManager?.timeScale ?? SceneManager.DEFAULT_TIME_SCALE
    const elements = buildTransportDeckDom({
      initialDate: host.sceneManager.simDate || new Date(),
      initialScale,
      initialSpeedLabel: this.getFormattedSpeed(initialScale),
      onDateChange: (newDate) => host.applySimDateChange(newDate, false),
      onDatePickerOpen: () => {
        host.dismissOverlaysForDatePicker?.()
        host.pauseSimulationPreservingSpeed()
      },
      onSnapToLive: () => this.handleSnapToLive(),
      onSlowDown: () => host.slowDown(),
      onTogglePause: () => host.togglePause(),
      onSpeedUp: () => host.speedUp(),
    })

    this.panel = elements.panel
    this.dateLabel = elements.dateLabel
    this.customDatePicker = elements.customDatePicker
    this.timeBadge = elements.timeBadge
    this.timeNumsEl = elements.timeNumsEl
    this.transportDeck = elements.transportDeck
    this.slowDownBtn = elements.slowDownBtn
    this.speedBadge = elements.speedBadge
    this.speedUpBtn = elements.speedUpBtn
    this.liveIndicator = elements.liveIndicator
    this.liveTextEl = elements.liveTextEl

    host.uiContainer.appendChild(this.panel)
    host.uiContainer.appendChild(this.telemetryTicker.element)

    this.syncTransportState()
  }

  private handleSnapToLive(): void {
    const rt = SceneManager.SPEED_PRESETS.realTime
    this.host.fastOrbiterSavedTimeScale = null
    this.host.previousTimeSpeed = rt
    this.host.sceneManager.timeScale = rt
    this.host.sceneManager.onTimeScaleChange?.(rt)
    this.host.minimap?.invalidate?.()
    this.host.syncTransportState()
    this.host.controlCenter?.syncTimePanel()
  }

  private getFormattedSpeed(effectiveScale: number): string {
    const sm = this.host.sceneManager
    if (typeof sm?.getFormattedTimeSpeed === 'function') {
      return sm.getFormattedTimeSpeed()
    }
    return SceneManager.prototype.getFormattedTimeSpeed.call(sm, effectiveScale)
  }

  public resetSyncState(): void {
    this.lastSyncedTimeScale = NaN
    this.telemetryTicker.resetCache()
  }

  public markSimDateSynced(date: Date): void {
    this.lastUtcSecond = NaN
    this.lastModalSyncedUtcDay = Math.floor(date.getTime() / 86400000)
    this.telemetryTicker.syncDateMs(date.getTime())
  }

  public updateFrame(timestamp: number): void {
    const sm = this.host.sceneManager
    if (sm.simDate) {
      const d = sm.simDate
      const utcSec = Math.floor(d.getTime() / 1000)
      if (utcSec !== this.lastUtcSecond) {
        this.lastUtcSecond = utcSec
        if (this.customDatePicker && !this.customDatePicker.isOpen) {
          this.customDatePicker.setDate(d)
        }
        const hh = String(d.getUTCHours()).padStart(2, '0')
        const mm = String(d.getUTCMinutes()).padStart(2, '0')
        const ss = String(d.getUTCSeconds()).padStart(2, '0')
        const timeStr = `${hh}:${mm}:${ss}`
        if (timeStr !== this.lastFormattedTime) {
          this.lastFormattedTime = timeStr
          this.timeNumsEl.textContent = timeStr
        }
        const utcDay = Math.floor(utcSec / 86400)
        if (utcDay !== this.lastModalSyncedUtcDay) {
          this.lastModalSyncedUtcDay = utcDay
          this.host._modal?.syncSimDate?.(d)
        }
      }
    }

    const isPaused = sm?.timeScale === 0
    const effectiveScale = sm?.timeScale ?? SceneManager.DEFAULT_TIME_SCALE
    const isRealTime = !isPaused && effectiveScale <= SceneManager.SPEED_PRESETS.realTime * 1.5

    if (effectiveScale !== this.lastSyncedTimeScale) {
      this.resetSyncState()
      this.syncTransportState()
    }

    this.telemetryTicker.update(
      isRealTime,
      sm.simDate,
      getFocusedBodyName(sm) || 'Earth',
      timestamp,
    )
  }

  public syncTransportState(): void {
    const sm = this.host.sceneManager
    const isPaused = sm?.timeScale === 0
    const effectiveScale = sm?.timeScale ?? SceneManager.DEFAULT_TIME_SCALE
    this.lastSyncedTimeScale = effectiveScale
    const isRealTime = !isPaused && effectiveScale <= SceneManager.SPEED_PRESETS.realTime * 1.5

    const pausedLabel = i18n.t('controls.speedPresets.paused') || 'Paused'
    const glyph = isPaused ? '⏸' : '▶'
    const labelText = isPaused ? pausedLabel : this.getFormattedSpeed(effectiveScale)
    const text = `${glyph} ${labelText}`
    if (this.speedBadge.textContent !== text) {
      this.speedBadge.innerHTML = `<span class="speed-glyph" aria-hidden="true">${glyph}</span> <span class="speed-text">${labelText}</span>`
    }
    const speedPauseLabel = i18n.t('ui.speedPause')
    this.speedBadge.title = speedPauseLabel
    this.speedBadge.setAttribute('aria-label', `${text} — ${speedPauseLabel}`)
    this.speedBadge.classList.toggle('paused', isPaused)

    this.slowDownBtn.disabled = isPaused
    this.slowDownBtn.classList.toggle('is-limit', isPaused)

    const maxSpeed = UI_SPEED_TIERS[UI_SPEED_TIERS.length - 1]
    const atMax = !isPaused && effectiveScale >= maxSpeed * 0.95
    this.speedUpBtn.disabled = atMax
    this.speedUpBtn.classList.toggle('is-limit', atMax)

    this.liveIndicator.style.display = isRealTime ? 'inline-flex' : 'none'
  }

  public slowDown(): void {
    const sm = this.host.sceneManager
    if (!sm) {
      return
    }
    const current = sm.timeScale ?? SceneManager.DEFAULT_TIME_SCALE
    let nextSpeed = 0
    for (let i = UI_SPEED_TIERS.length - 1; i >= 0; i--) {
      if (UI_SPEED_TIERS[i] < current * 0.95) {
        nextSpeed = UI_SPEED_TIERS[i]
        break
      }
    }
    this.applyTimeSpeed(nextSpeed)
  }

  public speedUp(): void {
    const sm = this.host.sceneManager
    if (!sm) {
      return
    }
    const current = sm.timeScale ?? SceneManager.DEFAULT_TIME_SCALE
    let nextSpeed = UI_SPEED_TIERS[UI_SPEED_TIERS.length - 1]
    for (let i = 1; i < UI_SPEED_TIERS.length; i++) {
      if (current <= 0 || UI_SPEED_TIERS[i] > current * 1.05) {
        nextSpeed = UI_SPEED_TIERS[i]
        break
      }
    }
    this.applyTimeSpeed(nextSpeed)
  }

  public applyTimeSpeed(nextSpeed: number): void {
    const sm = this.host.sceneManager
    if (!sm) {
      return
    }
    this.host.fastOrbiterSavedTimeScale = null
    if (nextSpeed > 0 && sm.getSpacecraftJourneyState?.()) {
      sm.stopSpacecraftJourney?.(false)
      this.host.updateJourneyHud()
    }
    if (nextSpeed === 0 && (sm.timeScale ?? 0) > 0) {
      this.host.previousTimeSpeed = sm.timeScale
    } else if (nextSpeed > 0) {
      this.host.previousTimeSpeed = nextSpeed
    }
    sm.timeScale = nextSpeed
    sm.onTimeScaleChange?.(nextSpeed)
    this.host.controlCenter?.syncTimePanel()
    this.host.audioManager?.playTick?.()
    this.syncTransportState()
  }

  public togglePause(): void {
    const sm = this.host.sceneManager
    if (!sm) {
      return
    }
    const journey = sm.getSpacecraftJourneyState?.()
    if (journey && !journey.isComplete) {
      sm.setSpacecraftJourneyPaused?.(!journey.isPaused)
      this.host.updateJourneyHud()
      return
    }
    this.host.fastOrbiterSavedTimeScale = null
    if (sm.timeScale === 0) {
      const prev = this.host.previousTimeSpeed
      const restored =
        prev && prev > 0
          ? prev
          : SceneManager.DEFAULT_TIME_SCALE || SceneManager.SPEED_PRESETS?.realTime || 3.9817e-7
      sm.timeScale = restored
      sm.onTimeScaleChange?.(restored)
    } else {
      this.host.previousTimeSpeed = sm.timeScale
      sm.timeScale = 0
      sm.onTimeScaleChange?.(0)
    }
    this.host.controlCenter?.syncTimePanel()
    this.syncTransportState()
  }

  public updateTranslations(): void {
    this.transportDeck.setAttribute(
      'aria-label',
      i18n.t('controls.sections.simulationSpeed') || 'Simulation Speed',
    )

    const slowDownTitle = i18n.t('ui.speedSlowDown') || 'Slow Down Simulation ([ / -)'
    this.slowDownBtn.title = slowDownTitle
    this.slowDownBtn.setAttribute('aria-label', slowDownTitle)

    const speedUpTitle = i18n.t('ui.speedSpeedUp') || 'Speed Up Simulation (] / +)'
    this.speedUpBtn.title = speedUpTitle
    this.speedUpBtn.setAttribute('aria-label', speedUpTitle)

    this.resetSyncState()
    this.syncTransportState()

    this.timeBadge.title = i18n.t('ui.utcTime')
    this.liveIndicator.title = i18n.t('ui.liveRealTime')
    this.liveTextEl.textContent = resolveLiveBadgeLabel()

    this.telemetryTicker.updateTranslations(getFocusedBodyName(this.host.sceneManager) || 'Earth')

    this.dateLabel.title = i18n.t('datepicker.calendarTitle') || 'Open Mission Calendar'
    this.dateLabel.innerHTML = buildDateLabelInnerHtml()
  }

  public dispose(): void {
    if (this.customDatePicker) {
      this.customDatePicker.dispose()
      this.customDatePicker = null
    }
    if (this.telemetryTicker.element.parentElement) {
      this.telemetryTicker.element.parentElement.removeChild(this.telemetryTicker.element)
    }
    if (this.panel.parentElement) {
      this.panel.parentElement.removeChild(this.panel)
    }
  }
}
