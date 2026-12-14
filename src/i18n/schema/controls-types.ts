export interface ControlsTranslations {
  drawerTitle: string
  drawerSubtitle: string
  tabs: {
    target: string
    time: string
    layers: string
    camera: string
    optics: string
    system: string
  }
  sections: {
    celestialNav: string
    quickTargets: string
    focusAlign: string
    viewSurface: string
    simulationState: string
    simulationSpeed: string
    entitiesTrails: string
    cameraPerspective: string
    orbitFocus: string
    surfaceView: string
    freeCam: string
    autonomousTour: string
    opticsScale: string
    observatoryInstruments: string
    languageLocalization: string
    captureSnapshot: string
    enableAudio: string
    muteAudio: string
    shortcutsGuide: string
    pauseSimulation: string
    resumeSimulation: string
    measureTool: string
    headerQuickAccess: string
    customizeHeaderSlots: string
  }
  simulationFolder: string
  environmentFolder: string
  cameraFolder: string
  toolsFolder: string
  realisticScale: string
  showMinimap: string
  timeSpeed: string
  speedPreset: string
  speedPresets: {
    realTime: string
    oneHourPerSec: string
    oneDayPerSec: string
    oneWeekPerSec: string
    oneMonthPerSec: string
    paused: string
    custom: string
  }
  speedUnits: {
    minPerSec: string
    hrPerSec: string
    dayPerSec: string
    wkPerSec: string
    moPerSec: string
  }
  pause: string
  resume: string
  showOrbits: string
  showMoons: string
  showAsteroids: string
  showKuiperBelt: string
  showDwarfPlanets: string
  showComets: string
  showSpacecraft: string
  showMeteors: string
  showTrails: string
  showConstellations: string
  habitableZone: string
  eclipticGrid: string
  enableBloom: string
  realisticLighting: string
  showAxes: string
  attachCamera: string
  viewFromSurface: string
  freeCamera: string
  measureDistance: string
  measureTool: string
  measureMode: string
  cinematicTour: string
  tourSpeed: string
  tooltips: {
    pauseResume: string
    speedPreset: string
    timeSpeed: string
    realisticScale: string
    showTrails: string
    habitableZone: string
    eclipticGrid: string
    enableBloom: string
    realisticLighting: string
    showAxes: string
    measureDistance: string
  }
}

export interface MeasurementTranslations {
  distLabel: string
  unitAU: string
  unitMkm: string
  selectFirstPrompt: string
  selectSecondPrompt: string
  measuredDistancePrompt: string
  clear: string
  close: string
  activate: string
}

export interface JourneyTranslations {
  title: string
  play: string
  pause: string
  replay: string
  close: string
  timelineAria: string
  phaseLaunch: string
  phaseTransfer: string
  phaseCruise: string
  phaseOrbit: string
  phaseReturn: string
  phaseInterstellar: string
  phaseArrived: string
  phaseEnded: string
  missionEndedNotice: string
  notYetLaunchedNotice: string
}
