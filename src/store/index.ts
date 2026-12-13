export {
  EventBus,
  type EventHandler,
  type SelectCelestialBodyPayload,
  type SolarSystemEventMap,
  type SolarSystemEventType,
} from './event-bus'
export {
  APP_STORAGE_KEY,
  DEFAULT_HEADER_SLOTS,
  DEFAULT_PREFERENCES,
  MAX_HEADER_SLOTS,
  type PreferenceChangeListener,
  type PreferenceKey,
  PreferencesManager,
  PreferencesManagerClass,
  type UserPreferences,
} from './preferences-manager'
export {
  migrateLegacyStorageKeys,
  normalizeHeaderSlots,
  sanitizeLoadedPreferences,
} from './preferences-sanitizer'
