import type * as THREE from 'three'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { PreferencesManager } from '../../../store'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { ConstellationManager } from '../Constellations'
import type { Spacecraft } from '../Spacecraft'
import type { SceneTarget, SpacecraftJourneyState } from './SceneTypes'

export interface LayerControllerHost {
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  constellationManager: ConstellationManager
  bloomPass: UnrealBloomPass
  simDate: Date
  asteroidBelt: THREE.InstancedMesh | null
  kuiperBelt: THREE.InstancedMesh | null
  habitableZoneMesh: THREE.Mesh | null
  eclipticGridMesh: THREE.PolarGridHelper | null
  ambientLight: THREE.AmbientLight
  pointLight: THREE.PointLight
  focusedBody: SceneTarget | null
  spacecraftJourney: SpacecraftJourneyState | null
  showOrbits: boolean
  showMoons: boolean
  showComets: boolean
  showSpacecrafts: boolean
  showMeteors: boolean
  showTrails: boolean
  showAsteroids: boolean
  showKuiperBelt: boolean
  showDwarfPlanets: boolean
  showHabitableZone: boolean
  showEclipticGrid: boolean
  showConstellations: boolean
  realisticLighting: boolean
  realisticDistances: boolean
  realSizeRatio: number
  showAxes: boolean
  markRenderDirty: () => void
  getSimTimePassed: () => number
  syncBelts: (simTimePassed: number, forceMatrix?: boolean) => void
  syncEphemeris: (finalize?: boolean) => void
  applyTraceVisibility: () => void
  refreshAllLODs: () => void
  focusOnBody: (name: string, smooth?: boolean) => void
  updateZoomLimits: () => void
  updateRealisticSizes: () => void
  toggleOrbits: (visible: boolean) => void
  toggleMoons: (visible: boolean) => void
  toggleDwarfPlanets: (visible: boolean) => void
  toggleComets: (visible: boolean) => void
  toggleSpacecrafts: (visible: boolean) => void
  toggleTrails: (visible: boolean) => void
  toggleMeteors: (visible: boolean) => void
  toggleRealisticLighting: (visible: boolean) => void
  toggleRealisticDistances: (visible: boolean) => void
  toggleAxes: (visible: boolean) => void
}

export function applyBootScenePreferences(host: LayerControllerHost): void {
  if (!host.showOrbits) {
    host.toggleOrbits(false)
  }
  if (!host.showMoons) {
    host.toggleMoons(false)
  }
  if (!host.showDwarfPlanets) {
    host.toggleDwarfPlanets(false)
  }
  if (!host.showComets) {
    host.toggleComets(false)
  }
  if (!host.showSpacecrafts) {
    host.toggleSpacecrafts(false)
  }
  if (host.showTrails) {
    host.toggleTrails(true)
  }
  if (host.showMeteors) {
    host.toggleMeteors(true)
  }
  if (host.realisticLighting) {
    host.toggleRealisticLighting(true)
  }
  if (host.realisticDistances) {
    host.toggleRealisticDistances(true)
  }
  if (host.showAxes) {
    host.toggleAxes(true)
  }
}

export function toggleSceneOrbits(host: LayerControllerHost, visible: boolean): void {
  host.showOrbits = visible
  host.markRenderDirty()
  PreferencesManager.set('showOrbits', visible)
  host.applyTraceVisibility()
}

export function toggleSceneComets(host: LayerControllerHost, visible: boolean): void {
  host.showComets = visible
  host.markRenderDirty()
  PreferencesManager.set('showComets', visible)
  const simTimePassed = visible ? host.getSimTimePassed() : 0
  host.comets.forEach((comet) => {
    if (visible) {
      comet.update(0, simTimePassed, 0)
    }
    if (comet.mesh) {
      comet.mesh.visible = visible
    }
    if (comet.orbitLine) {
      comet.orbitLine.visible = visible && host.showOrbits && !host.spacecraftJourney
    }
    if (comet.tailParticles) {
      comet.tailParticles.visible = visible
    }
  })
}

export function toggleSceneMoons(host: LayerControllerHost, visible: boolean): void {
  host.showMoons = visible
  host.markRenderDirty()
  PreferencesManager.set('showMoons', visible)
  host.planets.forEach((planet) => planet.toggleMoons?.(visible))
}

export function toggleSceneMeteors(host: LayerControllerHost, visible: boolean): void {
  host.showMeteors = visible
  host.markRenderDirty()
  PreferencesManager.set('showMeteors', visible)
  host.planets.forEach((planet) => planet.toggleMeteors?.(visible))
}

export function toggleSceneTrails(host: LayerControllerHost, visible: boolean): void {
  host.showTrails = visible
  host.markRenderDirty()
  PreferencesManager.set('showTrails', visible)
  host.applyTraceVisibility()
}

export function toggleSceneSpacecrafts(host: LayerControllerHost, visible: boolean): void {
  host.showSpacecrafts = visible
  host.markRenderDirty()
  PreferencesManager.set('showSpacecraft', visible)
  const simTimePassed = visible ? host.getSimTimePassed() : 0
  host.spacecrafts.forEach((sc) => {
    if (visible) {
      sc.update(0, simTimePassed, host.simDate, 0)
    }
    if (typeof sc.setSpacecraftVisible === 'function') {
      sc.setSpacecraftVisible(visible)
    } else {
      const isLaunched = !sc.baseGroup || sc.baseGroup.visible !== false
      if (sc.mesh) {
        sc.mesh.visible = visible && isLaunched
      }
      if (sc.orbitLine) {
        sc.orbitLine.visible = visible && host.showOrbits && isLaunched
      }
    }
  })
  if (visible) {
    host.refreshAllLODs()
  }
}

export function toggleSceneAsteroids(host: LayerControllerHost, visible: boolean): void {
  host.showAsteroids = visible
  host.markRenderDirty()
  PreferencesManager.set('showAsteroids', visible)
  if (host.asteroidBelt) {
    host.asteroidBelt.visible = visible
    if (visible) {
      host.syncBelts(host.getSimTimePassed(), true)
    }
  }
}

export function toggleSceneKuiperBelt(host: LayerControllerHost, visible: boolean): void {
  host.showKuiperBelt = visible
  host.markRenderDirty()
  PreferencesManager.set('showKuiperBelt', visible)
  if (host.kuiperBelt) {
    host.kuiperBelt.visible = visible
    if (visible) {
      host.syncBelts(host.getSimTimePassed(), true)
    }
  }
}

export function toggleSceneDwarfPlanets(host: LayerControllerHost, visible: boolean): void {
  host.showDwarfPlanets = visible
  host.markRenderDirty()
  PreferencesManager.set('showDwarfPlanets', visible)
  host.planets.forEach((planet) => {
    if (planet.data?.isDwarfPlanet) {
      planet.orbitGroup.visible = visible
    }
  })
  host.applyTraceVisibility()
}

export function toggleSceneConstellations(host: LayerControllerHost, visible?: boolean): boolean {
  const next = host.constellationManager.toggleVisibility(visible)
  host.showConstellations = next
  host.markRenderDirty()
  PreferencesManager.set('showConstellations', next)
  return next
}

export function toggleSceneBloom(host: LayerControllerHost, visible?: boolean): boolean {
  const next =
    visible !== undefined
      ? visible
      : host.bloomPass
        ? !host.bloomPass.enabled
        : !PreferencesManager.get('enableBloom')
  if (host.bloomPass) {
    host.bloomPass.enabled = next
  }
  host.markRenderDirty()
  PreferencesManager.set('enableBloom', next)
  return next
}

export function toggleSceneHabitableZone(host: LayerControllerHost, visible: boolean): void {
  host.showHabitableZone = visible
  host.markRenderDirty()
  PreferencesManager.set('showHabitableZone', visible)
  if (host.habitableZoneMesh) {
    host.habitableZoneMesh.visible = visible
  }
}

export function toggleSceneEclipticGrid(host: LayerControllerHost, visible: boolean): void {
  host.showEclipticGrid = visible
  host.markRenderDirty()
  PreferencesManager.set('showEclipticGrid', visible)
  if (host.eclipticGridMesh) {
    host.eclipticGridMesh.visible = visible
  }
}

export function toggleSceneRealisticLighting(host: LayerControllerHost, visible: boolean): void {
  host.realisticLighting = visible
  host.markRenderDirty()
  PreferencesManager.set('realisticLighting', visible)
  if (host.ambientLight) {
    host.ambientLight.intensity = visible ? 0.04 : 0.16
  }
  if (host.pointLight) {
    host.pointLight.intensity = visible ? 3.45 : 3.1
  }
}

export function toggleSceneAxes(host: LayerControllerHost, visible: boolean): void {
  host.showAxes = visible
  host.markRenderDirty()
  PreferencesManager.set('showAxes', visible)
  host.planets.forEach((planet) => planet.toggleAxes?.(visible))
}

export function toggleSceneRealisticDistances(host: LayerControllerHost, visible: boolean): void {
  host.realisticDistances = visible
  PreferencesManager.set('realisticDistances', visible)
  host.updateRealisticSizes()
}

export function updateRealisticSceneSizes(host: LayerControllerHost): void {
  const sun = host.planets.find((p) => p.data.name === 'Sun')
  if (sun && sun.labelSprite) {
    sun.showLabel = host.realisticDistances
    sun.labelSprite.visible = host.realisticDistances
    if (host.realisticDistances) {
      sun.ensureLabelRendered?.()
    }
  }

  host.planets.forEach((planet) => {
    planet.rebuildOrbit?.(host.realisticDistances, host.realSizeRatio)
    if (planet.labelSprite) {
      planet.showLabel = host.realisticDistances
      planet.labelSprite.visible = host.realisticDistances
      if (host.realisticDistances) {
        planet.ensureLabelRendered?.()
      }
    }
  })

  host.comets.forEach((comet) => {
    comet.rebuildOrbit?.(host.realisticDistances, host.realSizeRatio)
  })

  host.spacecrafts.forEach((sc) => {
    sc.rebuildOrbit?.(host.realisticDistances, host.realSizeRatio)
  })

  host.applyTraceVisibility()

  if (host.pointLight) {
    host.pointLight.shadow.camera.far = host.realisticDistances ? 10000 : 2000
    host.pointLight.shadow.camera.updateProjectionMatrix()
  }

  host.syncEphemeris()

  // Re-frame currently focused body smoothly if scale changed drastically
  if (host.focusedBody && 'data' in host.focusedBody && host.focusedBody.data?.name) {
    host.focusOnBody(host.focusedBody.data.name, false)
  } else {
    host.updateZoomLimits()
  }
}
