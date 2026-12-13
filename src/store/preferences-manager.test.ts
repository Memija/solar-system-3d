import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  APP_STORAGE_KEY,
  DEFAULT_PREFERENCES,
  MAX_HEADER_SLOTS,
  PreferencesManagerClass,
} from './preferences-manager'

describe('PreferencesManager', () => {
  let manager: PreferencesManagerClass

  beforeEach(() => {
    localStorage.clear()
    manager = new PreferencesManagerClass(APP_STORAGE_KEY)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('has telemetry activated by default', () => {
    expect(DEFAULT_PREFERENCES.telemetry).toBe(true)
    expect(manager.get('telemetry')).toBe(true)
  })

  it('has realisticLighting activated by default', () => {
    expect(DEFAULT_PREFERENCES.realisticLighting).toBe(true)
    expect(manager.get('realisticLighting')).toBe(true)
  })

  it('has measureMode deactivated by default', () => {
    expect(DEFAULT_PREFERENCES.measureMode).toBe(false)
    expect(manager.get('measureMode')).toBe(false)
  })

  it('uses the exact application name key for localStorage', () => {
    expect(APP_STORAGE_KEY).toBe('solar-system-3d')
  })

  it('persists preferences under a single key in localStorage as a JSON object', () => {
    manager.set('telemetry', false)

    // Verify ONLY one item exists in localStorage and it is 'solar-system-3d'
    expect(localStorage.length).toBe(1)
    expect(Object.keys(localStorage)).toEqual(['solar-system-3d'])
    expect(localStorage.getItem('solar-system-3d')).not.toBeNull()
    const raw = localStorage.getItem('solar-system-3d')!
    const parsed = JSON.parse(raw)

    expect(typeof parsed).toBe('object')
    expect(parsed.telemetry).toBe(false)
    expect(parsed.audioEnabled).toBe(false)
  })

  it('skips redundant saves/notifications when setting an equal value (including equal arrays)', () => {
    const listener = vi.fn()
    manager.onPreferenceChange(listener)
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

    manager.set('telemetry', true) // already true
    manager.set('headerSlots', manager.get('headerSlots')) // deep-equal array
    expect(listener).not.toHaveBeenCalled()
    expect(setItemSpy).not.toHaveBeenCalled()
  })

  it('clones headerSlots defensively on get(), getAll(), and set() so external mutation cannot corrupt state', () => {
    const fetched = manager.get('headerSlots')
    fetched.push('mutated')
    expect(manager.get('headerSlots')).not.toContain('mutated')

    const snapshot = manager.getAll()
    snapshot.headerSlots.push('mutated-all')
    expect(manager.get('headerSlots')).not.toContain('mutated-all')

    const custom = ['cinematicTour', 'measureMode', 'audio']
    manager.set('headerSlots', custom)
    custom.push('post-set-mutation')
    expect(manager.get('headerSlots')).toEqual(['cinematicTour', 'measureMode', 'audio'])
  })

  it('stores multiple preferences within the same single JSON object', () => {
    manager.set('audioEnabled', true)
    manager.set('language', 'de')
    manager.set('showOrbits', false)

    const raw = localStorage.getItem('solar-system-3d')!
    const parsed = JSON.parse(raw)

    expect(parsed.audioEnabled).toBe(true)
    expect(parsed.language).toBe('de')
    expect(parsed.showOrbits).toBe(false)
    expect(parsed.telemetry).toBe(true) // default maintained
  })

  it('updates multiple preferences atomically, saving once before notifying subscribers', () => {
    const observedSnapshots: Array<{ key: string; showAxes: boolean; storedLang: string }> = []
    manager.onPreferenceChange((key, _val, prefs) => {
      const persisted = JSON.parse(localStorage.getItem('solar-system-3d') || '{}') as {
        language?: string
      }
      observedSnapshots.push({
        key,
        showAxes: prefs.showAxes,
        storedLang: persisted.language ?? '',
      })
    })

    manager.setMultiple({
      language: 'pl',
      realisticLighting: true, // unchanged default -> should not notify
      showAxes: true,
    })

    // Both notifications see the already-persisted atomic batch state
    expect(observedSnapshots).toEqual([
      { key: 'language', showAxes: true, storedLang: 'pl' },
      { key: 'showAxes', showAxes: true, storedLang: 'pl' },
    ])

    // Calling setMultiple with no actual changes or undefined does not write
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')
    manager.setMultiple({ language: undefined, showAxes: true })
    expect(setItemSpy).not.toHaveBeenCalled()
    expect(manager.get('language')).toBe('pl')
  })

  it('notifies subscribers when a preference changes and isolates throwing listeners', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const badListener = vi.fn(() => {
      throw new Error('listener boom')
    })
    const listener = vi.fn()
    manager.onPreferenceChange(badListener)
    const unsubscribe = manager.onPreferenceChange(listener)

    manager.set('telemetry', false)
    expect(errorSpy).toHaveBeenCalledWith('[PreferencesManager] Listener error:', expect.any(Error))
    expect(listener).toHaveBeenCalledWith('telemetry', false, expect.any(Object))

    unsubscribe()
    manager.set('telemetry', true)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('resets preferences back to defaults and updates localStorage', () => {
    manager.set('telemetry', false)
    manager.set('audioEnabled', true)
    manager.set('language', 'sr')

    manager.reset()

    expect(manager.get('telemetry')).toBe(true)
    expect(manager.get('audioEnabled')).toBe(false)
    expect(manager.get('language')).toBe('en')

    const parsed = JSON.parse(localStorage.getItem('solar-system-3d')!)
    expect(parsed.telemetry).toBe(true)
    expect(parsed.audioEnabled).toBe(false)
  })

  it('migrates legacy separate keys into the single application JSON object and removes legacy keys', () => {
    localStorage.clear()
    localStorage.setItem('solar_system_language', 'id')
    localStorage.setItem('solar_system_audio_enabled', 'true')
    localStorage.setItem('solar_system_realistic_lighting_v1', 'true')

    const newManager = new PreferencesManagerClass('solar-system-3d')

    expect(newManager.get('language')).toBe('id')
    expect(newManager.get('audioEnabled')).toBe(true)
    expect(newManager.get('realisticLighting')).toBe(true)

    // Verify legacy keys were cleaned up
    expect(localStorage.getItem('solar_system_language')).toBeNull()
    expect(localStorage.getItem('solar_system_audio_enabled')).toBeNull()
    expect(localStorage.getItem('solar_system_realistic_lighting_v1')).toBeNull()

    // Verify single unified object exists and is the only key
    expect(localStorage.length).toBe(1)
    expect(Object.keys(localStorage)).toEqual(['solar-system-3d'])
    const parsed = JSON.parse(localStorage.getItem('solar-system-3d')!)
    expect(parsed.language).toBe('id')
    expect(parsed.audioEnabled).toBe(true)
    expect(parsed.realisticLighting).toBe(true)
  })

  it('does not create extraneous legacy keys in localStorage on initialization', () => {
    localStorage.clear()
    new PreferencesManagerClass('solar-system-3d')
    expect(localStorage.getItem('solar_system_realistic_lighting_v1')).toBeNull()
    expect(localStorage.getItem('solar_system_language')).toBeNull()
    expect(localStorage.getItem('solar_system_audio_enabled')).toBeNull()
  })

  it('sanitizes non-object JSON, invalid field types, and unknown keys from localStorage', () => {
    localStorage.setItem('solar-system-3d', JSON.stringify(['not', 'an', 'object']))
    const arrayManager = new PreferencesManagerClass('solar-system-3d')
    expect(arrayManager.get('telemetry')).toBe(true)

    localStorage.setItem(
      'solar-system-3d',
      JSON.stringify({
        telemetry: 'corrupted',
        maxFps: -10,
        headerSlots: 'corrupted',
        measureMode: true,
        headerSlotsV2: ['old'],
        showOrbits: false,
      }),
    )
    const sanitizedManager = new PreferencesManagerClass('solar-system-3d')
    expect(sanitizedManager.get('telemetry')).toBe(true)
    expect(sanitizedManager.get('maxFps')).toBe(0)
    expect(sanitizedManager.get('measureMode')).toBe(false)
    expect(sanitizedManager.get('showOrbits')).toBe(false)
    expect(Array.isArray(sanitizedManager.get('headerSlots'))).toBe(true)
  })

  it('handles corrupted JSON in localStorage gracefully without crashing', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem('solar-system-3d', '{invalid_json')

    const safeManager = new PreferencesManagerClass('solar-system-3d')
    expect(warnSpy).toHaveBeenCalledWith(
      '[PreferencesManager] Failed to read from localStorage:',
      expect.any(SyntaxError),
    )
    expect(safeManager.get('telemetry')).toBe(true)
    expect(safeManager.get('audioEnabled')).toBe(false)
  })

  it('handles localStorage errors gracefully when storage is restricted', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    expect(() => {
      manager.set('telemetry', false)
    }).not.toThrow()
    expect(warnSpy).toHaveBeenCalledWith(
      '[PreferencesManager] Failed to write to localStorage:',
      expect.any(Error),
    )
  })

  it('always guarantees locked default headerSlots (cinematicTour and measureMode) across existing profiles', () => {
    localStorage.clear()
    localStorage.setItem(
      'solar-system-3d',
      JSON.stringify({
        headerSlots: ['minimap', 'snapshot', 'audio', 'telemetry', 'shortcuts'],
      }),
    )

    const migratedManager = new PreferencesManagerClass('solar-system-3d')
    expect(migratedManager.get('headerSlots')[0]).toBe('cinematicTour')
    expect(migratedManager.get('headerSlots')[1]).toBe('measureMode')
    expect(migratedManager.get('realisticDistances')).toBe(false)
  })

  it('clamps persisted headerSlots to MAX_HEADER_SLOTS on load while preserving locked slots', () => {
    localStorage.clear()
    localStorage.setItem(
      'solar-system-3d',
      JSON.stringify({
        headerSlots: [
          'minimap',
          'snapshot',
          'audio',
          'telemetry',
          'shortcuts',
          'enableBloom',
          'showAxes',
          'showOrbits',
          'showMoons',
          'showComets',
        ],
      }),
    )

    const migratedManager = new PreferencesManagerClass('solar-system-3d')
    const slots = migratedManager.get('headerSlots')
    expect(slots.length).toBe(MAX_HEADER_SLOTS)
    expect(slots).toContain('cinematicTour')
    expect(slots).toContain('measureMode')
  })
})
