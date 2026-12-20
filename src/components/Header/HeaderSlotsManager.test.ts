import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { DEFAULT_HEADER_SLOTS, PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotUIContext } from '../../types'
import { HeaderSlotsManager, MAX_HEADER_SLOTS, stripShortcutFromLabel } from './HeaderSlotsManager'

describe('HeaderSlotsManager', () => {
  beforeEach(() => {
    localStorage.clear()
    HeaderSlotsManager.resetDefaults()
  })

  it('provides a catalog of available slots across camera, optics, layers, and tools', () => {
    const slots = HeaderSlotsManager.getAvailableSlots()
    expect(slots.length).toBeGreaterThan(15)

    const categories = new Set(slots.map((s) => s.category))
    expect(categories.has('camera')).toBe(true)
    expect(categories.has('optics')).toBe(true)
    expect(categories.has('layers')).toBe(true)
    expect(categories.has('tools')).toBe(true)
  })

  it('returns default header slots when no custom slots are configured', () => {
    const activeIds = HeaderSlotsManager.getActiveSlotIds()
    expect(activeIds).toEqual(DEFAULT_HEADER_SLOTS)
    expect(activeIds).toContain('cinematicTour')
    expect(activeIds).toContain('minimap')
    expect(activeIds).toContain('measureMode')
    expect(activeIds).toContain('snapshot')
    expect(activeIds).toContain('audio')
    expect(activeIds).toContain('telemetry')
    expect(activeIds).toContain('shortcuts')
  })

  it('can add a new slot to header slots', () => {
    const added = HeaderSlotsManager.addSlot('enableBloom')
    expect(added).toBe(true)
    expect(HeaderSlotsManager.isSlotActive('enableBloom')).toBe(true)
    expect(HeaderSlotsManager.getActiveSlotIds()).toContain('enableBloom')

    // Cannot add duplicate
    const addedAgain = HeaderSlotsManager.addSlot('enableBloom')
    expect(addedAgain).toBe(false)
  })

  it('can remove an existing slot from header slots', () => {
    expect(HeaderSlotsManager.isSlotActive('minimap')).toBe(true)
    const removed = HeaderSlotsManager.removeSlot('minimap')
    expect(removed).toBe(true)
    expect(HeaderSlotsManager.isSlotActive('minimap')).toBe(false)

    // Cannot remove non-existent
    const removedAgain = HeaderSlotsManager.removeSlot('minimap')
    expect(removedAgain).toBe(false)
  })

  it('can toggle slots active state', () => {
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(false)

    const toggledOn = HeaderSlotsManager.toggleSlot('showOrbits')
    expect(toggledOn).toBe(true)
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(true)

    const toggledOff = HeaderSlotsManager.toggleSlot('showOrbits')
    expect(toggledOff).toBe(false)
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(false)
  })

  it('resets header slots back to default slots', () => {
    HeaderSlotsManager.addSlot('realisticLighting')
    HeaderSlotsManager.removeSlot('audio')
    expect(HeaderSlotsManager.getActiveSlotIds()).toContain('realisticLighting')
    expect(HeaderSlotsManager.getActiveSlotIds()).not.toContain('audio')

    HeaderSlotsManager.resetDefaults()
    expect(HeaderSlotsManager.getActiveSlotIds()).toEqual(DEFAULT_HEADER_SLOTS)
  })

  it('persists customized slots into the single solar-system-3d JSON object in localStorage', () => {
    HeaderSlotsManager.addSlot('showAxes')

    const raw = localStorage.getItem('solar-system-3d')
    expect(raw).not.toBeNull()
    const parsed = JSON.parse(raw!)
    expect(Array.isArray(parsed.headerSlots)).toBe(true)
    expect(parsed.headerSlots).toContain('showAxes')
  })

  it('renders slot buttons into DOM container with correct attributes and monochrome SVG icons', () => {
    const container = document.createElement('div')
    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: true },
      audioManager: { getAudioEnabled: () => true },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)

    const buttons = container.querySelectorAll<HTMLButtonElement>('.obs-header-slot-btn')
    expect(buttons.length).toBe(DEFAULT_HEADER_SLOTS.length)

    const radarBtn = container.querySelector('#hudRadarBtn') as HTMLButtonElement
    expect(radarBtn).not.toBeNull()
    expect(radarBtn.classList.contains('active')).toBe(true)
    expect(radarBtn.querySelector('svg[data-icon="minimap"]')).not.toBeNull()

    const soundBtn = container.querySelector('#hudSoundBtn') as HTMLButtonElement
    expect(soundBtn).not.toBeNull()
    expect(soundBtn.querySelector('svg[data-icon="audio-on"]')).not.toBeNull()
  })

  it('triggers action and updates states when a rendered slot button is clicked', () => {
    const container = document.createElement('div')
    const toggleMinimapSpy = vi.fn()
    const playTickSpy = vi.fn()
    const syncSwitchesSpy = vi.fn()

    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: false },
      toggleMinimap: toggleMinimapSpy,
      audioManager: { playTick: playTickSpy, getAudioEnabled: () => false },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
      controlCenter: { syncSwitches: syncSwitchesSpy },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)

    const radarBtn = container.querySelector('#hudRadarBtn') as HTMLButtonElement
    expect(radarBtn).not.toBeNull()

    radarBtn.click()
    expect(toggleMinimapSpy).toHaveBeenCalledTimes(1)
    expect(playTickSpy).toHaveBeenCalledTimes(1)
    expect(syncSwitchesSpy).toHaveBeenCalledTimes(1)
  })

  it('does not layer the generic tick over slots that play their own sound (audio, snapshot)', () => {
    const container = document.createElement('div')
    const playTick = vi.fn()
    const playShutter = vi.fn()
    const toggle = vi.fn(() => true)
    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: false },
      audioManager: { playTick, playShutter, toggle, getAudioEnabled: () => false },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
      controlCenter: { syncSwitches: vi.fn() },
      sceneManager: { captureScreenshot: vi.fn() },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)

    ;(container.querySelector('#hudSoundBtn') as HTMLButtonElement).click()
    expect(toggle).toHaveBeenCalledTimes(1)
    ;(container.querySelector('#hudSnapshotBtn') as HTMLButtonElement).click()
    expect(playShutter).toHaveBeenCalledTimes(1)
    expect(playTick).not.toHaveBeenCalled()
  })

  it('updates slot states and dynamic icons without re-creating buttons', () => {
    const container = document.createElement('div')
    let soundEnabled = false

    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: false },
      audioManager: { getAudioEnabled: () => soundEnabled },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)
    const soundBtn = container.querySelector('#hudSoundBtn') as HTMLButtonElement
    expect(soundBtn.querySelector('svg[data-icon="audio-off"]')).not.toBeNull()

    soundEnabled = true
    HeaderSlotsManager.updateSlotStates(container, mockUi)
    expect(soundBtn.querySelector('svg[data-icon="audio-on"]')).not.toBeNull()
    expect(soundBtn.classList.contains('active')).toBe(true)
  })

  it('defines camera slots with their own camera category', () => {
    const cameraSlots = HeaderSlotsManager.getAvailableSlots().filter(
      (s) => s.category === 'camera',
    )
    const ids = cameraSlots.map((s) => s.id)
    expect(ids).toContain('attachCamera')
    expect(ids).toContain('surfaceView')
    expect(ids).toContain('freeCamera')
    expect(ids).toContain('cinematicTour')

    const freeCamSlot = HeaderSlotsManager.getSlot('freeCamera')
    expect(freeCamSlot).toBeDefined()
    expect(freeCamSlot?.category).toBe('camera')

    const detachCamera = vi.fn()
    const mockUi: HeaderSlotUIContext = {
      sceneManager: {
        detachCamera,
        focusedBody: null,
        surfaceViewBody: null,
        focusedStar: null,
        focusedConstellation: null,
      },
    }
    expect(freeCamSlot?.getState?.(mockUi)).toBe(true)
    freeCamSlot?.action(mockUi)
    expect(detachCamera).toHaveBeenCalledTimes(1)

    expect(HeaderSlotsManager.getSlot('attachCamera')?.shortcut).toBe('A')
    expect(HeaderSlotsManager.getSlot('surfaceView')?.shortcut).toBe('V')
    expect(HeaderSlotsManager.getSlot('freeCamera')?.shortcut).toBe('D')
    expect(HeaderSlotsManager.getSlot('cinematicTour')?.shortcut).toBe('T')
  })

  it('has cinematicTour locked by default so it cannot be removed from header slots', () => {
    expect(HeaderSlotsManager.isSlotLocked('cinematicTour')).toBe(true)
    expect(HeaderSlotsManager.isSlotRemovable('cinematicTour')).toBe(false)

    // Attempting to remove cinematicTour returns false and keeps it active
    const removed = HeaderSlotsManager.removeSlot('cinematicTour')
    expect(removed).toBe(false)
    expect(HeaderSlotsManager.isSlotActive('cinematicTour')).toBe(true)
    expect(HeaderSlotsManager.getActiveSlotIds()).toContain('cinematicTour')

    // Attempting to toggle off cinematicTour keeps it active
    const toggled = HeaderSlotsManager.toggleSlot('cinematicTour')
    expect(toggled).toBe(true)
    expect(HeaderSlotsManager.isSlotActive('cinematicTour')).toBe(true)
  })

  it('always preserves cinematicTour and measureMode even if stored preferences in localStorage omitted them', () => {
    localStorage.setItem(
      'solar-system-3d',
      JSON.stringify({
        headerSlots: ['minimap', 'snapshot'],
      }),
    )
    const activeIds = HeaderSlotsManager.getActiveSlotIds()
    expect(activeIds).toContain('cinematicTour')
    expect(activeIds).toContain('measureMode')
  })

  it('has measureMode locked in the header and deactivated by default', () => {
    expect(HeaderSlotsManager.isSlotLocked('measureMode')).toBe(true)
    expect(HeaderSlotsManager.isSlotRemovable('measureMode')).toBe(false)
    expect(HeaderSlotsManager.removeSlot('measureMode')).toBe(false)
    expect(HeaderSlotsManager.isSlotActive('measureMode')).toBe(true)

    const container = document.createElement('div')
    const toggleMeasureSpy = vi.fn()
    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: true },
      audioManager: { getAudioEnabled: () => false, playTick: vi.fn() },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
      sceneManager: { measureMode: false, toggleMeasureMode: toggleMeasureSpy },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)
    const measureBtn = container.querySelector('#hudSlot_measureMode') as HTMLButtonElement
    expect(measureBtn).not.toBeNull()
    expect(measureBtn.dataset.locked).toBe('true')
    expect(measureBtn.classList.contains('active')).toBe(false)

    measureBtn.click()
    expect(toggleMeasureSpy).toHaveBeenCalledWith(true)
  })

  it('renders cinematicTour with dataset.locked and vector icon in the header', () => {
    const container = document.createElement('div')
    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: true },
      audioManager: { getAudioEnabled: () => true },
      performanceMonitor: { getVisible: () => false },
      shortcutsModal: { isOpen: false },
      sceneManager: { tourMode: false },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)
    const tourBtn = container.querySelector('#hudSlot_cinematicTour') as HTMLButtonElement
    expect(tourBtn).not.toBeNull()
    expect(tourBtn.dataset.locked).toBe('true')
    expect(tourBtn.querySelector('svg[data-icon="cinematic-tour"]')).not.toBeNull()
  })

  it('enforces MAX_HEADER_SLOTS (8) when adding or toggling slots', () => {
    expect(MAX_HEADER_SLOTS).toBe(8)
    expect(HeaderSlotsManager.getMaxSlots()).toBe(8)
    expect(HeaderSlotsManager.getActiveSlotIds().length).toBe(7)
    expect(HeaderSlotsManager.isAtSlotLimit()).toBe(false)
    expect(HeaderSlotsManager.canAddSlot('enableBloom')).toBe(true)

    // 8th slot succeeds
    expect(HeaderSlotsManager.addSlot('enableBloom')).toBe(true)
    expect(HeaderSlotsManager.getActiveSlotIds().length).toBe(8)
    expect(HeaderSlotsManager.isAtSlotLimit()).toBe(true)
    expect(HeaderSlotsManager.canAddSlot('showAxes')).toBe(false)

    // 9th slot is rejected via both addSlot and toggleSlot
    expect(HeaderSlotsManager.addSlot('showAxes')).toBe(false)
    expect(HeaderSlotsManager.toggleSlot('showOrbits')).toBe(false)
    expect(HeaderSlotsManager.isSlotActive('showAxes')).toBe(false)
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(false)
    expect(HeaderSlotsManager.getActiveSlotIds().length).toBe(8)

    // Removing a removable slot frees capacity to add another
    expect(HeaderSlotsManager.removeSlot('minimap')).toBe(true)
    expect(HeaderSlotsManager.isAtSlotLimit()).toBe(false)
    expect(HeaderSlotsManager.addSlot('showAxes')).toBe(true)
    expect(HeaderSlotsManager.isSlotActive('showAxes')).toBe(true)
    expect(HeaderSlotsManager.getActiveSlotIds().length).toBe(8)
  })

  it('clamps oversized stored headerSlots arrays to MAX_HEADER_SLOTS while preserving locked slots', () => {
    PreferencesManager.set('headerSlots', [
      'minimap',
      'snapshot',
      'audio',
      'telemetry',
      'shortcuts',
      'enableBloom',
      'showAxes',
      'showOrbits',
      'showMoons',
      'cinematicTour',
      'measureMode',
    ])

    const activeIds = HeaderSlotsManager.getActiveSlotIds()
    expect(activeIds.length).toBe(MAX_HEADER_SLOTS)
    expect(activeIds).toContain('cinematicTour')
    expect(activeIds).toContain('measureMode')
  })

  it('orders rendered quick-action buttons alphabetically in the main bar and re-orders on language change', async () => {
    i18n.setLanguage('en')
    HeaderSlotsManager.addSlot('enableBloom')

    const container = document.createElement('div')
    const mockUi: HeaderSlotUIContext = {
      minimap: { isVisible: true },
      audioManager: { getAudioEnabled: () => false },
      performanceMonitor: { getVisible: () => true },
      shortcutsModal: { isOpen: false },
      sceneManager: { tourMode: false, measureMode: false },
    }

    HeaderSlotsManager.renderSlots(container, mockUi)

    const getCleanTitles = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('.obs-header-slot-btn')).map((btn) =>
        stripShortcutFromLabel(btn.title),
      )

    const enTitles = getCleanTitles()
    const enSorted = [...enTitles].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    expect(enTitles).toEqual(enSorted)
    expect(enTitles[0]).toBe('Astrophotography Snapshot')

    // Switching language updates tooltips and maintains alphabetical order in the new locale
    await i18n.preloadLocale('de')
    i18n.setLanguage('de')
    HeaderSlotsManager.updateSlotStates(container, mockUi)

    const deTitles = getCleanTitles()
    const deSorted = [...deTitles].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }))
    expect(deTitles).toEqual(deSorted)

    i18n.setLanguage('en')
  })

  it('hides the shortcuts slot and keycap tooltips on touch-only tablets without consuming slot capacity', () => {
    const originalMatchMedia = window.matchMedia
    const originalUA = Object.getOwnPropertyDescriptor(navigator, 'userAgent')
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    })
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(hover: none) and (pointer: coarse)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia

    try {
      expect(HeaderSlotsManager.getAvailableSlots().some((s) => s.id === 'shortcuts')).toBe(false)
      const activeIds = HeaderSlotsManager.getActiveSlotIds()
      expect(activeIds).not.toContain('shortcuts')
      expect(activeIds.length).toBe(DEFAULT_HEADER_SLOTS.length - 1)

      const container = document.createElement('div')
      const mockUi: HeaderSlotUIContext = {
        minimap: { isVisible: true },
        audioManager: { getAudioEnabled: () => false },
        performanceMonitor: { getVisible: () => false },
        shortcutsModal: { isOpen: false },
      }
      HeaderSlotsManager.renderSlots(container, mockUi)
      expect(container.querySelector('#hudHelpBtn')).toBeNull()

      const radarBtn = container.querySelector<HTMLButtonElement>('#hudRadarBtn')
      expect(radarBtn).not.toBeNull()
      expect(radarBtn!.title).not.toContain('(M)')
      expect(radarBtn!.getAttribute('aria-label')).not.toContain('(M)')
    } finally {
      window.matchMedia = originalMatchMedia
      if (originalUA) {
        Object.defineProperty(navigator, 'userAgent', originalUA)
      }
    }
  })

  it('hides minimap and telemetry slots on mobile viewports', () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(max-width: 768px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia

    try {
      const availableIds = HeaderSlotsManager.getAvailableSlots().map((s) => s.id)
      expect(availableIds).not.toContain('minimap')
      expect(availableIds).not.toContain('telemetry')

      const activeIds = HeaderSlotsManager.getActiveSlotIds()
      expect(activeIds).not.toContain('minimap')
      expect(activeIds).not.toContain('telemetry')

      const container = document.createElement('div')
      const mockUi: HeaderSlotUIContext = {
        minimap: { isVisible: true },
        audioManager: { getAudioEnabled: () => false },
        performanceMonitor: { getVisible: () => true },
        shortcutsModal: { isOpen: false },
      }
      HeaderSlotsManager.renderSlots(container, mockUi)
      expect(container.querySelector('#hudRadarBtn')).toBeNull()
      expect(container.querySelector('#hudPerfBtn')).toBeNull()

      // Unsupported platform slots cannot be added via addSlot or canAddSlot
      expect(HeaderSlotsManager.canAddSlot('minimap')).toBe(false)
      expect(HeaderSlotsManager.addSlot('minimap')).toBe(false)
      expect(HeaderSlotsManager.isSlotActive('minimap')).toBe(false)
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('rejects unknown slot IDs, catches throwing isSupported checks, and ignores malformed buttons on update', () => {
    // Unknown slot IDs are rejected by addSlot/canAddSlot and treated as unlocked/removable
    expect(HeaderSlotsManager.canAddSlot('doesNotExist')).toBe(false)
    expect(HeaderSlotsManager.addSlot('doesNotExist')).toBe(false)
    expect(HeaderSlotsManager.canAddSlot('minimap')).toBe(false)
    expect(HeaderSlotsManager.canAddSlot()).toBe(true)
    expect(HeaderSlotsManager.isSlotLocked('doesNotExist')).toBe(false)
    expect(HeaderSlotsManager.isSlotRemovable('doesNotExist')).toBe(true)

    // Throwing isSupported predicate safely excludes slot instead of crashing
    const minimapSlot = HeaderSlotsManager.getSlot('minimap')!
    const origIsSupported = minimapSlot.isSupported
    try {
      minimapSlot.isSupported = () => {
        throw new Error('probe failed')
      }
      expect(HeaderSlotsManager.getAvailableSlots().some((s) => s.id === 'minimap')).toBe(false)
      expect(HeaderSlotsManager.addSlot('minimap')).toBe(false)
    } finally {
      minimapSlot.isSupported = origIsSupported
    }

    // updateSlotStates ignores buttons without slotId or with unknown slotId
    const container = document.createElement('div')
    const noIdBtn = document.createElement('button')
    noIdBtn.className = 'obs-header-slot-btn'
    const unknownBtn = document.createElement('button')
    unknownBtn.className = 'obs-header-slot-btn'
    unknownBtn.dataset.slotId = 'doesNotExist'
    container.append(noIdBtn, unknownBtn)

    expect(() => HeaderSlotsManager.updateSlotStates(container, {})).not.toThrow()
  })
})
