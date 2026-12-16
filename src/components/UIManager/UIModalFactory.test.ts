import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CelestialModalData } from '../../types'
import type { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import {
  computeMobileCardCameraOffset,
  createEventModal,
  createHeaderSlotsModal,
  createPrimaryModal,
  createShortcutsModal,
  escapeHtml,
  findCelestialDataByName,
  getFocusedBodyName,
  isFastOrbiterData,
  showEventImpactModal,
  UIModalRegistry,
} from './UIModalFactory'

const ORIGINAL_INNER_WIDTH = Object.getOwnPropertyDescriptor(window, 'innerWidth')
const ORIGINAL_INNER_HEIGHT = Object.getOwnPropertyDescriptor(window, 'innerHeight')
const ORIGINAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, 'matchMedia')

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      let matches = false
      if (query === '(max-width: 768px)') {
        matches = width <= 768
      } else if (
        query === '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)'
      ) {
        matches = height <= 500 && width <= 960 && width > height
      }
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      }
    },
  })
}

function mockRect(el: HTMLElement, rect: Partial<DOMRect>): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    toJSON: () => ({}),
    ...rect,
  })
}

describe('UIModalFactory', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    uiContainer = document.createElement('div')
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    uiContainer.remove()
    if (ORIGINAL_INNER_WIDTH) {
      Object.defineProperty(window, 'innerWidth', ORIGINAL_INNER_WIDTH)
    }
    if (ORIGINAL_INNER_HEIGHT) {
      Object.defineProperty(window, 'innerHeight', ORIGINAL_INNER_HEIGHT)
    }
    if (ORIGINAL_MATCH_MEDIA) {
      Object.defineProperty(window, 'matchMedia', ORIGINAL_MATCH_MEDIA)
    } else {
      Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('escapes HTML special characters safely', () => {
    expect(escapeHtml(`A & B <tag attr="x">'single'</tag>`)).toBe(
      'A &amp; B &lt;tag attr=&quot;x&quot;&gt;&#39;single&#39;&lt;/tag&gt;',
    )
    expect(escapeHtml('Plain text')).toBe('Plain text')
  })

  it('finds planets, nested moons, comets, and spacecraft by canonical name', () => {
    const earth = { name: 'Earth', radius: 2, distance: 130, period: 1, color: 0x38bdf8 }
    const moon = { name: 'Moon', radius: 0.27, distance: 5, period: 0.07, color: 0xcbd5e1 }
    const halley = {
      name: "Halley's Comet",
      radius: 0.1,
      semiMajorAxis: 180,
      eccentricity: 0.96,
      period: 75,
      inclination: 162,
      argumentOfPeriapsis: 111,
      color: 0xffffff,
    }
    const voyager = {
      name: 'Voyager 1',
      distance: 2,
      period: 0,
      color: 0xaaaaaa,
      escaping: true,
    }

    const sm = {
      planets: [{ data: earth, moons: [{ data: moon, moons: [] }] }],
      comets: [{ data: halley }],
      spacecrafts: [{ data: voyager }],
    } as unknown as SceneManager

    expect(findCelestialDataByName(sm, 'Earth')).toBe(earth)
    expect(findCelestialDataByName(sm, 'Moon')).toBe(moon)
    expect(findCelestialDataByName(sm, "Halley's Comet")).toBe(halley)
    expect(findCelestialDataByName(sm, 'Voyager 1')).toBe(voyager)
    expect(findCelestialDataByName(sm, 'UnknownBody')).toBeNull()
  })

  it('extracts focused body name safely when present or absent', () => {
    expect(
      getFocusedBodyName({ focusedBody: { data: { name: 'Mars' } } } as unknown as SceneManager),
    ).toBe('Mars')
    expect(getFocusedBodyName({ focusedBody: null } as unknown as SceneManager)).toBeUndefined()
    expect(getFocusedBodyName({ focusedBody: {} } as unknown as SceneManager)).toBeUndefined()
  })

  it('identifies fast orbiters accurately while excluding planets, escaping probes, and slow orbiters', () => {
    expect(
      isFastOrbiterData({
        name: 'Earth',
        radius: 2,
        distance: 130,
        period: 1,
        color: 0x38bdf8,
        imageUrl: 'x',
      }),
    ).toBe(false)

    // Escaping spacecraft is never a fast orbiter
    expect(
      isFastOrbiterData({
        name: 'Voyager 1',
        targetBody: 'Earth',
        distance: 2,
        period: 0,
        color: 0xaaaaaa,
        escaping: true,
      }),
    ).toBe(false)

    // Close Earth orbiter (ISS)
    expect(
      isFastOrbiterData({
        name: 'ISS',
        targetBody: 'Earth',
        distance: 2.5,
        period: 0.05,
        color: 0xffffff,
      }),
    ).toBe(true)

    // Short-period Saturn orbiter (Cassini)
    expect(
      isFastOrbiterData({
        name: 'Cassini',
        targetBody: 'Saturn',
        distance: 25,
        period: 0.1,
        color: 0xdddddd,
      }),
    ).toBe(true)

    // Distant slow Earth orbiter
    expect(
      isFastOrbiterData({
        name: 'L2 Relay',
        targetBody: 'Earth',
        distance: 15,
        period: 1.0,
        color: 0xffffff,
      }),
    ).toBe(false)
  })

  it('renders escaped event impact modal HTML and manages journey-event-toast class', () => {
    const modalEl = document.createElement('div')
    const show = vi.fn()
    const mockEventModal = { modalElement: modalEl, show } as unknown as Modal

    showEventImpactModal(mockEventModal, 'Apollo 11', 'Landed <safely> & "first"', true)
    expect(modalEl.classList.contains('journey-event-toast')).toBe(true)
    expect(show).toHaveBeenCalledWith({
      name: 'Apollo 11',
      description:
        '<div class="event-impact-callout">Landed &lt;safely&gt; &amp; &quot;first&quot;</div>',
    })

    // Passing undefined preserves existing toast class
    showEventImpactModal(mockEventModal, 'Apollo 11', 'Update')
    expect(modalEl.classList.contains('journey-event-toast')).toBe(true)

    // Passing false removes toast class
    showEventImpactModal(mockEventModal, 'Apollo 11', 'Normal', false)
    expect(modalEl.classList.contains('journey-event-toast')).toBe(false)
  })

  it('computes mobile camera offsets for desktop, zero-size, portrait bottom-sheet, and landscape side-docked layouts', () => {
    const modalEl = document.createElement('div')
    const headerEl = document.createElement('div')
    headerEl.className = 'observatory-header-bar'
    const tickerEl = document.createElement('div')
    tickerEl.className = 'sim-telemetry-ticker'
    uiContainer.append(headerEl, tickerEl, modalEl)

    // Null modal or desktop viewport returns zero offset
    setViewportSize(1440, 900)
    expect(computeMobileCardCameraOffset(uiContainer, null)).toEqual({ x: 0, y: 0 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({ x: 0, y: 0 })

    // Zero viewport or zero card rect returns zero offset
    setViewportSize(0, 0)
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({ x: 0, y: 0 })

    setViewportSize(390, 844)
    mockRect(modalEl, { width: 0, height: 0 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({ x: 0, y: 0 })

    // Portrait mobile bottom sheet with visible ticker inset
    mockRect(headerEl, { bottom: 68 })
    tickerEl.style.display = 'flex'
    mockRect(tickerEl, { bottom: 96 })
    mockRect(modalEl, { width: 390, height: 340 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({
      x: 0,
      y: (340 - 96) / 2,
    })

    // Portrait mobile with hidden ticker falls back to header bottom and clamps to 34% viewport height
    tickerEl.style.display = 'none'
    mockRect(modalEl, { width: 390, height: 800 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({
      x: 0,
      y: 844 * 0.34,
    })

    // Landscape phone side-docked card shifts camera horizontally and slightly upward
    setViewportSize(844, 390)
    mockRect(headerEl, { bottom: 60 })
    mockRect(modalEl, { width: 320, height: 300 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({
      x: 160,
      y: -30,
    })

    // Missing header/ticker gracefully defaults topInset to 0
    headerEl.remove()
    tickerEl.remove()
    setViewportSize(390, 844)
    mockRect(modalEl, { width: 390, height: 200 })
    expect(computeMobileCardCameraOffset(uiContainer, modalEl)).toEqual({
      x: 0,
      y: 100,
    })
  })

  it('constructs primary, event, shortcuts, and header-slots modals with expected DOM IDs, classes, and callbacks', () => {
    const onShow = vi.fn()
    const onHide = vi.fn()
    const onShortcutsHide = vi.fn()
    const onSlotsHide = vi.fn()

    const primary = createPrimaryModal(uiContainer, () => new Date('2026-01-01T00:00:00Z'), {
      onShow,
      onHide,
    })
    const eventModal = createEventModal(uiContainer)
    const shortcutsModal = createShortcutsModal(uiContainer, onShortcutsHide)
    const slotsModal = createHeaderSlotsModal(uiContainer, onSlotsHide)

    expect(primary.contentElement.id).toBe('modal-content')
    expect(primary.modalElement.querySelector('.modal-audio-guide-btn')).not.toBeNull()

    expect(eventModal.contentElement.id).toBe('event-modal-content')
    expect(eventModal.modalElement.classList.contains('obs-dialog-modal')).toBe(true)
    expect(eventModal.modalElement.classList.contains('obs-event-modal')).toBe(true)

    expect(shortcutsModal.contentElement.id).toBe('shortcuts-modal-content')
    expect(shortcutsModal.modalElement.classList.contains('obs-shortcuts-modal')).toBe(true)
    expect(shortcutsModal.modalElement.querySelector('.modal-audio-guide-btn')).toBeNull()

    expect(slotsModal.contentElement.id).toBe('header-slots-modal-content')
    expect(slotsModal.modalElement.classList.contains('obs-header-slots-modal')).toBe(true)
    expect(slotsModal.modalElement.querySelector('.modal-audio-guide-btn')).toBeNull()

    primary.show({
      name: 'Earth',
      radius: 2,
      distance: 130,
      period: 1,
      color: 0x38bdf8,
    } as CelestialModalData)
    expect(onShow).toHaveBeenCalledTimes(1)
    primary.hide()
    expect(onHide).toHaveBeenCalledTimes(1)

    shortcutsModal.show({ name: 'Shortcuts', description: 'Keys' })
    shortcutsModal.hide()
    expect(onShortcutsHide).toHaveBeenCalledTimes(1)

    slotsModal.show({ name: 'Slots', description: 'List' })
    slotsModal.hide()
    expect(onSlotsHide).toHaveBeenCalledTimes(1)

    primary.dispose()
    eventModal.dispose()
    shortcutsModal.dispose()
    slotsModal.dispose()
  })

  it('manages lazy modal lifecycle, framing sync, header trigger sync, and disposal via UIModalRegistry', () => {
    const setViewportFramingOffset = vi.fn()
    const onShortcutsHide = vi.fn()
    const slotAddBtn = document.createElement('button')
    slotAddBtn.id = 'hudSlotAddBtn'
    uiContainer.appendChild(slotAddBtn)

    const registry = new UIModalRegistry({
      uiContainer,
      sceneManager: {
        simDate: new Date('2026-01-01T00:00:00Z'),
        setViewportFramingOffset,
      } as unknown as SceneManager,
      onShortcutsHide,
      getSlotAddButton: () => slotAddBtn,
    })

    // Modals start uninstantiated (null)
    expect(registry.getActiveOverlays()).toEqual({
      shortcutsModal: null,
      headerSlotsModal: null,
      eventModal: null,
      primaryModal: null,
    })

    // Showing primary dismisses any open event modal and syncs mobile camera framing
    const eventModal = registry.getEvent()
    eventModal.show({ name: 'Apollo 11', description: 'Landing' })
    expect(eventModal.isOpen).toBe(true)

    registry.showPrimary({ name: 'Earth', description: 'Home' })
    expect(eventModal.isOpen).toBe(false)
    expect(registry.primary?.isOpen).toBe(true)
    expect(setViewportFramingOffset).toHaveBeenCalled()

    // Shortcuts hide callback and header slots trigger state sync
    const shortcuts = registry.getShortcuts()
    shortcuts.show({ name: 'Shortcuts', description: 'Keys' })
    shortcuts.hide()
    expect(onShortcutsHide).toHaveBeenCalledTimes(1)

    const slots = registry.getHeaderSlots()
    slots.show({ name: 'Slots', description: 'List' })
    registry.syncHeaderSlotsTriggerState()
    expect(slotAddBtn.classList.contains('active')).toBe(true)
    expect(slotAddBtn.getAttribute('aria-expanded')).toBe('true')
    slots.hide()
    expect(slotAddBtn.classList.contains('active')).toBe(false)
    expect(slotAddBtn.getAttribute('aria-expanded')).toBe('false')

    registry.dispose()
    expect(registry.primary).toBeNull()
    expect(registry.event).toBeNull()
    expect(registry.shortcuts).toBeNull()
    expect(registry.headerSlots).toBeNull()
  })
})
