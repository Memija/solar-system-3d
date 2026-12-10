import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import { PreferencesManager } from '../../store/preferences-manager'
import {
  dismissActiveModal,
  dismissTopOverlay,
  isFormInputTarget,
  isInteractiveSpaceTarget,
  SHORTCUT_HANDLERS,
} from './shortcut-actions'
import type { ShortcutControllerUIContext } from './shortcut-controller'

function createMockUI(): ShortcutControllerUIContext {
  return {
    cameraTarget: 'Earth',
    headerSlotsContainer: null,
    closeLangDropdown: vi.fn(),
    controlCenter: {
      isOpen: false,
      tooltipElement: null,
      hideOptionTooltip: vi.fn(),
      close: vi.fn(),
      syncSwitches: vi.fn(),
    },
    performanceMonitor: {
      toggle: vi.fn(() => true),
      isTooltipVisible: vi.fn(() => false),
      hideTelemetryTooltip: vi.fn(),
    },
    customDatePicker: {
      isOpen: false,
      isYearModalActive: vi.fn(() => false),
      dismissYearModal: vi.fn(),
      closePopup: vi.fn(),
    },
    audioManager: {
      toggle: vi.fn(() => true),
      playTick: vi.fn(),
      playShutter: vi.fn(),
    },
    modal: {
      isOpen: false,
      titleElement: null,
      show: vi.fn(),
      hide: vi.fn(),
      isShowingPopup: vi.fn(() => false),
    },
    sceneManager: {
      tourMode: false,
      showConstellations: true,
      showOrbits: true,
      showMoons: true,
      showAsteroids: true,
      showKuiperBelt: true,
      showDwarfPlanets: true,
      showComets: true,
      showSpacecrafts: true,
      showMeteors: false,
      showTrails: true,
      realisticDistances: false,
      realisticLighting: true,
      showEclipticGrid: false,
      showHabitableZone: false,
      showAxes: false,
      measureMode: false,
      starMeshes: [],
      focusOnBody: vi.fn(),
      focusOnStar: vi.fn(),
      focusOnConstellation: vi.fn(),
      setSurfaceView: vi.fn(),
      detachCamera: vi.fn(),
      toggleConstellations: vi.fn(),
      toggleOrbits: vi.fn(),
      toggleMoons: vi.fn(),
      toggleAsteroids: vi.fn(),
      toggleKuiperBelt: vi.fn(),
      toggleDwarfPlanets: vi.fn(),
      toggleComets: vi.fn(),
      toggleSpacecrafts: vi.fn(),
      toggleMeteors: vi.fn(),
      toggleTrails: vi.fn(),
      toggleBloom: vi.fn(),
      toggleRealisticLighting: vi.fn(),
      toggleEclipticGrid: vi.fn(),
      toggleHabitableZone: vi.fn(),
      toggleAxes: vi.fn(),
      toggleMeasureMode: vi.fn(),
      captureScreenshot: vi.fn(),
    },
    togglePause: vi.fn(),
    slowDown: vi.fn(),
    speedUp: vi.fn(),
    hideInfo: vi.fn(),
    toggleShortcutsModal: vi.fn(),
    setTourMode: vi.fn(),
    toggleMinimap: vi.fn(),
    setRealisticDistances: vi.fn(),
    syncDropdownSelection: vi.fn(),
    updateMeasureHud: vi.fn(),
  }
}

describe('shortcut-actions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  describe('isFormInputTarget', () => {
    it('identifies text inputs, textareas, selects, and contenteditable elements', () => {
      expect(isFormInputTarget(null)).toBe(false)
      expect(isFormInputTarget(document.createElement('div'))).toBe(false)
      expect(isFormInputTarget(document.createElement('textarea'))).toBe(true)
      expect(isFormInputTarget(document.createElement('select'))).toBe(true)

      const textInput = document.createElement('input')
      textInput.type = 'text'
      expect(isFormInputTarget(textInput)).toBe(true)

      for (const nonTextType of ['checkbox', 'radio', 'range']) {
        const input = document.createElement('input')
        input.type = nonTextType
        expect(isFormInputTarget(input)).toBe(false)
      }

      const editable = document.createElement('div')
      Object.defineProperty(editable, 'isContentEditable', { value: true })
      expect(isFormInputTarget(editable)).toBe(true)
    })
  })

  describe('isInteractiveSpaceTarget', () => {
    it('recognizes interactive HTML tags and ARIA roles while ignoring plain elements', () => {
      expect(isInteractiveSpaceTarget(null)).toBe(false)
      expect(isInteractiveSpaceTarget(document.createElement('div'))).toBe(false)

      for (const tag of ['button', 'a', 'input', 'summary']) {
        expect(isInteractiveSpaceTarget(document.createElement(tag))).toBe(true)
      }

      for (const role of ['button', 'tab', 'option', 'switch', 'checkbox', 'radio', 'menuitem']) {
        const el = document.createElement('span')
        el.setAttribute('role', role)
        expect(isInteractiveSpaceTarget(el)).toBe(true)
      }
    })
  })

  describe('dismissTopOverlay', () => {
    it('dismisses floating overlays in strict priority order and returns false when none are open', () => {
      const ui = createMockUI()
      const tooltip = document.createElement('div')
      tooltip.className = 'visible'
      ui.controlCenter!.tooltipElement = tooltip
      ui.performanceMonitor!.isTooltipVisible = vi.fn(() => true)
      ui.customDatePicker!.isYearModalActive = vi.fn(() => true)
      ui.customDatePicker!.isOpen = true
      const langWrap = document.createElement('div')
      langWrap.className = 'lang-switcher-container open'
      document.body.appendChild(langWrap)

      expect(dismissTopOverlay(ui)).toBe(true)
      expect(ui.controlCenter!.hideOptionTooltip).toHaveBeenCalledTimes(1)

      tooltip.classList.remove('visible')
      expect(dismissTopOverlay(ui)).toBe(true)
      expect(ui.performanceMonitor!.hideTelemetryTooltip).toHaveBeenCalledTimes(1)

      ui.performanceMonitor!.isTooltipVisible = vi.fn(() => false)
      expect(dismissTopOverlay(ui)).toBe(true)
      expect(ui.customDatePicker!.dismissYearModal).toHaveBeenCalledTimes(1)

      ui.customDatePicker!.isYearModalActive = vi.fn(() => false)
      expect(dismissTopOverlay(ui)).toBe(true)
      expect(ui.customDatePicker!.closePopup).toHaveBeenCalledTimes(1)

      ui.customDatePicker!.isOpen = false
      expect(dismissTopOverlay(ui)).toBe(true)
      expect(ui.closeLangDropdown).toHaveBeenCalledTimes(1)

      langWrap.remove()
      expect(dismissTopOverlay(ui)).toBe(false)
    })
  })

  describe('dismissActiveModal', () => {
    it('dismisses modals and control center in priority order and returns false when closed', () => {
      const ui = createMockUI()
      const shortcutsHide = vi.fn()
      const slotsHide = vi.fn()
      const eventHide = vi.fn()
      const primaryHide = vi.fn()

      const state = {
        shortcutsModal: { isOpen: true, hide: shortcutsHide },
        headerSlotsModal: { isOpen: true, hide: slotsHide },
        eventModal: { isOpen: true, hide: eventHide },
        primaryModal: { isOpen: true, hide: primaryHide },
      }
      ui.getActiveModalOverlays = () => state
      ui.controlCenter!.isOpen = true

      expect(dismissActiveModal(ui)).toBe(true)
      expect(shortcutsHide).toHaveBeenCalledTimes(1)

      state.shortcutsModal.isOpen = false
      expect(dismissActiveModal(ui)).toBe(true)
      expect(slotsHide).toHaveBeenCalledTimes(1)

      state.headerSlotsModal.isOpen = false
      expect(dismissActiveModal(ui)).toBe(true)
      expect(eventHide).toHaveBeenCalledTimes(1)

      state.eventModal.isOpen = false
      expect(dismissActiveModal(ui)).toBe(true)
      expect(primaryHide).toHaveBeenCalledTimes(1)
      expect(ui.hideInfo).toHaveBeenCalledTimes(1)

      state.primaryModal.isOpen = false
      expect(dismissActiveModal(ui)).toBe(true)
      expect(ui.controlCenter!.close).toHaveBeenCalledTimes(1)

      ui.controlCenter!.isOpen = false
      expect(dismissActiveModal(ui)).toBe(false)
    })
  })

  describe('SHORTCUT_HANDLERS', () => {
    it('maps digits 0-9 to Sun through Pluto and ?, /, h to toggleShortcutsModal', () => {
      const ui = createMockUI()
      const evt = new KeyboardEvent('keydown')
      const selected: string[] = []
      const off = EventBus.on('select-celestial-body', (payload) =>
        selected.push(typeof payload === 'string' ? payload : payload.name),
      )

      for (let d = 0; d <= 9; d++) {
        SHORTCUT_HANDLERS.get(String(d))?.(ui, evt)
      }
      expect(selected).toEqual([
        'Sun',
        'Mercury',
        'Venus',
        'Earth',
        'Mars',
        'Jupiter',
        'Saturn',
        'Uranus',
        'Neptune',
        'Pluto',
      ])

      SHORTCUT_HANDLERS.get('?')?.(ui, evt)
      SHORTCUT_HANDLERS.get('/')?.(ui, evt)
      SHORTCUT_HANDLERS.get('h')?.(ui, evt)
      expect(ui.toggleShortcutsModal).toHaveBeenCalledTimes(3)
      off()
    })

    it('handles fullscreen enter/exit, audio off state, and camera focus edge cases', () => {
      const ui = createMockUI()
      const evt = new KeyboardEvent('keydown')

      // Audio toggle off icon branch
      ui.audioManager.toggle = vi.fn(() => false)
      const soundBtn = document.createElement('button')
      soundBtn.id = 'hudSoundBtn'
      document.body.appendChild(soundBtn)
      SHORTCUT_HANDLERS.get('s')?.(ui, evt)
      expect(soundBtn.innerHTML).toContain('data-icon="audio-off"')
      expect(soundBtn.getAttribute('aria-pressed')).toBe('false')

      // Fullscreen exit branch when already in fullscreen
      const origFsEl = Object.getOwnPropertyDescriptor(document, 'fullscreenElement')
      const origExitFs = document.exitFullscreen
      const exitFsMock = vi.fn().mockRejectedValue(new Error('not active'))
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: document.documentElement,
      })
      document.exitFullscreen = exitFsMock
      SHORTCUT_HANDLERS.get('f')?.(ui, evt)
      expect(exitFsMock).toHaveBeenCalledTimes(1)
      document.exitFullscreen = origExitFs
      if (origFsEl) {
        Object.defineProperty(document, 'fullscreenElement', origFsEl)
      } else {
        delete (document as unknown as Record<string, unknown>).fullscreenElement
      }

      // Focus shortcut is a no-op when cameraTarget is empty
      ui.cameraTarget = ''
      SHORTCUT_HANDLERS.get('a')?.(ui, evt)
      expect(ui.sceneManager!.focusOnBody).not.toHaveBeenCalled()
    })

    it('handles constellation fallback, meteor modal title fallback, bloom fallbacks, and missing sceneManager', () => {
      const ui = createMockUI()
      const evt = new KeyboardEvent('keydown')

      // Constellation fallback to constellationManager.toggleVisibility
      const toggleVis = vi.fn()
      delete ui.sceneManager!.toggleConstellations
      delete ui.sceneManager!.showConstellations
      ui.sceneManager!.constellationManager = {
        isVisible: false,
        toggleVisibility: toggleVis,
      }
      SHORTCUT_HANDLERS.get('c')?.(ui, evt)
      expect(toggleVis).toHaveBeenCalledWith(true)

      // Meteors toggle off closes modal matched via titleElement.textContent
      const titleEl = document.createElement('h2')
      titleEl.textContent = i18n.t('popups.meteorsTitle')
      ui.sceneManager!.showMeteors = true
      ui.modal.isOpen = true
      ui.modal.titleElement = titleEl
      SHORTCUT_HANDLERS.get('y')?.(ui, evt)
      expect(ui.modal.hide).toHaveBeenCalledTimes(1)

      // Bloom fallback without toggleBloom or bloomPass
      const prefSpy = vi.spyOn(PreferencesManager, 'set')
      delete ui.sceneManager!.toggleBloom
      delete ui.sceneManager!.bloomPass
      SHORTCUT_HANDLERS.get('b')?.(ui, evt)
      expect(prefSpy).toHaveBeenCalledWith('enableBloom', expect.any(Boolean))

      // Layer toggle handles missing sceneManager safely
      ui.sceneManager = undefined
      expect(() => SHORTCUT_HANDLERS.get('o')?.(ui, evt)).not.toThrow()
      expect(ui.audioManager.playTick).toHaveBeenCalled()
    })
  })
})
