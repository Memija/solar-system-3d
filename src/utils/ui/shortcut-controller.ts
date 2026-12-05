import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import { PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotUIContext } from '../../types'
import { svgIcon } from './svg-icons'

interface DismissibleOverlay {
  isOpen?: boolean
  hide: () => void
}

export interface ShortcutControllerUIContext extends HeaderSlotUIContext {
  headerSlotsContainer?: HTMLElement | null
  closeLangDropdown?: (() => void) | null
  controlCenter?: {
    isOpen?: boolean
    tooltipElement?: HTMLElement | null
    hideOptionTooltip?: () => void
    close?: () => void
    syncSwitches?: () => void
  } | null
  performanceMonitor?: {
    getVisible?: () => boolean
    toggle: () => boolean
    isTooltipVisible?: () => boolean
    hideTelemetryTooltip?: () => void
  }
  customDatePicker?: {
    isOpen?: boolean
    isYearModalActive?: () => boolean
    dismissYearModal?: () => void
    closePopup?: () => void
  } | null
  audioManager: NonNullable<HeaderSlotUIContext['audioManager']> & { toggle: () => boolean }
  modal: {
    isOpen?: boolean
    titleElement?: HTMLElement | null
    show: (data: { titleKey?: string; descKey?: string; name: string; description: string }) => void
    hide: () => void
    isShowingPopup: (key: string) => boolean
  }
  getActiveModalOverlays?: () => {
    shortcutsModal?: DismissibleOverlay | null
    headerSlotsModal?: DismissibleOverlay | null
    eventModal?: DismissibleOverlay | null
    primaryModal?: DismissibleOverlay | null
  }
  togglePause: () => void
  slowDown: () => void
  speedUp: () => void
  hideInfo: () => void
  toggleShortcutsModal: () => void
  setTourMode: (active: boolean) => void
  toggleMinimap: () => void
  setRealisticDistances: (active: boolean) => void
  syncDropdownSelection?: (targetName: string, targetType?: string) => void
  updateMeasureHud: () => void
}

const INTERACTIVE_SPACE_TAGS = new Set(['button', 'a', 'input'])
const INTERACTIVE_SPACE_ROLES = new Set(['button', 'tab', 'option', 'switch'])

const DIGIT_BODY_MAP: Record<string, string> = {
  '0': 'Sun',
  '1': 'Mercury',
  '2': 'Venus',
  '3': 'Earth',
  '4': 'Mars',
  '5': 'Jupiter',
  '6': 'Saturn',
  '7': 'Uranus',
  '8': 'Neptune',
  '9': 'Pluto',
}

/**
 * ShortcutController
 * Manages global keyboard shortcuts and layered Escape dismissal across all
 * observatory overlays, drawers, dropdowns, and modals.
 */
export class ShortcutController {
  private readonly ui: ShortcutControllerUIContext
  private readonly onKeyDownBound: (event: KeyboardEvent) => void

  constructor(ui: ShortcutControllerUIContext) {
    this.ui = ui
    this.onKeyDownBound = (event: KeyboardEvent) => this.handleKeyDown(event)
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDownBound)
    }
  }

  private isFormInputTarget(target: HTMLElement | null): boolean {
    if (!target) {
      return false
    }
    const tag = target.tagName?.toLowerCase()
    const inputType = (target as HTMLInputElement)?.type?.toLowerCase()
    return (
      tag === 'textarea' ||
      tag === 'select' ||
      (tag === 'input' &&
        inputType !== 'checkbox' &&
        inputType !== 'radio' &&
        inputType !== 'range') ||
      Boolean(target.isContentEditable)
    )
  }

  private isInteractiveSpaceTarget(target: HTMLElement | null): boolean {
    if (!target) {
      return false
    }
    const role = target.getAttribute?.('role')
    return (
      INTERACTIVE_SPACE_TAGS.has(target.tagName?.toLowerCase()) ||
      Boolean(role && INTERACTIVE_SPACE_ROLES.has(role))
    )
  }

  private dismissTopOverlay(): boolean {
    const ui = this.ui
    if (ui.controlCenter?.tooltipElement?.classList.contains('visible')) {
      ui.controlCenter.hideOptionTooltip?.()
      return true
    }
    if (ui.performanceMonitor?.isTooltipVisible?.()) {
      ui.performanceMonitor.hideTelemetryTooltip?.()
      return true
    }
    if (ui.customDatePicker?.isYearModalActive?.()) {
      ui.customDatePicker.dismissYearModal?.()
      return true
    }
    if (ui.customDatePicker?.isOpen) {
      ui.customDatePicker.closePopup?.()
      return true
    }
    const hasOpenLang =
      typeof document !== 'undefined' &&
      Boolean(document.querySelector('.lang-switcher-container.open'))
    if (hasOpenLang && ui.closeLangDropdown) {
      ui.closeLangDropdown()
      return true
    }
    return false
  }

  private dismissActiveModal(): boolean {
    const ui = this.ui
    const overlays = ui.getActiveModalOverlays?.()
    if (overlays?.shortcutsModal?.isOpen) {
      overlays.shortcutsModal.hide()
      return true
    }
    if (overlays?.headerSlotsModal?.isOpen) {
      overlays.headerSlotsModal.hide()
      return true
    }
    if (overlays?.eventModal?.isOpen) {
      overlays.eventModal.hide()
      return true
    }
    if (overlays?.primaryModal?.isOpen) {
      overlays.primaryModal.hide()
      ui.hideInfo()
      return true
    }
    if (ui.controlCenter?.isOpen) {
      ui.controlCenter.close?.()
      return true
    }
    return false
  }

  /**
   * Dismisses only the topmost open UI overlay on Escape, falling back to
   * detaching the camera only when no UI overlay was open.
   */
  private handleLayeredEscape(inFormInput: boolean): void {
    const ui = this.ui
    if (this.dismissTopOverlay() || this.dismissActiveModal()) {
      return
    }

    if (ui.sceneManager?.measureMode && typeof ui.sceneManager.toggleMeasureMode === 'function') {
      ui.sceneManager.toggleMeasureMode(false)
      ui.controlCenter?.syncSwitches?.()
      ui.updateMeasureHud()
      this.syncHeaderSlots()
      return
    }

    if (!inFormInput && typeof ui.sceneManager?.detachCamera === 'function') {
      ui.sceneManager.detachCamera()
      ui.controlCenter?.syncSwitches?.()
      this.syncHeaderSlots()
    }
  }

  private syncHeaderSlots(): void {
    if (this.ui.headerSlotsContainer) {
      HeaderSlotsManager.updateSlotStates(this.ui.headerSlotsContainer, this.ui)
    }
  }

  private syncAndTick(): void {
    this.ui.controlCenter?.syncSwitches?.()
    this.ui.audioManager?.playTick?.()
  }

  private toggleMeteorsShortcut(): void {
    const ui = this.ui
    const sm = ui.sceneManager
    if (typeof ui.setMeteorsVisible === 'function') {
      ui.setMeteorsVisible(!sm?.showMeteors)
      ui.audioManager?.playTick?.()
      return
    }
    if (typeof sm?.toggleMeteors === 'function') {
      const next = !sm.showMeteors
      sm.toggleMeteors(next)
      if (next) {
        sm.focusOnBody?.('Earth')
        ui.syncDropdownSelection?.('Earth', 'Planet')
        const name = i18n.t('popups.meteorsTitle')
        const description = i18n.t('popups.meteorsDesc')
        ui.modal.show({
          titleKey: 'popups.meteorsTitle',
          descKey: 'popups.meteorsDesc',
          name,
          description,
        })
      } else if (
        ui.modal.isOpen &&
        (ui.modal.isShowingPopup('popups.meteorsTitle') ||
          ui.modal.titleElement?.textContent === i18n.t('popups.meteorsTitle'))
      ) {
        ui.modal.hide()
      }
    }
    this.syncAndTick()
  }

  private toggleBloomShortcut(): void {
    const sm = this.ui.sceneManager
    if (typeof sm?.toggleBloom === 'function') {
      sm.toggleBloom()
    } else if (sm?.bloomPass) {
      sm.bloomPass.enabled = !sm.bloomPass.enabled
      PreferencesManager.set('enableBloom', sm.bloomPass.enabled)
    } else {
      PreferencesManager.set('enableBloom', !PreferencesManager.get('enableBloom'))
    }
    this.syncAndTick()
  }

  private handleAudioAndPerfKeys(lower: string, event: KeyboardEvent): boolean {
    const ui = this.ui
    if (lower === 's') {
      const enabled = ui.audioManager.toggle()
      const soundBtn = document.getElementById('hudSoundBtn')
      if (soundBtn) {
        soundBtn.innerHTML = svgIcon(enabled ? 'audio-on' : 'audio-off')
        soundBtn.classList.toggle('active', enabled)
        soundBtn.setAttribute('aria-pressed', String(enabled))
      }
      ui.controlCenter?.syncSwitches?.()
      return true
    }
    if (lower === 'p') {
      event.preventDefault()
      const visible = ui.performanceMonitor?.toggle() ?? false
      const perfBtn = document.getElementById('hudPerfBtn')
      if (perfBtn) {
        perfBtn.classList.toggle('active', visible)
        perfBtn.setAttribute('aria-pressed', String(visible))
      }
      this.syncAndTick()
      return true
    }
    if (lower === 'f') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {})
      } else {
        document.exitFullscreen?.().catch(() => {})
      }
      return true
    }
    if (lower === 'k') {
      ui.audioManager?.playShutter?.()
      ui.sceneManager?.captureScreenshot?.(ui.cameraTarget)
      return true
    }
    return false
  }

  private handleCameraKeys(lower: string): boolean {
    const ui = this.ui
    const sm = ui.sceneManager
    if (lower === 't') {
      ui.setTourMode(!sm?.tourMode)
      ui.audioManager?.playTick?.()
      return true
    }
    if (lower === 'a') {
      const target = ui.cameraTarget
      if (target) {
        const star = sm?.starMeshes?.find((m) => m.userData?.name === target)
        const isConstellation = sm?.constellationManager?.constellationMeshes?.some(
          (g) => g.userData?.name === target,
        )
        if (star) {
          sm?.focusOnStar?.(star)
        } else if (isConstellation) {
          sm?.focusOnConstellation?.(target)
        } else {
          sm?.focusOnBody?.(target)
        }
        this.syncAndTick()
      }
      return true
    }
    if (lower === 'v') {
      if (ui.cameraTarget && typeof sm?.setSurfaceView === 'function') {
        sm.setSurfaceView(ui.cameraTarget)
        this.syncAndTick()
      }
      return true
    }
    if (lower === 'd') {
      if (typeof sm?.detachCamera === 'function') {
        sm.detachCamera()
        this.syncAndTick()
      }
      return true
    }
    return false
  }

  private handleLayerToggleKey(lower: string): boolean {
    const sm = this.ui.sceneManager
    if (lower === 'c') {
      const next = !(sm?.showConstellations ?? sm?.constellationManager?.isVisible ?? true)
      if (typeof sm?.toggleConstellations === 'function') {
        sm.toggleConstellations(next)
      } else {
        sm?.constellationManager?.toggleVisibility?.(next)
      }
      this.syncAndTick()
      return true
    }
    if (lower === 'y') {
      this.toggleMeteorsShortcut()
      return true
    }
    if (lower === 'r') {
      this.ui.setRealisticDistances(!sm?.realisticDistances)
      this.ui.audioManager?.playTick?.()
      return true
    }
    if (lower === 'b') {
      this.toggleBloomShortcut()
      return true
    }

    const simpleToggles: Record<string, (() => void) | undefined> = {
      o: () => sm?.toggleOrbits?.(!sm.showOrbits),
      n: () => sm?.toggleMoons?.(!sm.showMoons),
      e: () => sm?.toggleAsteroids?.(!sm.showAsteroids),
      u: () => sm?.toggleKuiperBelt?.(!sm.showKuiperBelt),
      w: () => sm?.toggleDwarfPlanets?.(!sm.showDwarfPlanets),
      q: () => sm?.toggleComets?.(!sm.showComets),
      j: () => sm?.toggleSpacecrafts?.(!sm.showSpacecrafts),
      i: () => sm?.toggleTrails?.(!sm.showTrails),
      l: () => sm?.toggleRealisticLighting?.(!sm.realisticLighting),
      g: () => sm?.toggleEclipticGrid?.(!sm.showEclipticGrid),
      z: () => sm?.toggleHabitableZone?.(!sm.showHabitableZone),
      x: () => sm?.toggleAxes?.(!sm.showAxes),
    }

    const toggleAction = simpleToggles[lower]
    if (!toggleAction) {
      return false
    }
    toggleAction()
    this.syncAndTick()
    return true
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    const inFormInput = this.isFormInputTarget(target)

    if (event.key === 'Escape') {
      this.handleLayeredEscape(inFormInput)
      return
    }
    if (inFormInput || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }

    const lower = event.key.toLowerCase()
    if (event.code === 'Space') {
      if (this.isInteractiveSpaceTarget(target)) {
        return
      }
      event.preventDefault()
      this.ui.togglePause()
    } else if (DIGIT_BODY_MAP[event.key]) {
      EventBus.emit('select-celestial-body', { name: DIGIT_BODY_MAP[event.key] })
    } else if (event.key === '[' || event.key === '-') {
      this.ui.slowDown()
    } else if (event.key === ']' || event.key === '=' || event.key === '+') {
      this.ui.speedUp()
    } else if (event.key === '?' || event.key === '/' || lower === 'h') {
      this.ui.toggleShortcutsModal()
    } else if (lower === 'm') {
      event.preventDefault()
      this.ui.toggleMinimap()
      this.ui.audioManager?.playTick?.()
    } else if (!this.handleAudioAndPerfKeys(lower, event) && !this.handleCameraKeys(lower)) {
      this.handleLayerToggleKey(lower)
    }

    this.syncHeaderSlots()
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownBound)
    }
  }
}
