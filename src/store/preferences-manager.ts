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
import type { PreferenceChangeListener, PreferenceKey, UserPreferences } from '../types'
import { migrateLegacyStorageKeys, sanitizeLoadedPreferences } from './preferences-sanitizer'

export { APP_STORAGE_KEY, DEFAULT_HEADER_SLOTS, DEFAULT_PREFERENCES, MAX_HEADER_SLOTS }
export type { PreferenceChangeListener, PreferenceKey, UserPreferences }

function clonePreferenceValue<K extends PreferenceKey>(
  value: UserPreferences[K],
): UserPreferences[K] {
  return (Array.isArray(value) ? [...value] : value) as UserPreferences[K]
}

function arePreferenceValuesEqual<K extends PreferenceKey>(
  a: UserPreferences[K],
  b: UserPreferences[K],
): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => item === b[idx])
  }
  return a === b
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
   * Loads preferences from localStorage, validating untrusted payloads and migrating legacy keys.
   */
  public load(): void {
    let raw: Record<string, unknown> = {}
    let migratedLegacy = false

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = window.localStorage.getItem(this.storageKey)
        if (stored) {
          const parsed: unknown = JSON.parse(stored)
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            raw = { ...(parsed as Record<string, unknown>) }
          } else {
            migratedLegacy = true
          }
        }
      } catch (err) {
        console.warn('[PreferencesManager] Failed to read from localStorage:', err)
      }

      if (migrateLegacyStorageKeys(raw)) {
        migratedLegacy = true
      }
    }

    const sanitized = sanitizeLoadedPreferences(raw)
    this.preferences = sanitized.preferences

    if (migratedLegacy || sanitized.migrated) {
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
   * Retrieves a single preference value (cloning array values to prevent external mutation).
   */
  public get<K extends PreferenceKey>(key: K): UserPreferences[K] {
    const val =
      this.preferences[key] !== undefined ? this.preferences[key] : DEFAULT_PREFERENCES[key]
    return clonePreferenceValue(val)
  }

  /**
   * Sets a preference value and automatically saves to localStorage.
   */
  public set<K extends PreferenceKey>(key: K, value: UserPreferences[K]): void {
    if (arePreferenceValuesEqual(this.preferences[key], value)) {
      return
    }

    const cloned = clonePreferenceValue(value)
    this.preferences[key] = cloned
    this.save()
    this.notifyListeners(key, clonePreferenceValue(cloned))
  }

  private stagePreference<K extends PreferenceKey>(
    key: K,
    value: UserPreferences[K],
  ): [K, UserPreferences[K]] | null {
    if (arePreferenceValuesEqual(this.preferences[key], value)) {
      return null
    }
    const cloned = clonePreferenceValue(value)
    this.preferences[key] = cloned
    return [key, clonePreferenceValue(cloned)]
  }

  /**
   * Updates multiple preferences atomically, saving once before notifying subscribers.
   */
  public setMultiple(partial: Partial<UserPreferences>): void {
    const changes: Array<[PreferenceKey, UserPreferences[PreferenceKey]]> = []
    for (const key of Object.keys(partial) as PreferenceKey[]) {
      const value = partial[key]
      if (value !== undefined) {
        const staged = this.stagePreference(key, value)
        if (staged) {
          changes.push(staged)
        }
      }
    }
    if (changes.length === 0) {
      return
    }
    this.save()
    for (const [key, value] of changes) {
      this.notifyListeners(key, value)
    }
  }

  /**
   * Returns a defensive copy of all current preferences.
   */
  public getAll(): UserPreferences {
    return {
      ...this.preferences,
      headerSlots: [...this.preferences.headerSlots],
    }
  }

  /**
   * Resets preferences to defaults and persists.
   */
  public reset(): void {
    this.preferences = { ...DEFAULT_PREFERENCES, headerSlots: [...DEFAULT_HEADER_SLOTS] }
    this.save()
    for (const key of Object.keys(DEFAULT_PREFERENCES) as PreferenceKey[]) {
      this.notifyListeners(key, this.get(key))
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

  private notifyListeners<K extends PreferenceKey>(key: K, value: UserPreferences[K]): void {
    for (const fn of Array.from(this.listeners)) {
      try {
        fn(key, value, this.getAll())
      } catch (err) {
        console.error('[PreferencesManager] Listener error:', err)
      }
    }
  }
}

export const PreferencesManager = new PreferencesManagerClass()
