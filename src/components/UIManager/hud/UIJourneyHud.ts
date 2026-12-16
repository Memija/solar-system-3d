import { i18n } from '../../../i18n'
import { svgIcon } from '../../../utils/ui'
import type {
  SceneManager,
  SpacecraftJourneyPhase,
  SpacecraftJourneyState,
} from '../../Scene/SceneManager'

export interface UIJourneyHudHost {
  sceneManager: SceneManager
  uiContainer: HTMLElement
  isMeasureHudVisible: () => boolean
  onJourneyPlay?: () => void
}

const JOURNEY_PHASE_MAP: Record<SpacecraftJourneyPhase, readonly [string, string]> = {
  launch: ['journey.phaseLaunch', 'Launch Departure'],
  transfer: ['journey.phaseTransfer', 'Transfer Trajectory'],
  cruise: ['journey.phaseCruise', 'Deep Space Cruise'],
  orbit: ['journey.phaseOrbit', 'In Orbit'],
  return: ['journey.phaseReturn', 'Earth Return'],
  interstellar: ['journey.phaseInterstellar', 'Interstellar Space'],
  arrived: ['journey.phaseArrived', 'Arrived'],
  ended: ['journey.phaseEnded', 'Mission Ended'],
}

function getJourneyPhaseLabel(phase: SpacecraftJourneyPhase): string {
  const [key, fallback] = JOURNEY_PHASE_MAP[phase] ?? ['journey.phaseCruise', 'Deep Space Cruise']
  const val = i18n.t(key)
  return val && val !== key ? val : fallback
}

/**
 * Manages the interactive Spacecraft Journey timeline HUD bar (#journeyHudBar).
 */
export class UIJourneyHud {
  private readonly host: UIJourneyHudHost
  private hudBar: HTMLElement | null = null
  private nameEl: HTMLElement | null = null
  private phaseEl: HTMLElement | null = null
  private dateEl: HTMLElement | null = null
  private sliderEl: HTMLInputElement | null = null
  private playPauseBtn: HTMLButtonElement | null = null
  private replayBtn: HTMLButtonElement | null = null
  private closeBtn: HTMLButtonElement | null = null

  private lastDateStr: string = ''
  private lastPhase: string = ''
  private lastPaused: boolean | null = null
  private lastComplete: boolean | null = null
  private lastSliderVal: number = -1

  constructor(host: UIJourneyHudHost) {
    this.host = host
  }

  public init(): void {
    this.createBar()
    this.host.sceneManager.onJourneyStateChange = () => {
      this.update()
    }
    this.update()
  }

  public invalidateTranslations(): void {
    this.lastPhase = ''
    this.lastPaused = null
    this.lastComplete = null
  }

  private createBar(): HTMLElement {
    if (this.hudBar) {
      return this.hudBar
    }

    const hud = document.createElement('div')
    hud.className = 'journey-hud-bar'
    hud.id = 'journeyHudBar'
    hud.style.display = 'none'

    const icon = document.createElement('span')
    icon.className = 'journey-hud-icon'
    icon.innerHTML = svgIcon('rocket')
    hud.appendChild(icon)

    const meta = document.createElement('div')
    meta.className = 'journey-hud-meta'

    const nameEl = document.createElement('span')
    nameEl.className = 'journey-hud-name'
    meta.appendChild(nameEl)

    const phaseEl = document.createElement('span')
    phaseEl.className = 'journey-hud-phase'
    meta.appendChild(phaseEl)

    hud.appendChild(meta)

    const dateEl = document.createElement('span')
    dateEl.className = 'journey-hud-date'
    hud.appendChild(dateEl)

    const slider = document.createElement('input')
    slider.type = 'range'
    slider.min = '0'
    slider.max = '1000'
    slider.value = '0'
    slider.className = 'journey-hud-scrubber'
    slider.setAttribute('aria-label', i18n.t('journey.timelineAria') || 'Mission Journey Timeline')
    slider.addEventListener('input', (event: Event) => {
      event.stopPropagation()
      const frac = Math.max(0, Math.min(1, Number(slider.value) / 1000))
      this.host.sceneManager.seekSpacecraftJourney?.(frac)
      this.update()
    })
    hud.appendChild(slider)

    const actions = document.createElement('div')
    actions.className = 'journey-hud-actions'

    const playPauseBtn = document.createElement('button')
    playPauseBtn.type = 'button'
    playPauseBtn.className = 'journey-action-btn play-pause-btn'
    playPauseBtn.innerHTML = svgIcon('pause')
    playPauseBtn.onclick = (event: MouseEvent) => {
      event.stopPropagation()
      const state = this.host.sceneManager.getSpacecraftJourneyState?.()
      if (!state) {
        return
      }
      if (state.isComplete) {
        this.host.sceneManager.replaySpacecraftJourney?.()
        this.host.onJourneyPlay?.()
      } else {
        const nextPaused = !state.isPaused
        this.host.sceneManager.setSpacecraftJourneyPaused?.(nextPaused)
        if (!nextPaused) {
          this.host.onJourneyPlay?.()
        }
      }
      this.update()
    }
    actions.appendChild(playPauseBtn)

    const replayBtn = document.createElement('button')
    replayBtn.type = 'button'
    replayBtn.className = 'journey-action-btn replay-btn'
    const replayLabel = i18n.t('journey.replay') || 'Replay'
    replayBtn.innerHTML = `${svgIcon('reset')} <span class="journey-btn-label">${replayLabel}</span>`
    replayBtn.title = replayLabel
    replayBtn.setAttribute('aria-label', replayLabel)
    replayBtn.onclick = (event: MouseEvent) => {
      event.stopPropagation()
      this.host.sceneManager.replaySpacecraftJourney?.()
      this.host.onJourneyPlay?.()
      this.update()
    }
    actions.appendChild(replayBtn)

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'journey-action-btn close-btn'
    const closeLabel = i18n.t('journey.close') || 'Close Journey'
    closeBtn.innerHTML = svgIcon('close')
    closeBtn.title = closeLabel
    closeBtn.setAttribute('aria-label', closeLabel)
    closeBtn.onclick = (event: MouseEvent) => {
      event.stopPropagation()
      this.host.sceneManager.stopSpacecraftJourney?.(true)
      this.update()
    }
    actions.appendChild(closeBtn)

    hud.appendChild(actions)

    this.hudBar = hud
    this.nameEl = nameEl
    this.phaseEl = phaseEl
    this.dateEl = dateEl
    this.sliderEl = slider
    this.playPauseBtn = playPauseBtn
    this.replayBtn = replayBtn
    this.closeBtn = closeBtn
    this.host.uiContainer.appendChild(hud)
    return hud
  }

  public update(): void {
    if (!this.hudBar) {
      return
    }
    const state: SpacecraftJourneyState | null | undefined =
      this.host.sceneManager.getSpacecraftJourneyState?.()
    if (!state) {
      if (this.hudBar.style.display !== 'none') {
        this.hudBar.style.display = 'none'
      }
      this.lastDateStr = ''
      this.lastPhase = ''
      this.lastPaused = null
      this.lastComplete = null
      this.lastSliderVal = -1
      return
    }

    if (this.hudBar.style.display !== 'flex') {
      this.hudBar.style.display = 'flex'
    }

    this.hudBar.classList.toggle('has-measure-hud', this.host.isMeasureHudVisible())

    const localizedName = i18n.getSpacecraftName(state.spacecraftName) || state.spacecraftName
    if (this.nameEl && this.nameEl.textContent !== localizedName) {
      this.nameEl.textContent = localizedName
    }

    const simDate = this.host.sceneManager.simDate || new Date(state.startMs)
    const yyyy = simDate.getUTCFullYear()
    const mm = String(simDate.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(simDate.getUTCDate()).padStart(2, '0')
    const dateStr = `${yyyy}-${mm}-${dd}`
    if (dateStr !== this.lastDateStr) {
      this.lastDateStr = dateStr
      if (this.dateEl) {
        this.dateEl.textContent = dateStr
      }
    }

    const sliderVal = Math.round(Math.max(0, Math.min(1, state.progress)) * 1000)
    if (sliderVal !== this.lastSliderVal && this.sliderEl) {
      this.lastSliderVal = sliderVal
      this.sliderEl.value = String(sliderVal)
      this.sliderEl.style.setProperty('--journey-pct', `${(sliderVal / 10).toFixed(1)}%`)
    }

    if (state.phase !== this.lastPhase && this.phaseEl) {
      this.lastPhase = state.phase
      this.phaseEl.textContent = getJourneyPhaseLabel(state.phase)
      this.phaseEl.setAttribute('data-phase', state.phase)
    }

    if (state.isPaused !== this.lastPaused || state.isComplete !== this.lastComplete) {
      this.syncControlButtons(state)
    }
  }

  private syncControlButtons(state: SpacecraftJourneyState): void {
    this.lastPaused = state.isPaused
    this.lastComplete = state.isComplete
    const showPlayIcon = state.isPaused || state.isComplete

    if (this.playPauseBtn) {
      this.playPauseBtn.innerHTML = svgIcon(showPlayIcon ? 'play' : 'pause')
      const label = showPlayIcon
        ? i18n.t('journey.play') || 'Resume Journey'
        : i18n.t('journey.pause') || 'Pause Journey'
      this.playPauseBtn.title = label
      this.playPauseBtn.setAttribute('aria-label', label)
    }
    if (this.replayBtn) {
      const replayLabel = i18n.t('journey.replay') || 'Replay'
      this.replayBtn.innerHTML = `${svgIcon('reset')} <span class="journey-btn-label">${replayLabel}</span>`
      this.replayBtn.title = replayLabel
      this.replayBtn.setAttribute('aria-label', replayLabel)
    }
    if (this.closeBtn) {
      const closeLabel = i18n.t('journey.close') || 'Close Journey'
      this.closeBtn.title = closeLabel
      this.closeBtn.setAttribute('aria-label', closeLabel)
    }
    if (this.sliderEl) {
      this.sliderEl.setAttribute(
        'aria-label',
        i18n.t('journey.timelineAria') || 'Mission Journey Timeline',
      )
    }
    this.hudBar?.classList.toggle('is-complete', state.isComplete)
  }

  public dispose(): void {
    if (this.hudBar?.parentElement) {
      this.hudBar.parentElement.removeChild(this.hudBar)
      this.hudBar = null
    }
    if (this.host.sceneManager) {
      this.host.sceneManager.onJourneyStateChange = undefined
    }
  }
}
