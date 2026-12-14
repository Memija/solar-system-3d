export interface UiTranslations {
  simDate: string
  radarToggle: string
  controlsToggle: string
  languageToggle: string
  orbiting: string // e.g. "(orbiting {planet})"
  jumpToDate: string // e.g. "Jump to Active Date ({date})"
  close: string
  help: string
  audioAmbience: string
  audioAmbienceAria: string
  telemetry: string
  telemetryAria: string
  keyboardShortcuts: string
  keyboardShortcutsAria: string
  astrophotography: string
  astrophotographyAria: string
  speedPause: string
  speedSlowDown: string
  speedSpeedUp: string
  utcTime: string
  liveRealTime: string
  controls: string
  targetPillTitle: string
  headerSlots: string
  customizeSlots: string
  slotsDescription: string
  slotsActive: string
  slotsLimitReached: string
  addSlot: string
  removeSlot: string
  resetSlots: string
  cameraCategory: string
  opticsCategory: string
  layersCategory: string
  toolsCategory: string
  permanentSlot: string
  permanentSlotDesc: string
  overview: string
  astronomicalScience: string
  observationTip: string
  understood: string
  ephemerisTag: string
  set: string
  secPerBody: string
  perfCalls: string
  perfTris: string
  perfTex: string
  perfMem: string
  compassN: string
  compassS: string
  compassE: string
  compassW: string
  webglUnavailableTitle: string
  webglUnavailableDesc: string
  liveBadge: string
  milkyWay: string
  orbitTelemetry: string
}

export interface CategoryTranslations {
  star: string
  planet: string
  moon: string
  constellation: string
  comet: string
  spacecraft: string
}

export interface ShortcutsTranslations {
  title: string
  navTitle: string
  mercuryToNeptune: string
  pluto: string
  sun: string
  resetView: string
  timeTitle: string
  pauseResume: string
  warpSpeed: string
  cinematicTour: string
  opticsTitle: string
  bloom: string
  lighting: string
  eclipticGrid: string
  habitableZone: string
  axes: string
  cameraTitle: string
  attachCamera: string
  surfaceView: string
  freeCamera: string
  toolsTitle: string
  orbits: string
  minimap: string
  constellations: string
  audio: string
  telemetry: string
  snapshot: string
  fullscreen: string
  help: string
  esc: string
}

export interface PopupsTranslations {
  trueScaleTitle: string
  trueScaleDesc: string
  meteorsTitle: string
  meteorsDesc: string
}

export interface LoadingTranslations {
  boot: string
  subtitle: string
  core: string
  ephemerides: string
  surfaces: string
  controls: string
  acquiring: string
  calibrating: string
  streaming: string
  synchronizing: string
  loaded: string
  ready: string
  standby: string
  connecting: string
  assets: string
  online: string
  tagBoot: string
  tagCalibrating: string
  tagSynthesizing: string
  tagConfiguring: string
}
