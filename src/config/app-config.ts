import type { UserPreferences } from '../types'

export const APP_STORAGE_KEY = 'solar-system-3d'
export const LEGACY_LANGUAGE_STORAGE_KEY = 'solar_system_language'

export const MAX_HEADER_SLOTS = 8

export const LOCKED_HEADER_SLOTS: readonly string[] = Object.freeze([
  'cinematicTour',
  'measureMode',
])

export const DEFAULT_HEADER_SLOTS: readonly string[] = Object.freeze([
  ...LOCKED_HEADER_SLOTS,
  'minimap',
  'snapshot',
  'audio',
  'telemetry',
  'shortcuts',
])

export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = Object.freeze({
  telemetry: true,
  measureMode: false,
  language: 'en',
  audioEnabled: false,
  minimap: true,
  showOrbits: true,
  showMoons: true,
  showAsteroids: true,
  showKuiperBelt: true,
  showDwarfPlanets: true,
  showComets: true,
  showSpacecraft: true,
  showMeteors: false,
  showTrails: true,
  showConstellations: true,
  realisticDistances: false,
  showHabitableZone: false,
  showEclipticGrid: false,
  enableBloom: true,
  realisticLighting: true,
  showAxes: false,
  maxFps: 0,
  adaptiveResolution: true,
  headerSlots: [...DEFAULT_HEADER_SLOTS],
})
Object.freeze(DEFAULT_PREFERENCES.headerSlots)

export const PREWARM_WORLD_TEXTURES: readonly string[] = Object.freeze([
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
])
