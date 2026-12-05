import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PreferencesManager } from '../store/preferences-manager'
import type { HeaderSlotUIContext } from '../types'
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
})
