import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import type { HeaderSlotUIContext } from '../../types'
import type { ShortcutControllerUIContext } from '../../utils/ui'
import type { ControlCenter } from '../ControlCenter'
import type { Minimap } from '../Minimap'
import type { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIOverlayHudHost, UIShellHost } from './UILifecycle'
import {
  bindCanvasPointerTap,
  createOverlayHuds,
  mountUIShell,
  teardownUIResources,
} from './UILifecycle'
import type { UIModalRegistry } from './UIModalFactory'

const ORIGINAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, 'matchMedia')

function setMobileMatchMedia(isMobile: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: isMobile && query === '(max-width: 768px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }),
  })
}

function createMockSceneManager(canvas: HTMLElement): SceneManager {
  return {
    simDate: new Date('2026-06-15T12:00:00Z'),
    timeScale: 0.0001,
    tourMode: false,
    measureMode: false,
    planets: [{ data: { name: 'Earth', radius: 2, distance: 130, period: 1, color: 0x38bdf8 } }],
    comets: [],
    spacecrafts: [],
    starMeshes: [],
    constellationManager: { constellationMeshes: [] },
    renderer: { domElement: canvas },
    detachCamera: vi.fn(),
    toggleMeasureMode: vi.fn(),
    replaySpacecraftJourney: vi.fn(),
    setViewportFramingOffset: vi.fn(),
    getSpacecraftJourneyState: vi.fn(() => null),
  } as unknown as SceneManager
}

describe('UILifecycle', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    i18n.setLanguage('en')
    uiContainer = document.createElement('div')
    uiContainer.id = 'ui-container'
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    uiContainer.remove()
    i18n.setLanguage('en')
    if (ORIGINAL_MATCH_MEDIA) {
      Object.defineProperty(window, 'matchMedia', ORIGINAL_MATCH_MEDIA)
    } else {
      Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('binds and unbinds canvas pointer tap listeners and handles missing canvas safely', () => {
    const onDown = vi.fn()
    const onUp = vi.fn()

    const noopUnbind = bindCanvasPointerTap(undefined, onDown, onUp)
    expect(() => noopUnbind()).not.toThrow()

    const canvas = document.createElement('canvas')
    const unbind = bindCanvasPointerTap(canvas, onDown, onUp)

    canvas.dispatchEvent(new Event('pointerdown'))
    canvas.dispatchEvent(new Event('pointerup'))
    expect(onDown).toHaveBeenCalledTimes(1)
    expect(onUp).toHaveBeenCalledTimes(1)

    unbind()
    canvas.dispatchEvent(new Event('pointerdown'))
    canvas.dispatchEvent(new Event('pointerup'))
    expect(onDown).toHaveBeenCalledTimes(1)
    expect(onUp).toHaveBeenCalledTimes(1)
  })

  it('wires overlay HUD close and mobile spacecraft journey play callbacks', () => {
    const canvas = document.createElement('canvas')
    const sceneManager = createMockSceneManager(canvas)
    const hideModal = vi.fn()
    const syncSwitchesAndSlots = vi.fn()
    const updateMeasureHud = vi.fn()

    const host: UIOverlayHudHost = {
      sceneManager,
      uiContainer,
      _modal: {
        isOpen: true,
        currentData: { name: 'Voyager 1', launchDate: '1977-09-05' },
        hide: hideModal,
      } as unknown as Modal,
      syncSwitchesAndSlots,
      updateMeasureHud,
    }

    const { measureHud, journeyHud } = createOverlayHuds(host)

    // Closing the measure HUD invokes syncSwitchesAndSlots + updateMeasureHud
    const measureCloseBtn = uiContainer.querySelector<HTMLButtonElement>(
      '#measureHudBar .close-btn',
    )
    expect(measureCloseBtn).not.toBeNull()
    measureCloseBtn?.click()
    expect(syncSwitchesAndSlots).toHaveBeenCalledTimes(1)
    expect(updateMeasureHud).toHaveBeenCalledTimes(1)

    // Desktop viewport keeps spacecraft dossier open on journey replay
    setMobileMatchMedia(false)
    const replayBtn = uiContainer.querySelector<HTMLButtonElement>('#journeyHudBar .replay-btn')
    expect(replayBtn).not.toBeNull()
    replayBtn?.click()
    expect(hideModal).not.toHaveBeenCalled()

    // Mobile viewport hides open spacecraft dossier modal (with launchDate) on journey play
    setMobileMatchMedia(true)
    replayBtn?.click()
    expect(hideModal).toHaveBeenCalledTimes(1)

    // Mobile viewport does not hide a non-spacecraft modal
    host._modal = {
      isOpen: true,
      currentData: { name: 'Earth' },
      hide: hideModal,
    } as unknown as Modal
    replayBtn?.click()
    expect(hideModal).toHaveBeenCalledTimes(1)

    measureHud.dispose()
    journeyHud.dispose()
  })

  it('mounts the observatory UI shell, wires interactions and i18n, and tears down cleanly', () => {
    const canvas = document.createElement('canvas')
    const sceneManager = createMockSceneManager(canvas)
    const setTourMode = vi.fn()
    const syncSwitchesAndSlots = vi.fn()
    const toggleHeaderSlotsCustomizer = vi.fn()
    const syncTransportState = vi.fn()
    const updateMeasureHud = vi.fn()
    const updateJourneyHud = vi.fn()
    const onPointerDown = vi.fn()
    const onPointerUp = vi.fn()

    const host = {
      sceneManager,
      uiContainer,
      cameraTarget: 'Earth',
      selectedBody: null,
      targetPill: null,
      previousTimeSpeed: null,
      fastOrbiterSavedTimeScale: null,
      activeHistoricalEventId: null,
      _modal: null,
      _eventModal: null,
      _shortcutsModal: null,
      _headerSlotsModal: null,
      modal: { isOpen: false, hide: vi.fn(), show: vi.fn() } as unknown as Modal,
      eventModal: { isOpen: false, hide: vi.fn(), show: vi.fn() } as unknown as Modal,
      customDatePicker: null,
      closeLangDropdown: null,
      minimap: { isVisible: true, setVisible: vi.fn(), dispose: vi.fn() } as unknown as Minimap,
      controlCenter: null,
      audioManager: { playTick: vi.fn(), playWarp: vi.fn(), playSelect: vi.fn() },
      setTourMode,
      syncSwitchesAndSlots,
      syncDropdownSelection: vi.fn(),
      syncSimDateAfterFocus: vi.fn(),
      syncTransportState,
      slowDown: vi.fn(),
      speedUp: vi.fn(),
      togglePause: vi.fn(),
      applySimDateChange: vi.fn(),
      pauseSimulationPreservingSpeed: vi.fn(),
      focusOrSurfaceTarget: vi.fn(),
      showModal: vi.fn(),
      hideInfo: vi.fn(),
      updateMeasureHud,
      updateJourneyHud,
      openHeaderSlotsCustomizer: vi.fn(),
      toggleShortcutsModal: vi.fn(),
      toggleHeaderSlotsCustomizer,
      onPointerDown,
      onPointerUp,
    } as unknown as UIShellHost

    const shell = mountUIShell({
      host,
      controlCenterUi: host as unknown as ConstructorParameters<typeof ControlCenter>[0],
      headerSlotContext: host as unknown as HeaderSlotUIContext,
      shortcutContext: host as unknown as ShortcutControllerUIContext,
    })

    expect(uiContainer.contains(shell.headerElements.menuContainer)).toBe(true)

    // Brand click exits active tour mode, detaches camera, and syncs switches/slots
    sceneManager.tourMode = true
    const brandBtn =
      shell.headerElements.menuContainer.querySelector<HTMLButtonElement>('.obs-brand')
    brandBtn?.click()
    expect(setTourMode).toHaveBeenCalledWith(false, false)
    expect(sceneManager.detachCamera).toHaveBeenCalledTimes(1)
    expect(syncSwitchesAndSlots).toHaveBeenCalled()

    // Header slot-add button and controls toggle button fire expected actions
    shell.headerElements.slotAddBtn.click()
    expect(toggleHeaderSlotsCustomizer).toHaveBeenCalledTimes(1)

    const toggleSpy = vi.spyOn(shell.controlCenter, 'toggle')
    shell.headerElements.controlsBtn.click()
    expect(toggleSpy).toHaveBeenCalledTimes(1)

    // Opening language switcher triggers dismissHeaderOverlays callback
    const langTrigger = shell.headerElements.languageSwitcher.container.querySelector('button')
    langTrigger?.click()

    // Time scale change callback syncs control center, resets transport sync, and syncs transport
    const syncTimeSpy = vi.spyOn(shell.controlCenter, 'syncTimePanel')
    const resetSyncSpy = vi.spyOn(shell.transportDeck, 'resetSyncState')
    sceneManager.onTimeScaleChange?.(1)
    expect(syncTimeSpy).toHaveBeenCalledTimes(1)
    expect(resetSyncSpy).toHaveBeenCalledTimes(1)
    expect(syncTransportState).toHaveBeenCalledTimes(1)

    // Canvas pointer listeners forward to host handlers
    canvas.dispatchEvent(new Event('pointerdown'))
    canvas.dispatchEvent(new Event('pointerup'))
    expect(onPointerDown).toHaveBeenCalledTimes(1)
    expect(onPointerUp).toHaveBeenCalledTimes(1)

    // Language switch refreshes all UI localizations
    const invalidateJourneySpy = vi.spyOn(shell.journeyHud, 'invalidateTranslations')
    i18n.setLanguage('de')
    expect(invalidateJourneySpy).toHaveBeenCalledTimes(1)
    expect(updateMeasureHud).toHaveBeenCalled()
    expect(updateJourneyHud).toHaveBeenCalled()

    // Teardown disposes all resources, clears callbacks, and removes DOM nodes
    const modals = { dispose: vi.fn() } as unknown as UIModalRegistry
    const audioManager = { dispose: vi.fn() }
    const performanceMonitor = { dispose: vi.fn() }
    const minimap = { dispose: vi.fn() } as unknown as Minimap

    teardownUIResources({
      sceneManager,
      shell,
      modals,
      audioManager,
      performanceMonitor,
      minimap,
    })

    expect(sceneManager.onTimeScaleChange).toBeUndefined()
    expect(sceneManager.setViewportFramingOffset).toHaveBeenCalledWith(0, 0, true)
    expect(modals.dispose).toHaveBeenCalledTimes(1)
    expect(audioManager.dispose).toHaveBeenCalledTimes(1)
    expect(performanceMonitor.dispose).toHaveBeenCalledTimes(1)
    expect(minimap.dispose).toHaveBeenCalledTimes(1)
    expect(uiContainer.contains(shell.headerElements.menuContainer)).toBe(false)
    expect(shell.transportDeck.panel.isConnected).toBe(false)

    // Second teardown with null shell and optional resources is safe
    expect(() =>
      teardownUIResources({
        sceneManager,
        shell: null,
        modals,
        audioManager: null,
        performanceMonitor: null,
        minimap: null,
      }),
    ).not.toThrow()
  })
})
