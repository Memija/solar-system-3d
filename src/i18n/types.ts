export type SupportedLanguage = 'en' | 'id' | 'bs' | 'de' | 'pl' | 'sr'

export interface LocaleInfo {
  code: SupportedLanguage | string
  label: string
  nativeName: string
  flag: string
  flagFile?: string
}

export interface ItemTranslation {
  name: string
  description: string
  family?: string
}

export interface TranslationSchema {
  ui: {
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
    speedSlowDown?: string
    speedSpeedUp?: string
    utcTime: string
    liveRealTime: string
    controls?: string
    targetPillTitle?: string
    headerSlots?: string
    customizeSlots?: string
    slotsDescription?: string
    slotsActive?: string
    slotsLimitReached?: string
    addSlot?: string
    removeSlot?: string
    resetSlots?: string
    cameraCategory?: string
    opticsCategory?: string
    layersCategory?: string
    toolsCategory?: string
    permanentSlot?: string
    permanentSlotDesc?: string
    overview?: string
    astronomicalScience?: string
    observationTip?: string
    understood?: string
    ephemerisTag?: string
    set?: string
    secPerBody?: string
    perfCalls?: string
    perfTris?: string
    perfTex?: string
    perfMem?: string
    compassN?: string
    compassS?: string
    compassE?: string
    compassW?: string
    webglUnavailableTitle?: string
    webglUnavailableDesc?: string
    liveBadge?: string
    milkyWay?: string
    orbitTelemetry?: string
  }
  categories: {
    star: string
    planet: string
    moon: string
    constellation: string
    comet: string
    spacecraft: string
  }
  controls: {
    drawerTitle?: string
    drawerSubtitle?: string
    tabs?: {
      target: string
      time: string
      layers: string
      camera: string
      optics: string
      system: string
    }
    sections?: {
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
      measureTool?: string
      headerQuickAccess?: string
      customizeHeaderSlots?: string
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
    speedUnits?: {
      minPerSec?: string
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
    showConstellations?: string
    habitableZone: string
    eclipticGrid: string
    enableBloom: string
    realisticLighting: string
    showAxes: string
    attachCamera: string
    viewFromSurface: string
    freeCamera: string
    measureDistance: string
    measureTool?: string
    measureMode?: string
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
  modal: {
    badges: {
      celestialBody: string
      missionDossier: string
      cometTelemetry: string
      constellation: string
      stellarDossier: string
      lunarTelemetry: string
      stellarCore: string
      planetaryDossier: string
    }
    labels: {
      type: string
      radius: string
      distance: string
      period: string
      axialTilt: string
      semiMajorAxis: string
      eccentricity: string
      rightAsc: string
      declination: string
      stars: string
      brightest: string
      area: string
      family: string
      spacecraftType: string
    }
    tooltipTitles: {
      spacecraft: string
      rightAsc: string
      declination: string
      radius: string
      distance: string
      semiMajorAxis: string
      eccentricity: string
      period: string
      axialTilt: string
      stars: string
      brightest: string
      area: string
      family: string
    }
    tooltips: {
      spacecraft: string
      rightAsc: string
      declination: string
      radiusEarth: string
      cometRadius: string
      distSun: string
      distPlanet: string
      orbitSun: string
      orbitPlanet: string
      axialTilt: string
      semiMajorAxis: string
      eccentricity: string
      cometPeriod: string
      constellationStars: string
      brightestStar: string
      constellationArea: string
      constellationFamily: string
    }
    resourcesHeader: string
    noDescription: string
    audioGuide: string
    audioPlaying: string
    audioGuideTitle: string
    audioGuideStop: string
    audioGuideAria: string
    audioGuidePlayingAria: string
    prevImageAria: string
    nextImageAria: string
    periodUnits: {
      year: string
      month: string
      day: string
    }
  }
  shortcuts: {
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
    opticsTitle?: string
    bloom?: string
    lighting?: string
    eclipticGrid?: string
    habitableZone?: string
    axes?: string
    cameraTitle?: string
    attachCamera?: string
    surfaceView?: string
    freeCamera?: string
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
  popups: {
    trueScaleTitle: string
    trueScaleDesc: string
    meteorsTitle: string
    meteorsDesc: string
  }
  datepicker: {
    months: string[]
    weekdays: string[]
    bc: string
    ad: string
    century: string
    decade: string
    year: string
    historicalEvents: string
    calendarTitle: string
    chronometerTitle?: string
    todayShort?: string
    spaceMilestones?: string
    milestones?: Record<string, { name: string; shortName?: string; impact: string }>
    stepUnits?: {
      day: string
      month: string
      year: string
    }
    openCalendarTooltip?: string
    chronometerDateAria?: string
    selectSimDateAria?: string
    calendarDialogAria?: string
    closeCalendarAria?: string
    returnToActiveMonthAria?: string
    returnToActiveDateTitle?: string
    snapToToday?: string
    julianDayAbbrev?: string
    prevDay?: string
    nextDay?: string
    prevMonth?: string
    nextMonth?: string
    selectMonth?: string
    prevYear?: string
    nextYear?: string
    prevDecade?: string
    nextDecade?: string
    prev10Years?: string
    next10Years?: string
    observationYear?: string
    yearInputTooltip?: string
    historicalMilestonesAria?: string
    stepBackwardYear?: string
    stepBackwardMonth?: string
    stepForwardMonth?: string
    stepForwardYear?: string
    scrubTooltips?: {
      minus100y: string
      minus10y: string
      minus1y: string
      minus1d: string
      plus1d: string
      plus1y: string
      plus10y: string
      plus100y: string
    }
    prevMonthDay?: string
    nextMonthDay?: string
    realTimeToday?: string
    yearSelectorAria?: string
    prevRangeAria?: string
    nextRangeAria?: string
    closeYearModalAria?: string
    zoomOutToCenturies?: string
    zoomOutToDecades?: string
    centuryFormat?: string
  }
  loading: {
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

  measurement?: {
    distLabel: string
    unitAU: string
    unitMkm: string
    selectFirstPrompt: string
    selectSecondPrompt: string
    measuredDistancePrompt: string
    clear: string
    close: string
    activate?: string
  }

  journey?: {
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
    missionEndedNotice?: string
    notYetLaunchedNotice?: string
  }

  bodies: Record<string, ItemTranslation>
  spacecraft: Record<string, ItemTranslation>
  comets: Record<string, ItemTranslation>
  constellations: Record<string, ItemTranslation>
  stars: Record<string, ItemTranslation>
}
