/**
 * Pure preference validation, legacy localStorage migration, and header-slot normalization.
 */

import { DEFAULT_HEADER_SLOTS, DEFAULT_PREFERENCES, MAX_HEADER_SLOTS } from '../config/app-config'
import type { UserPreferences } from '../types'

const LOCKED_HEADER_SLOTS = ['cinematicTour', 'measureMode'] as const

const LEGACY_KEYS = {
  language: 'solar_system_language',
  audio: 'solar_system_audio_enabled',
  lighting: 'solar_system_realistic_lighting_v1',
} as const

export function normalizeHeaderSlots(slots: readonly unknown[]): {
  slots: string[]
  changed: boolean
} {
  let changed = false
  const validStrings: string[] = []
  for (const item of slots) {
    if (typeof item === 'string' && item.trim().length > 0) {
      validStrings.push(item)
    } else {
      changed = true
    }
  }

  let next = Array.from(new Set(validStrings))
  if (next.length !== validStrings.length) {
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
    const lockedSet = new Set<string>(LOCKED_HEADER_SLOTS)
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

/**
 * Migrates legacy standalone localStorage preference keys into the raw loaded record
 * and deletes the legacy keys once read.
 */
export function migrateLegacyStorageKeys(raw: Record<string, unknown>): boolean {
  let migrated = false
  try {
    const legacyLang = window.localStorage.getItem(LEGACY_KEYS.language)
    if (legacyLang) {
      raw.language = legacyLang
      window.localStorage.removeItem(LEGACY_KEYS.language)
      migrated = true
    }

    const legacyAudio = window.localStorage.getItem(LEGACY_KEYS.audio)
    if (legacyAudio !== null) {
      raw.audioEnabled = legacyAudio === 'true'
      window.localStorage.removeItem(LEGACY_KEYS.audio)
      migrated = true
    }

    const legacyLighting = window.localStorage.getItem(LEGACY_KEYS.lighting)
    if (legacyLighting !== null) {
      if (raw.realisticLighting === undefined) {
        raw.realisticLighting = legacyLighting === 'true'
      }
      window.localStorage.removeItem(LEGACY_KEYS.lighting)
      migrated = true
    }
  } catch {
    // Ignore errors reading legacy keys
  }
  return migrated
}

function isValidPreferenceValue<K extends keyof UserPreferences>(
  key: K,
  value: unknown,
): value is UserPreferences[K] {
  const defaultVal = DEFAULT_PREFERENCES[key]
  if (typeof defaultVal === 'boolean') {
    return typeof value === 'boolean'
  }
  if (typeof defaultVal === 'number') {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
  }
  if (typeof defaultVal === 'string') {
    return typeof value === 'string' && value.trim().length > 0
  }
  return Array.isArray(value)
}

function assignValidatedPreference<K extends keyof UserPreferences>(
  target: UserPreferences,
  key: K,
  value: unknown,
): boolean {
  if (!isValidPreferenceValue(key, value)) {
    return false
  }
  target[key] = value
  return true
}

/**
 * Validates untrusted parsed localStorage JSON against the UserPreferences schema,
 * discarding unknown/invalid fields, normalizing headerSlots, and resetting transient flags.
 */
export function sanitizeLoadedPreferences(raw: Record<string, unknown>): {
  preferences: UserPreferences
  migrated: boolean
} {
  const preferences: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    headerSlots: [...DEFAULT_HEADER_SLOTS],
  }
  let migrated = false
  const allowedKeys = new Set<string>(Object.keys(DEFAULT_PREFERENCES))

  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) {
      migrated = true
      continue
    }

    const value = raw[key]
    if (key === 'headerSlots') {
      if (Array.isArray(value)) {
        const normalized = normalizeHeaderSlots(value)
        preferences.headerSlots = normalized.slots
        if (normalized.changed) {
          migrated = true
        }
      } else {
        migrated = true
      }
      continue
    }

    if (key === 'measureMode') {
      if (value === true) {
        migrated = true
      }
      preferences.measureMode = false
      continue
    }

    if (!assignValidatedPreference(preferences, key as keyof UserPreferences, value)) {
      migrated = true
    }
  }

  return { preferences, migrated }
}
