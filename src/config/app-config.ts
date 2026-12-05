import type { UserPreferences } from '../types'

export interface AppConfig {
  name: string
  version: string
  storageKey: string
}

export const APP_STORAGE_KEY = 'solar-system-3d'

export const APP_CONFIG: AppConfig = {
  name: 'Solar System 3D',
  version: '1.0.0',
  storageKey: APP_STORAGE_KEY,
}

export const MAX_HEADER_SLOTS = 8

export const DEFAULT_HEADER_SLOTS: readonly string[] = [
  'cinematicTour',
  'measureMode',
  'minimap',
  'snapshot',
  'audio',
  'telemetry',
  'shortcuts',
]

export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = {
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
}

export const PREWARM_WORLD_TEXTURES: readonly string[] = [
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
]
