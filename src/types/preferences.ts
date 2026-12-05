export interface UserPreferences {
  telemetry: boolean
  measureMode: boolean
  language: string
  audioEnabled: boolean
  minimap: boolean
  showOrbits: boolean
  showMoons: boolean
  showAsteroids: boolean
  showKuiperBelt: boolean
  showDwarfPlanets: boolean
  showComets: boolean
  showSpacecraft: boolean
  showMeteors: boolean
  showTrails: boolean
  showConstellations: boolean
  realisticDistances: boolean
  showHabitableZone: boolean
  showEclipticGrid: boolean
  enableBloom: boolean
  realisticLighting: boolean
  showAxes: boolean
  maxFps: number
  adaptiveResolution: boolean
  headerSlots: string[]
  [key: string]: unknown
}

export type PreferenceChangeListener = <K extends keyof UserPreferences>(
  key: K,
  value: UserPreferences[K],
  preferences: UserPreferences,
) => void
