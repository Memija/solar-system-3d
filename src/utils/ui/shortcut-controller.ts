import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import type { HeaderSlotUIContext } from '../../types'
import {
  dismissActiveModal,
  dismissTopOverlay,
  isFormInputTarget,
  isInteractiveSpaceTarget,
  SHORTCUT_HANDLERS,
} from './shortcut-actions'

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

  /**
   * Dismisses only the topmost open UI overlay on Escape, falling back to
   * detaching the camera only when no UI overlay was open.
   */
  private handleLayeredEscape(inFormInput: boolean): void {
    const ui = this.ui
    if (dismissTopOverlay(ui) || dismissActiveModal(ui)) {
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

  private handleSpeedKey(key: string): boolean {
    if (key === '[' || key === '-') {
      this.ui.slowDown()
      return true
    }
    if (key === ']' || key === '=' || key === '+') {
      this.ui.speedUp()
      return true
    }
    return false
  }

  private handleSpaceKey(event: KeyboardEvent, target: HTMLElement | null): void {
    if (isInteractiveSpaceTarget(target)) {
      return
    }
    event.preventDefault()
    this.ui.togglePause()
    this.syncHeaderSlots()
  }

  private syncHeaderSlots(): void {
    if (this.ui.headerSlotsContainer) {
      HeaderSlotsManager.updateSlotStates(this.ui.headerSlotsContainer, this.ui)
    }
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) {
      return
    }

    const target = event.target as HTMLElement | null
    const inFormInput = isFormInputTarget(target)

    if (event.key === 'Escape') {
      this.handleLayeredEscape(inFormInput)
      return
    }
    if (inFormInput || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    if (this.handleSpeedKey(event.key)) {
      this.syncHeaderSlots()
      return
    }
    if (event.repeat) {
      return
    }
    if (event.code === 'Space') {
      this.handleSpaceKey(event, target)
      return
    }

    const handler = SHORTCUT_HANDLERS.get(event.key.toLowerCase())
    if (handler) {
      handler(this.ui, event)
      this.syncHeaderSlots()
    }
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownBound)
    }
  }
}
