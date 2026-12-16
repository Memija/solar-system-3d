import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventBus } from '../../store'
import { HeaderSlotsManager } from '../Header'
import type { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIEventBindingsHost } from './UIEventBindings'
import { bindUIEvents } from './UIEventBindings'

const ORIGINAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, 'matchMedia')

interface MediaQueryMockController {
  setState: (state: { coarseOnly: boolean; mobilePortrait: boolean }) => void
}

function installMockMatchMedia(initial: {
  coarseOnly: boolean
  mobilePortrait: boolean
}): MediaQueryMockController {
  let state = { ...initial }
  const listenersByQuery = new Map<string, Set<() => void>>()

  const evaluate = (query: string): boolean => {
    if (query === '(hover: none) and (pointer: coarse)') {
      return state.coarseOnly
    }
    if (query === '(any-pointer: fine)') {
      return !state.coarseOnly
    }
    if (query === '(max-width: 768px)') {
      return state.mobilePortrait
    }
    return false
  }

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      if (!listenersByQuery.has(query)) {
        listenersByQuery.set(query, new Set())
      }
      return {
        get matches() {
          return evaluate(query)
        },
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: (_event: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') {
            listenersByQuery.get(query)?.add(cb as () => void)
          }
        },
        removeEventListener: (_event: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') {
            listenersByQuery.get(query)?.delete(cb as () => void)
          }
        },
        dispatchEvent: vi.fn(() => false),
      }
    },
  })

  return {
    setState: (next) => {
      state = { ...next }
      for (const listeners of listenersByQuery.values()) {
        for (const cb of listeners) {
          cb()
        }
      }
    },
  }
}

function createMockHost(uiContainer: HTMLElement): {
  host: UIEventBindingsHost
  eventModalEl: HTMLElement
  eventModalShow: ReturnType<typeof vi.fn>
} {
  const eventModalEl = document.createElement('div')
  const eventModalShow = vi.fn()
  const headerSlotsContainer = document.createElement('div')
  uiContainer.appendChild(headerSlotsContainer)

  const earth = { name: 'Earth', radius: 2, distance: 130, period: 1, color: 0x38bdf8 }
  const mars = { name: 'Mars', radius: 1.5, distance: 180, period: 1.88, color: 0xef4444 }
  const voyager1 = {
    name: 'Voyager 1',
    distance: 2,
    period: 0,
    color: 0xaaaaaa,
    escaping: true,
    launchDate: '1977-09-05',
  }

  const sceneManager = {
    simDate: new Date('2026-06-15T12:00:00Z'),
    timeScale: 0.0001,
    tourMode: false,
    measureMode: false,
    focusedBody: { data: earth },
    planets: [{ data: earth }, { data: mars }],
    comets: [],
    spacecrafts: [{ data: voyager1 }],
    setSimDate: vi.fn(),
    setMeasureTarget: vi.fn(),
    startSpacecraftJourney: vi.fn(() => true),
  } as unknown as SceneManager

  const host: UIEventBindingsHost = {
    sceneManager,
    uiContainer,
    headerSlotsContainer,
    controlCenter: { syncSwitches: vi.fn() },
    minimap: { invalidate: vi.fn() },
    performanceMonitor: { hideTelemetryTooltip: vi.fn() },
    cameraTarget: 'Earth',
    previousTimeSpeed: null,
    activeHistoricalEventId: null,
    _modal: null,
    eventModal: {
      modalElement: eventModalEl,
      show: eventModalShow,
    } as unknown as Modal,
    audioManager: { playWarp: vi.fn(), playSelect: vi.fn() },
    applySimDateChange: vi.fn(),
    focusOrSurfaceTarget: vi.fn(),
    syncDropdownSelection: vi.fn(),
    showModal: vi.fn(),
    updateMeasureHud: vi.fn(),
    updateJourneyHud: vi.fn(),
    syncSwitchesAndSlots: vi.fn(),
    syncMobileCardCameraFraming: vi.fn(),
  }

  return { host, eventModalEl, eventModalShow }
}

describe('UIEventBindings', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    uiContainer = document.createElement('div')
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    uiContainer.remove()
    if (ORIGINAL_MATCH_MEDIA) {
      Object.defineProperty(window, 'matchMedia', ORIGINAL_MATCH_MEDIA)
    } else {
      Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('handles EventBus measure events and tour-focus window events cleanly', () => {
    installMockMatchMedia({ coarseOnly: false, mobilePortrait: false })
    const { host } = createMockHost(uiContainer)
    const bindings = bindUIEvents(host)

    EventBus.emit('measure-mode-changed', { active: true })
    expect(host.updateMeasureHud).toHaveBeenCalledTimes(1)
    expect(host.updateJourneyHud).toHaveBeenCalledTimes(1)
    expect(host.syncSwitchesAndSlots).toHaveBeenCalledTimes(1)

    EventBus.emit('measure-targets-changed', { targetA: 'Earth', targetB: 'Mars' })
    expect(host.updateMeasureHud).toHaveBeenCalledTimes(2)

    // Empty and unknown tour-focus payloads are ignored
    window.dispatchEvent(new CustomEvent('tour-focus', { detail: '' }))
    window.dispatchEvent(new CustomEvent('tour-focus', { detail: 'NonExistentPlanet' }))
    expect(host.showModal).not.toHaveBeenCalled()

    // Known celestial body syncs dropdown, plays warp sound, and shows modal
    window.dispatchEvent(new CustomEvent('tour-focus', { detail: 'Mars' }))
    expect(host.syncDropdownSelection).toHaveBeenCalledWith('Mars')
    expect(host.audioManager.playWarp).toHaveBeenCalledTimes(1)
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mars' }))

    bindings.dispose()
  })

  it('handles jump-to-date for spacecraft launches, mobile modal dismissal, and historical milestones', () => {
    installMockMatchMedia({ coarseOnly: false, mobilePortrait: true })
    const { host, eventModalEl, eventModalShow } = createMockHost(uiContainer)
    const hideModal = vi.fn()
    host._modal = {
      isOpen: true,
      currentData: { name: 'Voyager 1', launchDate: '1977-09-05' },
      hide: hideModal,
    } as unknown as Modal

    const bindings = bindUIEvents(host)

    // Empty detail returns early
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: '' }))
    expect(host.applySimDateChange).not.toHaveBeenCalled()

    // Jumping to Voyager 1 launch date focuses spacecraft, starts journey, hides mobile modal, and shows toast
    host.sceneManager.timeScale = 0
    host.previousTimeSpeed = 0.05
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: '1977-09-05T12:56:00Z' }))

    expect(host.applySimDateChange).toHaveBeenCalledWith(new Date('1977-09-05T12:56:00Z'), true)
    expect(host.focusOrSurfaceTarget).toHaveBeenCalledWith('Voyager 1')
    expect(host.syncDropdownSelection).toHaveBeenCalledWith('Voyager 1')
    expect(host.sceneManager.startSpacecraftJourney).toHaveBeenCalledWith(
      'Voyager 1',
      new Date('1977-09-05T12:56:00Z'),
      new Date('2026-06-15T12:00:00Z'),
      0.05,
    )
    expect(hideModal).toHaveBeenCalledTimes(1)
    expect(host.activeHistoricalEventId).toBe('voyager1')
    expect(eventModalEl.classList.contains('journey-event-toast')).toBe(true)
    expect(eventModalShow).toHaveBeenCalledTimes(1)

    // Non-launch milestone jump uses default speed fallback when paused without previousTimeSpeed
    host._modal = null
    host.previousTimeSpeed = null
    host.sceneManager.timeScale = 0
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: '1969-07-20T20:17:00Z' }))
    expect(host.activeHistoricalEventId).toBe('apollo11')
    expect(eventModalEl.classList.contains('journey-event-toast')).toBe(false)

    // Invalid date string safely skips event matching
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: 'not-a-date' }))
    expect(host.applySimDateChange).toHaveBeenCalledTimes(3)

    // Missing setSimDate returns early safely
    host.sceneManager.setSimDate = undefined as unknown as SceneManager['setSimDate']
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: '2026-01-01T00:00:00Z' }))
    expect(host.applySimDateChange).toHaveBeenCalledTimes(3)

    bindings.dispose()
  })

  it('handles select-celestial-body for measure mode, tour exit, unknown targets, and event callouts', () => {
    installMockMatchMedia({ coarseOnly: false, mobilePortrait: false })
    const { host, eventModalEl, eventModalShow } = createMockHost(uiContainer)
    const bindings = bindUIEvents(host)

    // Empty detail plays select audio then returns early
    window.dispatchEvent(new CustomEvent('select-celestial-body', { detail: '' }))
    expect(host.audioManager.playSelect).toHaveBeenCalledTimes(1)
    expect(host.focusOrSurfaceTarget).not.toHaveBeenCalled()

    // Measure mode intercepts selection without opening modal
    host.sceneManager.measureMode = true
    window.dispatchEvent(new CustomEvent('select-celestial-body', { detail: 'Mars' }))
    expect(host.sceneManager.setMeasureTarget).toHaveBeenCalledWith('Mars')
    expect(host.updateMeasureHud).toHaveBeenCalledTimes(1)
    expect(host.showModal).not.toHaveBeenCalled()

    // Selecting a known body disables active tour mode and opens modal
    host.sceneManager.measureMode = false
    host.sceneManager.tourMode = true
    window.dispatchEvent(new CustomEvent('select-celestial-body', { detail: 'Mars' }))
    expect(host.sceneManager.tourMode).toBe(false)
    expect(host.cameraTarget).toBe('Mars')
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mars' }))
    expect(host.activeHistoricalEventId).toBeNull()

    // Selecting with event metadata resolves valid historical event ID and opens event modal
    window.dispatchEvent(
      new CustomEvent('select-celestial-body', {
        detail: {
          name: 'Earth',
          eventName: 'Apollo 11',
          eventImpact: 'First Moon landing',
          eventId: 'apollo11',
        },
      }),
    )
    expect(host.activeHistoricalEventId).toBe('apollo11')
    expect(eventModalEl.classList.contains('journey-event-toast')).toBe(false)
    expect(eventModalShow).toHaveBeenCalledTimes(1)

    // Unknown event ID resets activeHistoricalEventId to null
    window.dispatchEvent(
      new CustomEvent('select-celestial-body', {
        detail: {
          name: 'Earth',
          eventName: 'Custom Milestone',
          eventImpact: 'Details',
          eventId: 'unknown-id',
        },
      }),
    )
    expect(host.activeHistoricalEventId).toBeNull()

    // Unknown body updates cameraTarget and returns before showModal
    const modalCallsBefore = (host.showModal as ReturnType<typeof vi.fn>).mock.calls.length
    window.dispatchEvent(new CustomEvent('select-celestial-body', { detail: 'UnknownWorld' }))
    expect(host.cameraTarget).toBe('UnknownWorld')
    expect(host.showModal).toHaveBeenCalledTimes(modalCallsBefore)

    bindings.dispose()
  })

  it('reacts to viewport capability changes and resize, and unregisters all listeners on dispose', () => {
    const media = installMockMatchMedia({ coarseOnly: false, mobilePortrait: false })
    const renderSlotsSpy = vi.spyOn(HeaderSlotsManager, 'renderSlots').mockImplementation(vi.fn())
    const { host } = createMockHost(uiContainer)
    const bindings = bindUIEvents(host)

    expect(uiContainer.classList.contains('obs-touch-only')).toBe(false)

    // Transition to coarse-only mobile viewport hides telemetry tooltip & re-renders header slots
    media.setState({ coarseOnly: true, mobilePortrait: true })
    expect(uiContainer.classList.contains('obs-touch-only')).toBe(true)
    expect(host.performanceMonitor?.hideTelemetryTooltip).toHaveBeenCalledTimes(1)
    expect(host.controlCenter?.syncSwitches).toHaveBeenCalled()
    expect(renderSlotsSpy).toHaveBeenCalled()
    expect(host.syncMobileCardCameraFraming).toHaveBeenCalled()

    // Transition back to desktop invalidates minimap and clears obs-touch-only
    media.setState({ coarseOnly: false, mobilePortrait: false })
    expect(uiContainer.classList.contains('obs-touch-only')).toBe(false)
    expect(host.minimap?.invalidate).toHaveBeenCalledTimes(1)

    // Window resize syncs mobile card framing
    const framingBefore = (host.syncMobileCardCameraFraming as ReturnType<typeof vi.fn>).mock.calls
      .length
    window.dispatchEvent(new Event('resize'))
    expect(host.syncMobileCardCameraFraming).toHaveBeenCalledTimes(framingBefore + 1)

    // Dispose unregisters EventBus, media queries, and all window listeners
    bindings.dispose()
    EventBus.emit('measure-mode-changed', { active: false })
    EventBus.emit('measure-targets-changed', { targetA: null, targetB: null })
    window.dispatchEvent(new CustomEvent('tour-focus', { detail: 'Mars' }))
    window.dispatchEvent(new CustomEvent('jump-to-date', { detail: '1969-07-20T20:17:00Z' }))
    window.dispatchEvent(new CustomEvent('select-celestial-body', { detail: 'Mars' }))
    window.dispatchEvent(new Event('resize'))
    media.setState({ coarseOnly: true, mobilePortrait: true })

    expect(host.updateMeasureHud).not.toHaveBeenCalled()
    expect(host.showModal).not.toHaveBeenCalled()
    expect(host.applySimDateChange).not.toHaveBeenCalled()
    expect(host.audioManager.playSelect).not.toHaveBeenCalled()
    expect(host.syncMobileCardCameraFraming).toHaveBeenCalledTimes(framingBefore + 1)
  })
})
