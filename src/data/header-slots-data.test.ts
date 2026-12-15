import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../i18n'
import { PreferencesManager } from '../store/preferences-manager'
import type { HeaderSlotUIContext } from '../types'
import { createSceneToggleSlot } from './header-slots/slot-helpers'
import { AVAILABLE_HEADER_SLOTS, stripShortcutFromLabel } from './header-slots-data'

function createMockUI(): HeaderSlotUIContext {
  const starMesh = new THREE.Mesh()
  starMesh.userData = { name: 'Sirius' }

  return {
    cameraTarget: 'Earth',
    sceneManager: {
      focusedBody: { data: { name: 'Earth' } },
      surfaceViewBody: null,
      focusedStar: null,
      focusedConstellation: null,
      starMeshes: [starMesh],
      tourMode: false,
      tourTimer: 0,
      tourTargets: ['Mercury', 'Venus'],
      tourIndex: 0,
      showOrbits: true,
      showMoons: true,
      showConstellations: true,
      showAsteroids: true,
      showKuiperBelt: true,
      showDwarfPlanets: true,
      showComets: true,
      showSpacecrafts: true,
      showMeteors: false,
      showTrails: true,
      realisticDistances: false,
      showHabitableZone: false,
      showEclipticGrid: false,
      realisticLighting: true,
      showAxes: false,
      measureMode: false,
      bloomPass: { enabled: true },
      constellationManager: { isVisible: true, toggleVisibility: vi.fn() },
      focusOnStar: vi.fn(),
      focusOnBody: vi.fn(),
      setSurfaceView: vi.fn(),
      detachCamera: vi.fn(),
      toggleBloom: vi.fn(),
      toggleRealisticLighting: vi.fn(),
      toggleRealisticDistances: vi.fn(),
      toggleEclipticGrid: vi.fn(),
      toggleHabitableZone: vi.fn(),
      toggleAxes: vi.fn(),
      toggleOrbits: vi.fn(),
      toggleMoons: vi.fn(),
      toggleConstellations: vi.fn(),
      toggleAsteroids: vi.fn(),
      toggleKuiperBelt: vi.fn(),
      toggleDwarfPlanets: vi.fn(),
      toggleComets: vi.fn(),
      toggleSpacecrafts: vi.fn(),
      toggleMeteors: vi.fn(),
      toggleTrails: vi.fn(),
      toggleMeasureMode: vi.fn(),
      captureScreenshot: vi.fn(),
    },
    audioManager: {
      getAudioEnabled: vi.fn(() => false),
      toggle: vi.fn(() => true),
      playTick: vi.fn(),
      playShutter: vi.fn(),
    },
    performanceMonitor: {
      getVisible: vi.fn(() => true),
      toggle: vi.fn(() => false),
    },
    minimap: { isVisible: true },
    modal: {
      isOpen: true,
      titleElement: document.createElement('div'),
      show: vi.fn(),
      hide: vi.fn(),
      isShowingPopup: vi.fn(() => true),
    },
    _shortcutsModal: { isOpen: false },
    setTourMode: vi.fn(),
    setRealisticDistances: vi.fn(),
    toggleMinimap: vi.fn(),
    toggleShortcutsModal: vi.fn(),
  }
}

describe('header-slots-data', () => {
  beforeEach(() => {
    localStorage.clear()
    PreferencesManager.reset()
  })

  it('strips trailing keyboard shortcut hints cleanly', () => {
    expect(stripShortcutFromLabel('Toggle Orbits (O)')).toBe('Toggle Orbits')
    expect(stripShortcutFromLabel('Keyboard Shortcuts (? / H)')).toBe('Keyboard Shortcuts')
    expect(stripShortcutFromLabel('Plain Label')).toBe('Plain Label')
  })

  it('executes getState, icon, isSupported, and action for every header slot', () => {
    const ui = createMockUI()

    for (const slot of AVAILABLE_HEADER_SLOTS) {
      if (typeof slot.icon === 'function') {
        expect(slot.icon(ui)).toContain('<svg')
      } else {
        expect(slot.icon).toContain('<svg')
      }
      if (slot.isSupported) {
        expect(typeof slot.isSupported()).toBe('boolean')
      }
      if (slot.getState) {
        expect(typeof slot.getState(ui)).toBe('boolean')
      }
      slot.action(ui)
    }

    expect(ui.sceneManager!.focusOnBody).toHaveBeenCalledWith('Earth')
    expect(ui.sceneManager!.setSurfaceView).toHaveBeenCalledWith('Earth')
    expect(ui.sceneManager!.detachCamera).toHaveBeenCalled()
    expect(ui.setTourMode).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleBloom).toHaveBeenCalled()
    expect(ui.sceneManager!.toggleRealisticLighting).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleEclipticGrid).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleHabitableZone).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleAxes).toHaveBeenCalledWith(true)
    expect(ui.setRealisticDistances).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleOrbits).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleMoons).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleConstellations).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleAsteroids).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleKuiperBelt).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleDwarfPlanets).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleComets).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleSpacecrafts).toHaveBeenCalledWith(false)
    expect(ui.sceneManager!.toggleMeteors).toHaveBeenCalledWith(true)
    expect(ui.sceneManager!.toggleTrails).toHaveBeenCalledWith(false)
    expect(ui.toggleMinimap).toHaveBeenCalled()
    expect(ui.audioManager!.playShutter).toHaveBeenCalled()
    expect(ui.sceneManager!.captureScreenshot).toHaveBeenCalledWith('Earth')
    expect(ui.audioManager!.toggle).toHaveBeenCalled()
    expect(ui.performanceMonitor!.toggle).toHaveBeenCalled()
    expect(ui.toggleShortcutsModal).toHaveBeenCalled()
    expect(ui.sceneManager!.toggleMeasureMode).toHaveBeenCalledWith(true)
  })

  it('exercises fallback branches when high-level helpers are absent', () => {
    const ui = createMockUI()
    ui.cameraTarget = 'Sirius'
    ui.setTourMode = undefined
    ui.setRealisticDistances = undefined
    ui.sceneManager!.toggleBloom = undefined
    ui.sceneManager!.toggleConstellations = undefined
    ui.sceneManager!.toggleMeasureMode = undefined
    delete ui._shortcutsModal
    ui.shortcutsModal = { isOpen: true }
    ;(ui.audioManager!.getAudioEnabled as ReturnType<typeof vi.fn>).mockReturnValue(true)

    const byId = (id: string) => AVAILABLE_HEADER_SLOTS.find((s) => s.id === id)!

    // Attach camera to star
    byId('attachCamera').action(ui)
    expect(ui.sceneManager!.focusOnStar).toHaveBeenCalled()

    // Tour fallback on & off
    byId('cinematicTour').action(ui)
    expect(ui.sceneManager!.tourMode).toBe(true)
    byId('cinematicTour').action(ui)
    expect(ui.sceneManager!.tourMode).toBe(false)

    // Bloom fallback toggling bloomPass.enabled directly
    byId('enableBloom').action(ui)
    expect(ui.sceneManager!.bloomPass!.enabled).toBe(false)
    ui.sceneManager!.bloomPass = null
    expect(byId('enableBloom').getState!(ui)).toBe(false)

    // Realistic distances fallback showing then hiding modal
    byId('realisticDistances').action(ui)
    expect(ui.modal!.show).toHaveBeenCalled()
    ui.sceneManager!.realisticDistances = true
    byId('realisticDistances').action(ui)
    expect(ui.modal!.hide).toHaveBeenCalled()

    // Constellations & MeasureMode fallbacks
    byId('constellations').action(ui)
    expect(ui.sceneManager!.constellationManager!.toggleVisibility).toHaveBeenCalledWith(false)
    byId('measureMode').action(ui)
    expect(ui.sceneManager!.measureMode).toBe(true)

    // Audio active icon & shortcuts public fallback
    const audioIcon = byId('audio').icon
    expect(typeof audioIcon === 'function' ? audioIcon(ui) : audioIcon).toContain('<svg')
    expect(byId('shortcuts').getState!(ui)).toBe(true)
  })

  it('defines unique slot IDs, DOM IDs, and valid i18n labelKeys across all slots', () => {
    const ids = new Set<string>()
    const domIds = new Set<string>()
    i18n.setLanguage('en')

    for (const slot of AVAILABLE_HEADER_SLOTS) {
      expect(ids.has(slot.id), `Duplicate slot id: ${slot.id}`).toBe(false)
      ids.add(slot.id)
      if (slot.domId) {
        expect(domIds.has(slot.domId), `Duplicate domId: ${slot.domId}`).toBe(false)
        domIds.add(slot.domId)
      }
      const translated = i18n.t(slot.labelKey)
      expect(translated, `Unresolved labelKey ${slot.labelKey}`).not.toBe(slot.labelKey)
      expect(translated.trim().length).toBeGreaterThan(0)
    }
  })

  it('covers attachCamera edge cases, meteors hook, fullscreen enter/exit, and scene-toggle this binding', () => {
    const ui = createMockUI()
    const byId = (id: string) => AVAILABLE_HEADER_SLOTS.find((s) => s.id === id)!

    // attachCamera returns early when cameraTarget is empty
    ui.cameraTarget = ''
    byId('attachCamera').action(ui)
    expect(ui.sceneManager!.focusOnBody).not.toHaveBeenCalled()

    // attachCamera prefers focusCurrentTarget when present
    ui.cameraTarget = 'Mars'
    ui.focusCurrentTarget = vi.fn()
    byId('attachCamera').action(ui)
    expect(ui.focusCurrentTarget).toHaveBeenCalledWith('Mars')

    // attachCamera focuses constellation when matched in constellationMeshes
    ui.focusCurrentTarget = undefined
    const constGroup = new THREE.Group()
    constGroup.userData = { name: 'Orion' }
    ui.sceneManager!.constellationManager!.constellationMeshes = [constGroup]
    ui.sceneManager!.focusOnConstellation = vi.fn()
    ui.cameraTarget = 'Orion'
    byId('attachCamera').action(ui)
    expect(ui.sceneManager!.focusOnConstellation).toHaveBeenCalledWith('Orion')

    // showMeteors prefers setMeteorsVisible when provided
    ui.setMeteorsVisible = vi.fn()
    byId('showMeteors').action(ui)
    expect(ui.setMeteorsVisible).toHaveBeenCalledWith(true)

    // fullscreen enter and exit branches
    const reqFs = vi.fn(() => Promise.reject(new Error('blocked')))
    const exitFs = vi.fn(() => Promise.reject(new Error('blocked')))
    const origReq = document.documentElement.requestFullscreen
    const origExit = document.exitFullscreen
    const origFsEl = Object.getOwnPropertyDescriptor(document, 'fullscreenElement')

    try {
      document.documentElement.requestFullscreen = reqFs
      document.exitFullscreen = exitFs

      Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      expect(byId('fullscreen').getState!(ui)).toBe(false)
      byId('fullscreen').action(ui)
      expect(reqFs).toHaveBeenCalledTimes(1)

      Object.defineProperty(document, 'fullscreenElement', {
        value: document.documentElement,
        configurable: true,
      })
      expect(byId('fullscreen').getState!(ui)).toBe(true)
      byId('fullscreen').action(ui)
      expect(exitFs).toHaveBeenCalledTimes(1)
    } finally {
      document.documentElement.requestFullscreen = origReq
      document.exitFullscreen = origExit
      if (origFsEl) {
        Object.defineProperty(document, 'fullscreenElement', origFsEl)
      } else {
        Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      }
    }

    // createSceneToggleSlot preserves `this` binding on sceneManager methods
    const statefulScene = {
      showOrbits: true,
      toggleOrbits(this: { showOrbits: boolean }, next: boolean) {
        this.showOrbits = next
      },
    }
    const slot = createSceneToggleSlot({
      id: 'showOrbits',
      category: 'layers',
      labelKey: 'controls.showOrbits',
      iconName: 'orbits',
      shortcut: 'O',
      stateKey: 'showOrbits',
      toggleKey: 'toggleOrbits',
    })
    slot.action({ sceneManager: statefulScene })
    expect(statefulScene.showOrbits).toBe(false)
  })

  it('safely handles empty UI context and fallback branches without throwing', () => {
    const emptyUi: HeaderSlotUIContext = {}
    for (const slot of AVAILABLE_HEADER_SLOTS) {
      if (typeof slot.icon === 'function') {
        expect(slot.icon(emptyUi)).toContain('<svg')
      }
      if (slot.getState) {
        expect(typeof slot.getState(emptyUi)).toBe('boolean')
      }
      expect(() => slot.action(emptyUi)).not.toThrow()
    }

    const byId = (id: string) => AVAILABLE_HEADER_SLOTS.find((s) => s.id === id)!

    // cinematicTour defaults to 'Mercury' when tourTargets is absent
    const tourUi: HeaderSlotUIContext = {
      sceneManager: { tourMode: false, focusOnBody: vi.fn() },
    }
    byId('cinematicTour').action(tourUi)
    expect(tourUi.sceneManager!.focusOnBody).toHaveBeenCalledWith('Mercury')

    // realisticDistances closes popup when titleElement matches trueScaleTitle
    const titleEl = document.createElement('div')
    titleEl.textContent = i18n.t('popups.trueScaleTitle')
    const distUi: HeaderSlotUIContext = {
      sceneManager: {
        realisticDistances: true,
        toggleRealisticDistances: vi.fn(),
      },
      modal: {
        isOpen: true,
        isShowingPopup: () => false,
        titleElement: titleEl,
        hide: vi.fn(),
      },
    }
    byId('realisticDistances').action(distUi)
    expect(distUi.modal!.hide).toHaveBeenCalledTimes(1)

    // constellations getState falls back to constellationManager.isVisible then true
    expect(
      byId('constellations').getState!({
        sceneManager: { constellationManager: { isVisible: false } },
      }),
    ).toBe(false)
  })
})
