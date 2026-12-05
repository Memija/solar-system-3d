import * as THREE from 'three'

import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import type {
  CelestialBodyData,
  CelestialModalData,
  CometData,
  HeaderSlotUIContext,
  MoonData,
  SpacecraftData,
} from '../../types'

type PickKind = 'planet' | 'moon' | 'comet' | 'spacecraft' | 'star' | 'constellation'

interface PickEntry {
  kind: PickKind
  name: string
  data: CelestialModalData
  object: THREE.Object3D | null
}

interface PickableMoon {
  data: MoonData
  mesh: THREE.Object3D
  orbitGroup?: THREE.Object3D
  labelSprite?: THREE.Sprite | null
}

interface PickablePlanet {
  data: CelestialBodyData
  mesh: THREE.Object3D
  cloudMesh?: THREE.Object3D | null
  orbitGroup?: THREE.Object3D
  labelSprite?: THREE.Sprite | null
  ringMeshes?: THREE.Object3D[]
  moons?: PickableMoon[]
}

interface PickableComet {
  data: CometData
  mesh?: THREE.Object3D
}

interface PickableSpacecraft {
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

export interface ScenePickerUIContext extends HeaderSlotUIContext {
  sceneManager?: HeaderSlotUIContext['sceneManager'] & ScenePickerSceneContext
  headerSlotsContainer?: HTMLElement | null
  selectedBody: CelestialModalData | null
  updateMeasureHud: () => void
  syncDropdownSelection: (name: string, type: string) => void
  focusOrSurfaceTarget: (name: string) => void
  showModal: (data: CelestialModalData) => void
}

/**
 * ScenePicker
 * Performs normalized 3D raycasting against planets, moons, rings, labels,
 * comets, spacecraft, major catalog stars, and constellations, routing hits
 * either to active Measure Mode or to camera focus & dossier inspection.
 */
export class ScenePicker {
  private readonly ui: ScenePickerUIContext
  public readonly raycaster: THREE.Raycaster
  public readonly mouse: THREE.Vector2
  private readonly targets: THREE.Object3D[] = []
  private readonly entryByObj = new WeakMap<THREE.Object3D, PickEntry>()

  private static readonly DROPDOWN_TYPE_MAP: Record<PickKind, string> = {
    planet: 'Planet',
    moon: 'Moon',
    comet: 'Comet',
    spacecraft: 'Spacecraft',
    star: 'Star',
    constellation: 'Constellation',
  }

  constructor(ui: ScenePickerUIContext) {
    this.ui = ui
    this.raycaster = new THREE.Raycaster()
    this.mouse = new THREE.Vector2()
  }

  private registerTarget(
    obj: THREE.Object3D | null | undefined,
    kind: PickKind,
    name: string,
    data: CelestialModalData,
    rootObj: THREE.Object3D | null,
  ): void {
    if (!obj || obj.visible === false) {
      return
    }
    this.targets.push(obj)
    let entry = this.entryByObj.get(obj)
    if (!entry || entry.name !== name || entry.data !== data) {
      entry = { kind, name, data, object: rootObj }
      this.entryByObj.set(obj, entry)
    }
  }

  private collectPlanetTargets(sm: ScenePickerSceneContext): void {
    for (const planet of sm.planets ?? []) {
      if (!planet) {
        continue
      }
      if (planet.data.isDwarfPlanet && sm.showDwarfPlanets === false) {
        continue
      }
      if (planet.orbitGroup && planet.orbitGroup.visible === false) {
        continue
      }

      const planetKind: PickKind = planet.data.name === 'Sun' ? 'star' : 'planet'
      const pName = planet.data.name
      const pData = planet.data
      const pMesh = planet.mesh

      this.registerTarget(pMesh, planetKind, pName, pData, pMesh)
      this.registerTarget(planet.cloudMesh, planetKind, pName, pData, pMesh)
      if (planet.labelSprite?.visible) {
        this.registerTarget(planet.labelSprite, planetKind, pName, pData, pMesh)
      }
      for (const ring of planet.ringMeshes ?? []) {
        this.registerTarget(ring, planetKind, pName, pData, pMesh)
      }

      if (sm.showMoons !== false) {
        this.collectMoonTargets(planet.moons)
      }
    }
  }

  private collectMoonTargets(moons?: PickableMoon[]): void {
    for (const moon of moons ?? []) {
      if (!moon || (moon.orbitGroup && moon.orbitGroup.visible === false)) {
        continue
      }
      const mName = moon.data.name
      const mData = moon.data
      const mMesh = moon.mesh
      this.registerTarget(mMesh, 'moon', mName, mData, mMesh)
      if (moon.labelSprite?.visible) {
        this.registerTarget(moon.labelSprite, 'moon', mName, mData, mMesh)
      }
    }
  }

  private collectMinorBodyTargets(sm: ScenePickerSceneContext): void {
    if (sm.showComets !== false) {
      for (const comet of sm.comets ?? []) {
        if (!comet?.mesh || comet.mesh.visible === false) {
          continue
        }
        this.registerTarget(comet.mesh, 'comet', comet.data.name, comet.data, comet.mesh)
      }
    }

    if (sm.showSpacecrafts !== false) {
      for (const sc of sm.spacecrafts ?? []) {
        if (!sc || sc.baseGroup?.visible === false) {
          continue
        }
        if (sc.mesh && sc.mesh.visible !== false) {
          this.registerTarget(sc.mesh, 'spacecraft', sc.data.name, sc.data, sc.mesh)
        }
        if (sc.markerSprite && sc.markerSprite.visible !== false) {
          this.registerTarget(sc.markerSprite, 'spacecraft', sc.data.name, sc.data, sc.mesh)
        }
      }
    }
  }

  private collectSkyTargets(sm: ScenePickerSceneContext): void {
    for (const starMesh of sm.starMeshes ?? []) {
      const userData = starMesh?.userData as CelestialModalData | undefined
      if (!starMesh || starMesh.visible === false || !userData?.name) {
        continue
      }
      this.registerTarget(starMesh, 'star', userData.name, userData, starMesh)
    }

    const constellationsVisible =
      sm.showConstellations ?? sm.constellationManager?.isVisible ?? true
    if (!constellationsVisible || !sm.constellationManager) {
      return
    }
    const interactables =
      typeof sm.constellationManager.getInteractableObjects === 'function'
        ? sm.constellationManager.getInteractableObjects()
        : []
    for (const cObj of interactables) {
      const userData = cObj?.userData as CelestialModalData | undefined
      if (!cObj || cObj.visible === false || !userData?.name) {
        continue
      }
      this.registerTarget(cObj, 'constellation', userData.name, userData, cObj)
    }
  }

  private resolveMatchedEntry(intersects: THREE.Intersection[]): PickEntry | undefined {
    for (const hit of intersects) {
      let curr: THREE.Object3D | null = hit.object
      while (curr) {
        const found = this.entryByObj.get(curr)
        if (found) {
          return found
        }
        curr = curr.parent
      }
    }
    return undefined
  }

  private handleMeasurePick(sm: ScenePickerSceneContext, matched: PickEntry): void {
    const isSolarSystemBody =
      matched.name === 'Sun' ||
      matched.kind === 'planet' ||
      matched.kind === 'moon' ||
      matched.kind === 'comet' ||
      matched.kind === 'spacecraft'

    if (isSolarSystemBody && typeof sm.setMeasureTarget === 'function') {
      sm.setMeasureTarget(matched.name)
      this.ui.audioManager?.playTick?.()
      this.ui.updateMeasureHud()
    }
  }

  public pick(clientX: number, clientY: number): void {
    const ui = this.ui
    const sm = ui.sceneManager
    if (!sm?.camera) {
      return
    }

    const width = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1024
    const height = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 768

    this.mouse.x = (clientX / width) * 2 - 1
    this.mouse.y = -(clientY / height) * 2 + 1
    this.raycaster.setFromCamera(this.mouse, sm.camera)

    this.targets.length = 0
    this.collectPlanetTargets(sm)
    this.collectMinorBodyTargets(sm)
    this.collectSkyTargets(sm)

    if (this.targets.length === 0) {
      return
    }

    const intersects = this.raycaster.intersectObjects(this.targets, true)
    if (!intersects || intersects.length === 0) {
      return
    }

    const matched = this.resolveMatchedEntry(intersects)
    if (!matched) {
      return
    }

    if (sm.measureMode) {
      this.handleMeasurePick(sm, matched)
      return
    }

    if (sm.tourMode) {
      sm.tourMode = false
      ui.controlCenter?.syncSwitches?.()
      if (ui.headerSlotsContainer) {
        HeaderSlotsManager.updateSlotStates(ui.headerSlotsContainer, ui)
      }
    }

    ui.selectedBody = matched.data
    ui.audioManager?.playTick?.()
    ui.syncDropdownSelection(matched.name, ScenePicker.DROPDOWN_TYPE_MAP[matched.kind])

    if (matched.kind === 'constellation') {
      sm.focusOnConstellation?.(matched.name)
    } else if (matched.kind === 'star' && matched.name !== 'Sun' && matched.object) {
      sm.focusOnStar?.(matched.object)
    } else {
      ui.focusOrSurfaceTarget(matched.name)
    }

    ui.showModal(matched.data)
  }
}
