export type SettingOptionId =
  | 'celestialNav'
  | 'pauseResume'
  | 'speedPresets'
  | 'timeSpeed'
  | 'jumpToDate'
  | 'ephemeris'
  | 'showOrbits'
  | 'showMoons'
  | 'showConstellations'
  | 'showAsteroids'
  | 'showKuiperBelt'
  | 'showDwarfPlanets'
  | 'showComets'
  | 'showSpacecraft'
  | 'showMeteors'
  | 'showTrails'
  | 'orbitFocus'
  | 'surfaceView'
  | 'freeCamera'
  | 'cinematicTour'
  | 'tourSpeed'
  | 'realisticDistances'
  | 'showHabitableZone'
  | 'showEclipticGrid'
  | 'enableBloom'
  | 'realisticLighting'
  | 'showAxes'
  | 'minimap'
  | 'telemetry'
  | 'measureMode'
  | 'audio'
  | 'fullscreen'
  | 'snapshot'
  | 'shortcuts'

export type SettingSummaryTranslations = Record<SettingOptionId, string>

export interface EphemerisTimeTranslations {
  jdBadge: string
  jdTitle: string
  jdDesc: string
  j2000Badge: string
  j2000Title: string
  j2000Desc: string
}

export interface TelemetryMetricCopyItem {
  title: string
  desc: string
}

export interface TelemetryMetricsTranslations {
  fps: TelemetryMetricCopyItem
  ms: TelemetryMetricCopyItem
  calls: TelemetryMetricCopyItem
  tris: TelemetryMetricCopyItem
  tex: TelemetryMetricCopyItem
  mem: TelemetryMetricCopyItem
}
