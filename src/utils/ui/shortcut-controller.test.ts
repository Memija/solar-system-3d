import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import { EventBus } from '../../store/event-bus'
import { PreferencesManager } from '../../store/preferences-manager'
import { ShortcutController, type ShortcutControllerUIContext } from './shortcut-controller'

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
    updateMeasureHud: vi.fn(),
  }
}

describe('ShortcutController', () => {
  let ui: ShortcutControllerUIContext
  let controller: ShortcutController

  beforeEach(() => {
    ui = createMockUI()
    controller = new ShortcutController(ui)
  })

  afterEach(() => {
    controller.dispose()
  })

  it('handles transport, digit selection, minimap, tour, and shortcuts modal keys', () => {
    const selectSpy = vi.fn()
    const off = EventBus.on('select-celestial-body', selectSpy)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }))
    expect(ui.togglePause).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }))
    expect(selectSpy).toHaveBeenCalledWith({ name: 'Earth' })

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '[' }))
    expect(ui.slowDown).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: ']' }))
    expect(ui.speedUp).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))
    expect(ui.toggleShortcutsModal).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }))
    expect(ui.toggleMinimap).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }))
    expect(ui.setTourMode).toHaveBeenCalledWith(true)

    off()
  })

  it('handles layer, camera, audio, performance, screenshot, and meteor shortcuts', () => {
    const keys = [
      's',
      'p',
      'k',
      'c',
      'a',
      'v',
      'd',
      'o',
      'n',
      'e',
      'u',
      'w',
      'q',
      'j',
      'y',
      'i',
      'r',
      'b',
      'l',
      'g',
      'z',
      'x',
    ]
    for (const key of keys) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    }

    expect(ui.audioManager.toggle).toHaveBeenCalled()
    expect(ui.performanceMonitor!.toggle).toHaveBeenCalled()
    expect(ui.sceneManager!.captureScreenshot).toHaveBeenCalledWith('Earth')
    expect(ui.sceneManager!.toggleOrbits).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleMoons).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleAsteroids).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleKuiperBelt).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleDwarfPlanets).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleComets).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleSpacecrafts).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleMeteors).toHaveBeenCalledWith(true)
    expect(ui.modal.show).toHaveBeenCalled()
    expect(ui.sceneManager!.toggleTrails).toHaveBeenCalledWith(false)
    expect(ui.setRealisticDistances).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleBloom).toHaveBeenCalled()
    expect(ui.sceneManager!.toggleRealisticLighting).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleEclipticGrid).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleHabitableZone).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleAxes).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.setSurfaceView).toHaveBeenCalledWith('Earth')
    expect(ui.sceneManager!.detachCamera).toHaveBeenCalled()
  })

  it('ignores non-Escape shortcuts while typing in text inputs', () => {
    const input = document.createElement('input')
    input.type = 'text'
    document.body.appendChild(input)

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true }))
    expect(ui.sceneManager!.toggleOrbits).not.toHaveBeenCalled()

    input.remove()
  })

  it('dismisses layered overlays in priority order on Escape', () => {
    const shortcutsHide = vi.fn()
    const primaryHide = vi.fn()
    ui.getActiveModalOverlays = () => ({
      shortcutsModal: { isOpen: true, hide: shortcutsHide },
      primaryModal: { isOpen: true, hide: primaryHide },
    })

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(shortcutsHide).toHaveBeenCalledTimes(1)
    expect(primaryHide).not.toHaveBeenCalled()

    ui.getActiveModalOverlays = () => ({
      shortcutsModal: { isOpen: false, hide: shortcutsHide },
      primaryModal: { isOpen: true, hide: primaryHide },
    })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(primaryHide).toHaveBeenCalledTimes(1)
    expect(ui.hideInfo).toHaveBeenCalledTimes(1)

    // When no overlays or modals are open, Escape exits measureMode, then detaches camera
    ui.getActiveModalOverlays = () => ({})
    ui.sceneManager!.measureMode = true
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.sceneManager!.toggleMeasureMode).toHaveBeenCalledWith(false)

    ui.sceneManager!.measureMode = false
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.sceneManager!.detachCamera).toHaveBeenCalledTimes(1)
  })

  it('ignores browser modifier combos, does not hijack Space on buttons, and attaches to constellations', () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', metaKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', altKey: true }))
    expect(ui.setRealisticDistances).not.toHaveBeenCalled()
    expect(ui.sceneManager!.toggleConstellations).not.toHaveBeenCalled()
    expect(ui.performanceMonitor!.toggle).not.toHaveBeenCalled()
    expect(ui.sceneManager!.detachCamera).not.toHaveBeenCalled()

    const btn = document.createElement('button')
    document.body.appendChild(btn)
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }))
    expect(ui.togglePause).not.toHaveBeenCalled()
    btn.remove()

    const focusConstellation = vi.fn()
    ui.cameraTarget = 'Orion'
    ui.sceneManager!.constellationManager = {
      isVisible: true,
      constellationMeshes: [{ userData: { name: 'Orion' } } as never],
    }
    ui.sceneManager!.focusOnConstellation = focusConstellation
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(focusConstellation).toHaveBeenCalledWith('Orion')
  })

  it('ignores unrelated keys, prototype names, IME composition, and toggle auto-repeat while allowing speed repeat', () => {
    const slotsContainer = document.createElement('div')
    ui.headerSlotsContainer = slotsContainer
    const syncSpy = vi.spyOn(HeaderSlotsManager, 'updateSlotStates').mockImplementation(() => {})
    const selectSpy = vi.fn()
    const off = EventBus.on('select-celestial-body', selectSpy)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'toString' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Constructor' }))
    expect(syncSpy).not.toHaveBeenCalled()
    expect(selectSpy).not.toHaveBeenCalled()

    // IME composition should suppress shortcuts
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', isComposing: true }))
    expect(ui.sceneManager!.toggleOrbits).not.toHaveBeenCalled()

    // Auto-repeat is ignored for toggles, allowed for speed controls
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', repeat: true }))
    expect(ui.sceneManager!.toggleOrbits).not.toHaveBeenCalled()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ']', repeat: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '[', repeat: true }))
    expect(ui.speedUp).toHaveBeenCalledTimes(1)
    expect(ui.slowDown).toHaveBeenCalledTimes(1)
    expect(syncSpy).toHaveBeenCalledTimes(2)

    off()
    syncSpy.mockRestore()
  })

  it('dismisses tooltips, datepicker modals, language dropdown, and control center in order on Escape', () => {
    const tooltipEl = document.createElement('div')
    tooltipEl.className = 'visible'
    ui.controlCenter!.tooltipElement = tooltipEl
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.controlCenter!.hideOptionTooltip).toHaveBeenCalledTimes(1)

    tooltipEl.classList.remove('visible')
    ui.performanceMonitor!.isTooltipVisible = vi.fn(() => true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.performanceMonitor!.hideTelemetryTooltip).toHaveBeenCalledTimes(1)

    ui.performanceMonitor!.isTooltipVisible = vi.fn(() => false)
    ui.customDatePicker!.isYearModalActive = vi.fn(() => true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.customDatePicker!.dismissYearModal).toHaveBeenCalledTimes(1)

    ui.customDatePicker!.isYearModalActive = vi.fn(() => false)
    ui.customDatePicker!.isOpen = true
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.customDatePicker!.closePopup).toHaveBeenCalledTimes(1)

    ui.customDatePicker!.isOpen = false
    const langWrap = document.createElement('div')
    langWrap.className = 'lang-switcher-container open'
    document.body.appendChild(langWrap)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.closeLangDropdown).toHaveBeenCalledTimes(1)
    langWrap.remove()

    ui.controlCenter!.isOpen = true
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(ui.controlCenter!.close).toHaveBeenCalledTimes(1)
  })

  it('syncs HUD sound/perf buttons, handles fullscreen/star focus, and supports meteor/bloom fallbacks', () => {
    const soundBtn = document.createElement('button')
    soundBtn.id = 'hudSoundBtn'
    const perfBtn = document.createElement('button')
    perfBtn.id = 'hudPerfBtn'
    document.body.append(soundBtn, perfBtn)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }))
    expect(soundBtn.getAttribute('aria-pressed')).toBe('true')
    expect(soundBtn.innerHTML).toContain('data-icon="audio-on"')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }))
    expect(perfBtn.getAttribute('aria-pressed')).toBe('true')
    soundBtn.remove()
    perfBtn.remove()

    const reqFs = vi.fn().mockRejectedValue(new Error('denied'))
    const origReqFs = document.documentElement.requestFullscreen
    document.documentElement.requestFullscreen = reqFs
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }))
    expect(reqFs).toHaveBeenCalledTimes(1)
    document.documentElement.requestFullscreen = origReqFs

    const starMesh = { userData: { name: 'Sirius' } }
    ui.cameraTarget = 'Sirius'
    ui.sceneManager!.starMeshes = [starMesh as never]
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(ui.sceneManager!.focusOnStar).toHaveBeenCalledWith(starMesh)

    // Meteors toggle off hides meteors popup; custom setMeteorsVisible delegates cleanly
    ui.sceneManager!.showMeteors = true
    ui.modal.isOpen = true
    ui.modal.isShowingPopup = vi.fn(() => true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y' }))
    expect(ui.modal.hide).toHaveBeenCalledTimes(1)

    const setMeteorsVisible = vi.fn()
    ui.setMeteorsVisible = setMeteorsVisible
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y' }))
    expect(setMeteorsVisible).toHaveBeenCalledWith(false)

    // Bloom fallback via bloomPass and PreferencesManager when toggleBloom is absent
    const prefSpy = vi.spyOn(PreferencesManager, 'set')
    delete ui.sceneManager!.toggleBloom
    ui.sceneManager!.bloomPass = { enabled: true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }))
    expect(ui.sceneManager!.bloomPass.enabled).toBe(false)
    expect(prefSpy).toHaveBeenCalledWith('enableBloom', false)

    delete ui.sceneManager!.bloomPass
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }))
    expect(prefSpy).toHaveBeenCalledWith('enableBloom', expect.any(Boolean))
    prefSpy.mockRestore()
  })
})
