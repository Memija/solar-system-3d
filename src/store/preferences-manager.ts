/**
 * Centralized user preferences storage manager.
 * Persists all configuration and UI states into a single JSON object in localStorage
 * under the application name key ('solar-system-3d').
 */

import {
  APP_STORAGE_KEY,
  DEFAULT_HEADER_SLOTS,
  DEFAULT_PREFERENCES,
  MAX_HEADER_SLOTS,
} from '../config/app-config'
import type { PreferenceChangeListener, UserPreferences } from '../types'

export { APP_STORAGE_KEY, DEFAULT_HEADER_SLOTS, DEFAULT_PREFERENCES, MAX_HEADER_SLOTS }
export type { PreferenceChangeListener, UserPreferences }

function readLegacyKeys(loaded: Partial<UserPreferences>): boolean {
  let migrated = false
  try {
    const legacyLang = window.localStorage.getItem('solar_system_language')
    if (legacyLang) {
      loaded.language = legacyLang
      window.localStorage.removeItem('solar_system_language')
      migrated = true
    }

    const legacyAudio = window.localStorage.getItem('solar_system_audio_enabled')
    if (legacyAudio !== null) {
      loaded.audioEnabled = legacyAudio === 'true'
      window.localStorage.removeItem('solar_system_audio_enabled')
      migrated = true
    }

    const legacyLighting = window.localStorage.getItem('solar_system_realistic_lighting_v1')
    if (legacyLighting !== null) {
      if (loaded.realisticLighting === undefined) {
        loaded.realisticLighting = legacyLighting === 'true'
      }
      window.localStorage.removeItem('solar_system_realistic_lighting_v1')
      migrated = true
    }
  } catch {
    // Ignore errors reading legacy keys
  }
  return migrated
}

function normalizeHeaderSlots(slots: string[]): { slots: string[]; changed: boolean } {
  let changed = false
  let next = Array.from(new Set(slots))
  if (next.length !== slots.length) {
    changed = true
  }
  if (!next.includes('cinematicTour')) {
    next.unshift('cinematicTour')
    changed = true
  }
  if (!next.includes('measureMode')) {
    const tourIdx = next.indexOf('cinematicTour')
    next.splice(tourIdx >= 0 ? tourIdx + 1 : 0, 0, 'measureMode')
    changed = true
  }
  if (next.length > MAX_HEADER_SLOTS) {
    const lockedSet = new Set(['cinematicTour', 'measureMode'])
    const clamped: string[] = []
    let remainingLocked = next.filter((id) => lockedSet.has(id)).length
    for (const id of next) {
      if (clamped.length >= MAX_HEADER_SLOTS) {
        break
      }
      if (lockedSet.has(id)) {
        clamped.push(id)
        remainingLocked--
      } else if (clamped.length + remainingLocked < MAX_HEADER_SLOTS) {
        clamped.push(id)
      }
    }
    next = clamped
    changed = true
  }
  return { slots: next, changed }
}

export class PreferencesManagerClass {
  private preferences: UserPreferences
  private readonly listeners = new Set<PreferenceChangeListener>()
  private readonly storageKey: string

  constructor(storageKey: string = APP_STORAGE_KEY) {
    this.storageKey = storageKey
    this.preferences = { ...DEFAULT_PREFERENCES, headerSlots: [...DEFAULT_HEADER_SLOTS] }
    this.load()
  }

  /**
   * Loads preferences from localStorage, performing migrations from legacy keys if necessary.
   */
  public load(): void {
    let loaded: Partial<UserPreferences> = {}
    let migratedLegacy = false

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = window.localStorage.getItem(this.storageKey)
        if (stored) {
          const parsed: unknown = JSON.parse(stored)
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            loaded = parsed as Partial<UserPreferences>
          }
        }
      } catch (err) {
        console.warn('[PreferencesManager] Failed to read from localStorage:', err)
      }

      if (readLegacyKeys(loaded)) {
        migratedLegacy = true
      }
    }

    if (Array.isArray(loaded.headerSlots)) {
      const normalized = normalizeHeaderSlots(loaded.headerSlots)
      loaded.headerSlots = normalized.slots
      if (normalized.changed) {
        migratedLegacy = true
      }
    }
    if ('headerSlotsV2' in loaded) {
      delete (loaded as Record<string, unknown>).headerSlotsV2
      migratedLegacy = true
    }
    if (loaded.measureMode === true) {
      loaded.measureMode = false
      migratedLegacy = true
    }

    this.preferences = {
      ...DEFAULT_PREFERENCES,
      headerSlots: [...DEFAULT_HEADER_SLOTS],
      ...loaded,
    }

    if (migratedLegacy) {
      this.save()
    }
  }

  /**
   * Persists the current state to localStorage under the application key as a single JSON object.
   */
  private save(): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.preferences))
    } catch (err) {
      console.warn('[PreferencesManager] Failed to write to localStorage:', err)
    }
  }

  /**
   * Retrieves a single preference value.
   */
  public get<K extends keyof UserPreferences>(key: K): UserPreferences[K] {
    return this.preferences[key] !== undefined ? this.preferences[key] : DEFAULT_PREFERENCES[key]
  }

  /**
   * Sets a preference value and automatically saves to localStorage.
   */
  public set<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]): void {
    if (this.preferences[key] === value) {
      return
    }

    this.preferences[key] = value
    this.save()
    this.notifyListeners(key, value)
  }

  private applyPreference<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ): boolean {
    if (this.preferences[key] === value) {
      return false
    }
    this.preferences[key] = value
    this.notifyListeners(key, value)
    return true
  }

  /**
   * Updates multiple preferences in a single batch.
   */
  public setMultiple(partial: Partial<UserPreferences>): void {
    let changed = false
    for (const key of Object.keys(partial) as (keyof UserPreferences)[]) {
      const value = partial[key]
      if (value !== undefined && this.applyPreference(key, value)) {
        changed = true
      }
    }
    if (changed) {
      this.save()
    }
  }

  /**
   * Returns a copy of all current preferences.
   */
  public getAll(): UserPreferences {
    return { ...this.preferences }
  }

  /**
   * Resets preferences to defaults and persists.
   */
  public reset(): void {
    this.preferences = { ...DEFAULT_PREFERENCES, headerSlots: [...DEFAULT_HEADER_SLOTS] }
    this.save()
    for (const key of Object.keys(DEFAULT_PREFERENCES) as (keyof UserPreferences)[]) {
      this.notifyListeners(key, DEFAULT_PREFERENCES[key])
    }
  }

  /**
   * Subscribes to preference changes.
   */
  public onPreferenceChange(listener: PreferenceChangeListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notifyListeners<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ): void {
    this.listeners.forEach((fn) => {
      try {
        fn(key, value, this.getAll())
      } catch (err) {
        console.error('[PreferencesManager] Listener error:', err)
      }
    })
  }
}

export const PreferencesManager = new PreferencesManagerClass()
