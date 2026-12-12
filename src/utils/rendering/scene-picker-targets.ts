import type * as THREE from 'three'

import type {
  CelestialBodyData,
  CelestialModalData,
  CometData,
  MoonData,
  SpacecraftData,
} from '../../types'

export type PickKind = 'planet' | 'moon' | 'comet' | 'spacecraft' | 'star' | 'constellation'

export interface PickEntry {
  kind: PickKind
  name: string
  data: CelestialModalData
  object: THREE.Object3D | null
}

export interface PickableMoon {
  data: MoonData
  mesh: THREE.Object3D
  orbitGroup?: THREE.Object3D
  labelSprite?: THREE.Sprite | null
}

export interface PickablePlanet {
  data: CelestialBodyData
  mesh: THREE.Object3D
  cloudMesh?: THREE.Object3D | null
  orbitGroup?: THREE.Object3D
  labelSprite?: THREE.Sprite | null
  ringMeshes?: THREE.Object3D[]
  moons?: PickableMoon[]
}

export interface PickableComet {
  data: CometData
  mesh?: THREE.Object3D
}

export interface PickableSpacecraft {
  data: SpacecraftData
  mesh: THREE.Object3D
  baseGroup?: THREE.Object3D
  markerSprite?: THREE.Sprite | null
}

export interface ScenePickerSceneContext {
  camera?: THREE.Camera
  planets?: PickablePlanet[]
  comets?: PickableComet[]
  spacecrafts?: PickableSpacecraft[]
  starMeshes?: THREE.Object3D[]
  constellationManager?: {
    isVisible?: boolean
    getInteractableObjects?: () => THREE.Object3D[]
  } | null
  showDwarfPlanets?: boolean
  showMoons?: boolean
  showComets?: boolean
  showSpacecrafts?: boolean
  showConstellations?: boolean
  measureMode?: boolean
  tourMode?: boolean
  setMeasureTarget?: (name: string) => void
  focusOnConstellation?: (name: string) => void
  focusOnStar?: (star: THREE.Object3D) => void
}

export type RegisterPickTarget = (
  obj: THREE.Object3D | null | undefined,
  kind: PickKind,
  name: string,
  data: CelestialModalData,
  rootObj: THREE.Object3D | null,
) => void

function collectMoonTargets(moons: PickableMoon[] | undefined, register: RegisterPickTarget): void {
  for (const moon of moons ?? []) {
    if (!moon || moon.orbitGroup?.visible === false) {
      continue
    }
    register(moon.mesh, 'moon', moon.data.name, moon.data, moon.mesh)
    register(moon.labelSprite, 'moon', moon.data.name, moon.data, moon.mesh)
  }
}

function collectPlanetTargets(sm: ScenePickerSceneContext, register: RegisterPickTarget): void {
  for (const planet of sm.planets ?? []) {
    if (!planet || planet.orbitGroup?.visible === false) {
      continue
    }
    if (planet.data.isDwarfPlanet && sm.showDwarfPlanets === false) {
      continue
    }

    const planetKind: PickKind = planet.data.name === 'Sun' ? 'star' : 'planet'
    const { name } = planet.data
    register(planet.mesh, planetKind, name, planet.data, planet.mesh)
    register(planet.cloudMesh, planetKind, name, planet.data, planet.mesh)
    register(planet.labelSprite, planetKind, name, planet.data, planet.mesh)
    for (const ring of planet.ringMeshes ?? []) {
      register(ring, planetKind, name, planet.data, planet.mesh)
    }
    if (sm.showMoons !== false) {
      collectMoonTargets(planet.moons, register)
    }
  }
}

function collectMinorBodyTargets(sm: ScenePickerSceneContext, register: RegisterPickTarget): void {
  if (sm.showComets !== false) {
    for (const comet of sm.comets ?? []) {
      if (comet?.mesh) {
        register(comet.mesh, 'comet', comet.data.name, comet.data, comet.mesh)
      }
    }
  }

  if (sm.showSpacecrafts !== false) {
    for (const sc of sm.spacecrafts ?? []) {
      if (!sc || sc.baseGroup?.visible === false) {
        continue
      }
      register(sc.mesh, 'spacecraft', sc.data.name, sc.data, sc.mesh)
      register(sc.markerSprite, 'spacecraft', sc.data.name, sc.data, sc.mesh)
    }
  }
}

function collectSkyTargets(sm: ScenePickerSceneContext, register: RegisterPickTarget): void {
  for (const starMesh of sm.starMeshes ?? []) {
    const userData = starMesh?.userData as CelestialModalData | undefined
    if (starMesh && userData?.name) {
      register(starMesh, 'star', userData.name, userData, starMesh)
    }
  }

  const constellationsVisible = sm.showConstellations ?? sm.constellationManager?.isVisible ?? true
  if (!constellationsVisible || !sm.constellationManager) {
    return
  }
  const interactables = sm.constellationManager.getInteractableObjects?.() ?? []
  for (const cObj of interactables) {
    const userData = cObj?.userData as CelestialModalData | undefined
    if (cObj && userData?.name) {
      register(cObj, 'constellation', userData.name, userData, cObj)
    }
  }
}

export function collectScenePickTargets(
  sm: ScenePickerSceneContext,
  register: RegisterPickTarget,
): void {
  collectPlanetTargets(sm, register)
  collectMinorBodyTargets(sm, register)
  collectSkyTargets(sm, register)
}
