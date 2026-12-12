import * as THREE from 'three'

import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import type { CelestialModalData, HeaderSlotUIContext } from '../../types'
import type { PickEntry, PickKind, ScenePickerSceneContext } from './scene-picker-targets'
import { collectScenePickTargets } from './scene-picker-targets'

export type { ScenePickerSceneContext }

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

  private applyPickedSelection(sm: ScenePickerSceneContext, matched: PickEntry): void {
    const ui = this.ui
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

  public pick(clientX: number, clientY: number): void {
    const sm = this.ui.sceneManager
    if (!sm?.camera) {
      return
    }

    const width = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1024
    const height = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 768

    this.mouse.x = (clientX / width) * 2 - 1
    this.mouse.y = -(clientY / height) * 2 + 1
    this.raycaster.setFromCamera(this.mouse, sm.camera)

    this.targets.length = 0
    collectScenePickTargets(sm, (obj, kind, name, data, rootObj) =>
      this.registerTarget(obj, kind, name, data, rootObj),
    )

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
    this.applyPickedSelection(sm, matched)
  }
}
