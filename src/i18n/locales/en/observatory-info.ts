import type { TranslationSchema } from '../../types'

export const enObservatoryInfo: Pick<
  TranslationSchema,
  'settingSummaries' | 'ephemerisTime' | 'telemetryMetrics'
> = {
  settingSummaries: {
    celestialNav:
      'Target, track, and align the camera to planets, moons, and spacecraft with JPL ephemerides.',
    pauseResume:
      'Freezes simulation time across the solar system to inspect exact planetary alignments.',
    speedPresets: 'Calibrated time-warp presets from 1:1 real-time up to 1 month per second.',
    timeSpeed: 'Adjust forward simulation speed smoothly in fine 0.005 day/s increments.',
    jumpToDate:
      'Calculate authentic planetary coordinates for any historical or future date across millennia.',
    ephemeris:
      'A reference table of calculated celestial coordinates used to determine exact positions of the Sun, Moon, planets, comets, and spacecraft at any historical or future date.',
    showOrbits: 'Toggles elliptical Keplerian orbital trajectory paths for all celestial bodies.',
    showMoons:
      'Displays 3D models and orbital positions for natural satellites orbiting host worlds.',
    showConstellations:
      'Displays classical celestial constellations and stellar asterism lines on the night sky sphere.',
    showAsteroids: 'Renders the main asteroid belt between Mars and Jupiter with Kirkwood gaps.',
    showKuiperBelt:
      'Visualizes the outer disc of icy bodies, dwarf planets, and comets extending past Neptune.',
    showDwarfPlanets: 'Toggles dwarf planets including Ceres, Pluto, Eris, Haumea, and Makemake.',
    showComets: 'Renders periodic comets with dynamic solar-wind ion and dust tails.',
    showSpacecraft:
      'Visualizes historic explorer trajectories including Voyager 1, Cassini, and New Horizons.',
    showMeteors:
      "Renders atmospheric shooting star radiants streaking across Earth's upper atmosphere.",
    showTrails:
      'Draws dynamic velocity trails behind moving worlds highlighting orbital speed differentials.',
    orbitFocus:
      'Locks camera tracking onto the target body while allowing full 3D orbital inspection.',
    surfaceView:
      'Places the observer on the equator of the target world looking outward at the horizon.',
    freeCamera: 'Detaches the camera for unconstrained six-degrees-of-freedom flight across space.',
    cinematicTour:
      'Automated cinematic tour visiting solar system highlights sequentially with smooth flybys.',
    tourSpeed:
      'Adjusts the dwell duration spent orbiting each celestial body during the grand tour.',
    realisticDistances:
      'Switches between artistic viewable spacing and true 1:1 astronomical physical scale.',
    showHabitableZone:
      'Visualizes the circumstellar Goldilocks zone where liquid water can exist on planets.',
    showEclipticGrid:
      "Displays the fundamental reference plane defined by Earth's orbital plane around the Sun.",
    enableBloom: 'Toggles HDR atmospheric glow, solar flare radiance, and emissive surface bloom.',
    realisticLighting:
      'Simulates true inverse-square solar radiation falloff with realistic planetary shadows.',
    showAxes:
      'Overlays 3D Cartesian coordinate axes (X: Red, Y: Green, Z: Blue) centered on the Sun.',
    minimap:
      'Toggles the top-down tactical radar display in the lower-right corner showing nearby bodies.',
    telemetry:
      'Displays real-time graphics performance metrics including FPS (Frames Per Second), draw calls, and GPU (Graphics Processing Unit) load.',
    measureMode:
      'Measures real-time astronomical distances in AU and million km between any two selected celestial bodies.',
    audio:
      'Procedural deep-space ambience and interface cues. Space itself is silent; this is an artistic sonification.',
    fullscreen: 'Expands the observatory to fill the entire screen for an immersive view.',
    snapshot: 'Captures the current view as an image file.',
    shortcuts: 'Lists every keyboard shortcut available in the observatory.',
  },
  ephemerisTime: {
    jdBadge: 'JD',
    jdTitle: 'Julian Date (JD)',
    jdDesc:
      'A continuous count of days elapsed since noon UTC on January 1, 4713 BC, allowing astronomers to compute exact time intervals across millennia without calendar or leap-year irregularities.',
    j2000Badge: 'J2000',
    j2000Title: 'J2000.0 Epoch Offset',
    j2000Desc:
      'The exact number of days before (-) or after (+) January 1, 2000 at 12:00 UTC (JD 2451545.0) — the standard NASA JPL reference baseline used to propagate all planetary orbits.',
  },
  telemetryMetrics: {
    fps: {
      title: 'Frames Per Second',
      desc: 'Images rendered per second (≥50 smooth, 30–49 moderate, <30 heavy load).',
    },
    ms: {
      title: 'Frame Time',
      desc: 'Milliseconds needed to compute and draw one frame (16.6 ms equals 60 FPS).',
    },
    calls: {
      title: 'Draw Calls',
      desc: 'WebGL render batches sent from the processor to the graphics card each frame.',
    },
    tris: {
      title: '3D Triangles',
      desc: 'Total polygon triangles forming planets, moons, rings, and spacecraft.',
    },
    tex: {
      title: '3D Textures',
      desc: 'Active surface, cloud, ring, and starfield maps loaded in graphics memory.',
    },
    mem: {
      title: 'Memory Usage',
      desc: 'Current browser memory allocated for orbital mechanics and simulation state.',
    },
  },
}
