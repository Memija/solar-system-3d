import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import type { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIActionHost } from './UIActionHandlers'
import {
  applyMeteorsVisible,
  applyRealisticDistances,
  applySimDateChange,
  applyTourMode,
  dismissHeaderOverlays,
  focusCurrentCameraTarget,
  pauseSimulationPreservingSpeed,
  refreshAllUILocalizations,
  restoreSavedTimeScale,
  syncModalTimeScale,
  toggleMinimapVisibility,
} from './UIActionHandlers'

function createMockHost(overrides: Partial<UIActionHost> = {}): UIActionHost {
  const modal = {
    isOpen: false,
    titleElement: document.createElement('h2'),
    show: vi.fn(() => {
      modal.isOpen = true
    }),
    hide: vi.fn(() => {
      modal.isOpen = false
    }),
    isShowingPopup: vi.fn(() => true),
    syncSimDate: vi.fn(),
  }

  return {
    sceneManager: {
      tourMode: false,
      tourTimer: 5,
      tourTargets: ['Mars', 'Jupiter'],
      tourIndex: 0,
      timeScale: 1,
      simDate: new Date('2026-06-01T00:00:00Z'),
      measureMode: false,
      measureTargetA: null,
      measureTargetB: null,
      realisticDistances: false,
      showMeteors: false,
      focusedBody: { data: { name: 'Earth' } },
      focusOnBody: vi.fn(),
      detachCamera: vi.fn(),
      toggleRealisticDistances: vi.fn(),
      toggleMeteors: vi.fn(),
      setSimDate: vi.fn(),
      onTimeScaleChange: vi.fn(),
    } as unknown as SceneManager,
    cameraTarget: 'Earth',
    previousTimeSpeed: null,
    fastOrbiterSavedTimeScale: null,
    activeHistoricalEventId: null,
    _modal: modal as unknown as Modal,
    _eventModal: null,
    _shortcutsModal: null,
    _headerSlotsModal: null,
    modal: modal as unknown as Modal,
    eventModal: {
      isOpen: false,
      modalElement: document.createElement('div'),
      show: vi.fn(),
    } as unknown as Modal,
    customDatePicker: {
      isOpen: false,
      closePopup: vi.fn(),
      setDate: vi.fn(),
    } as unknown as UIActionHost['customDatePicker'],
    closeLangDropdown: vi.fn(),
    minimap: {
      isVisible: true,
      setVisible: vi.fn(),
      invalidate: vi.fn(),
    } as unknown as UIActionHost['minimap'],
    controlCenter: {
      isOpen: false,
      close: vi.fn(),
      syncTimePanel: vi.fn(),
      updateTranslations: vi.fn(),
    },
    syncSwitchesAndSlots: vi.fn(),
    syncDropdownSelection: vi.fn(),
    syncTransportState: vi.fn(),
    syncHeaderSlotsTriggerState: vi.fn(),
    updateMeasureHud: vi.fn(),
    updateJourneyHud: vi.fn(),
    openHeaderSlotsCustomizer: vi.fn(),
    toggleShortcutsModal: vi.fn(),
    ...overrides,
  }
}

describe('UIActionHandlers', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    document.body.innerHTML = ''
    i18n.setLanguage('en')
  })

  it('handles tour mode, realistic distances, and meteors popups cleanly', () => {
    const host = createMockHost()

    applyTourMode(host, true)
    expect(host.sceneManager.tourMode).toBe(true)
    expect(host.sceneManager.focusOnBody).toHaveBeenCalledWith('Mars')

    applyTourMode(host, false, true)
    expect(host.sceneManager.detachCamera).toHaveBeenCalledTimes(1)

    applyRealisticDistances(host, true)
    expect(host.sceneManager.toggleRealisticDistances).toHaveBeenCalledWith(true)
    expect(host.modal.show).toHaveBeenCalled()

    applyRealisticDistances(host, false)
    expect(host.modal.hide).toHaveBeenCalled()

    // Fallback when toggleMeteors / toggleRealisticDistances are absent
    const rawSm = host.sceneManager as unknown as Record<string, unknown>
    rawSm.toggleRealisticDistances = undefined
    rawSm.toggleMeteors = undefined
    applyRealisticDistances(host, true)
    expect(host.sceneManager.realisticDistances).toBe(true)
    applyMeteorsVisible(host, true)
    expect(host.sceneManager.showMeteors).toBe(true)
    expect(host.syncDropdownSelection).toHaveBeenCalledWith('Earth', 'Planet')
    applyMeteorsVisible(host, false)
    expect(host.modal.hide).toHaveBeenCalledTimes(2)
  })

  it('focuses stars, constellations, or bodies and dismisses header overlays cleanly', () => {
    const star = { userData: { name: 'Sirius' } }
    const sm = {
      starMeshes: [star],
      constellationManager: { constellationMeshes: [{ userData: { name: 'Orion' } }] },
      focusOnStar: vi.fn(),
      focusOnConstellation: vi.fn(),
      focusOnBody: vi.fn(),
    }

    focusCurrentCameraTarget(null, 'Earth')
    focusCurrentCameraTarget(sm, '')
    focusCurrentCameraTarget(sm, 'Sirius')
    expect(sm.focusOnStar).toHaveBeenCalledWith(star)

    focusCurrentCameraTarget(sm, 'Orion')
    expect(sm.focusOnConstellation).toHaveBeenCalledWith('Orion')

    focusCurrentCameraTarget(sm, 'Earth')
    expect(sm.focusOnBody).toHaveBeenCalledWith('Earth')

    const shortcutsHide = vi.fn()
    const slotsHide = vi.fn()
    const host = createMockHost({
      _shortcutsModal: { isOpen: true, hide: shortcutsHide } as unknown as Modal,
      _headerSlotsModal: { isOpen: true, hide: slotsHide } as unknown as Modal,
    })
    host.customDatePicker!.isOpen = true
    host.controlCenter!.isOpen = true

    dismissHeaderOverlays(host, 'datePicker')
    expect(host.closeLangDropdown).toHaveBeenCalledTimes(1)
    expect(host.customDatePicker!.closePopup).not.toHaveBeenCalled()
    expect(host.controlCenter!.close).toHaveBeenCalledTimes(1)
    expect(slotsHide).toHaveBeenCalledTimes(1)
    expect(shortcutsHide).toHaveBeenCalledTimes(1)

    dismissHeaderOverlays(host, 'language')
    expect(host.customDatePicker!.closePopup).toHaveBeenCalledTimes(1)
  })

  it('pauses preserving speed, applies sim dates, toggles minimap, syncs fast-orbiter speed, and refreshes localizations', () => {
    const radarBtn = document.createElement('button')
    radarBtn.id = 'hudRadarBtn'
    document.body.appendChild(radarBtn)

    const host = createMockHost()
    pauseSimulationPreservingSpeed(host)
    expect(host.previousTimeSpeed).toBe(1)
    expect(host.sceneManager.timeScale).toBe(0)

    // Minimap toggle syncs #hudRadarBtn aria-pressed and returns false if minimap absent
    expect(toggleMinimapVisibility(host)).toBe(false)
    expect(radarBtn.getAttribute('aria-pressed')).toBe('false')
    expect(
      toggleMinimapVisibility(
        createMockHost({ minimap: null as unknown as UIActionHost['minimap'] }),
      ),
    ).toBe(false)

    // Fast orbiter slowdown & restore
    host.sceneManager.timeScale = 5
    syncModalTimeScale(host, {
      name: 'ISS',
      targetBody: 'Earth',
      distance: 2.5,
      period: 0.05,
      color: 0xffffff,
    })
    expect(host.fastOrbiterSavedTimeScale).toBe(5)
    expect(host.sceneManager.timeScale).toBe(0.01)
    restoreSavedTimeScale(host)
    expect(host.sceneManager.timeScale).toBe(5)

    // applySimDateChange updates measure & journey HUDs
    host.sceneManager.measureMode = true
    host.sceneManager.measureTargetA = { name: 'Earth' } as never
    host.sceneManager.measureTargetB = { name: 'Mars' } as never
    applySimDateChange(host, null, new Date('2027-01-01T00:00:00Z'), true)
    expect(host.customDatePicker!.setDate).toHaveBeenCalled()
    expect(host.updateMeasureHud).toHaveBeenCalledTimes(1)
    expect(host.updateJourneyHud).toHaveBeenCalledTimes(1)

    // refreshAllUILocalizations refreshes open header slots, event modal, and shortcuts modal
    host._headerSlotsModal = { isOpen: true } as unknown as Modal
    host._shortcutsModal = { isOpen: true } as unknown as Modal
    host._eventModal = { isOpen: true } as unknown as Modal
    host.activeHistoricalEventId = 'apollo11'
    const journeyHud = { invalidateTranslations: vi.fn() }
    refreshAllUILocalizations(host, {
      headerElements: null,
      selectionController: null,
      transportDeckController: null,
      journeyHud: journeyHud as never,
    })
    expect(host.openHeaderSlotsCustomizer).toHaveBeenCalledTimes(1)
    expect(host.toggleShortcutsModal).toHaveBeenCalledTimes(2)
    expect(host.eventModal.show).toHaveBeenCalledTimes(1)
    expect(journeyHud.invalidateTranslations).toHaveBeenCalledTimes(1)
  })
})
