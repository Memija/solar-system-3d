import { i18n } from '../../i18n'
import type { CelestialModalData } from '../../types'
import { stripLeadingEmoji } from '../../utils/ui'
import type { SceneManager } from '../Scene/SceneManager'
import { updateTargetPillDisplay } from './UIHeaderBuilder'
import { findCelestialDataByName } from './UIModalFactory'

export interface UISelectionControllerHost {
  sceneManager: SceneManager
  cameraTarget: string
  selectedBody: CelestialModalData | null
  ignoreNextBodyChange: boolean
  targetPill: HTMLElement | null
  controlCenter: { updateActiveTargetChips: (name: string) => void } | null
  setTourMode: (enabled: boolean, detachOnExit?: boolean) => void
  updateMeasureHud: () => void
  hideInfo: () => void
  showModal: (data: CelestialModalData) => void
  focusOrSurfaceTarget: (targetName: string) => void
  syncSwitchesAndSlots: () => void
  syncSimDateAfterFocus: (nextSimDate: Date) => void
}

function toModalData(userData: Record<string, unknown> | undefined): CelestialModalData | null {
  if (userData && typeof userData.name === 'string') {
    return userData as unknown as CelestialModalData
  }
  return null
}

function collectBodyOptions(
  sm: SceneManager,
  selectedType: string,
): Array<{ val: string; text: string }> {
  const options: Array<{ val: string; text: string }> = []
  if (selectedType === 'Star') {
    if (sm.planets.find((p) => p.data.name === 'Sun')) {
      options.push({ val: 'Sun', text: i18n.getBodyName('Sun') })
    }
    sm.starMeshes.forEach((mesh) => {
      const starName = mesh.userData?.name
      if (typeof starName === 'string' && starName) {
        options.push({ val: starName, text: i18n.getStarName(starName) })
      }
    })
  } else if (selectedType === 'Planet') {
    sm.planets.forEach((planet) => {
      if (planet.data.name !== 'Sun') {
        options.push({ val: planet.data.name, text: i18n.getBodyName(planet.data.name) })
      }
    })
  } else if (selectedType === 'Moon') {
    sm.planets.forEach((planet) => {
      planet.moons?.forEach((moon) => {
        const moonName = i18n.getBodyName(moon.data.name)
        const planetName = i18n.getBodyName(planet.data.name)
        options.push({
          val: moon.data.name,
          text: `${moonName} ${i18n.t('ui.orbiting', { planet: planetName })}`,
        })
      })
    })
  } else if (selectedType === 'Constellation') {
    sm.constellationManager?.constellationMeshes.forEach((group) => {
      const name = group.userData?.name
      if (typeof name === 'string' && name) {
        options.push({ val: name, text: i18n.getConstellationName(name) })
      }
    })
  } else if (selectedType === 'Comet') {
    sm.comets.forEach((comet) => {
      options.push({ val: comet.data.name, text: i18n.getCometName(comet.data.name) })
    })
  } else if (selectedType === 'Spacecraft') {
    sm.spacecrafts.forEach((sc) => {
      options.push({ val: sc.data.name, text: i18n.getSpacecraftName(sc.data.name) })
    })
  }
  return options
}

/**
 * Manages the header Type & Body celestial navigation dropdowns, reselect-mirror
 * interaction handling, target focusing, surface view preservation, and initial body selection.
 */
export class UISelectionController {
  private readonly host: UISelectionControllerHost
  public readonly typeSelect: HTMLSelectElement
  public readonly bodySelect: HTMLSelectElement

  private reselectArmedOpen: boolean = false
  private handledByPointerDown: boolean = false
  private lastHandledInTickValue: string | null = null

  constructor(host: UISelectionControllerHost) {
    this.host = host

    const typeSelect = document.createElement('select')
    typeSelect.id = 'typeSelect'
    typeSelect.className = 'obs-header-select obs-type-select'
    typeSelect.title = i18n.t('controls.sections.celestialNav') || 'Celestial Navigation'
    typeSelect.setAttribute('aria-label', typeSelect.title)
    this.typeSelect = typeSelect

    const bodySelect = document.createElement('select')
    bodySelect.id = 'bodySelect'
    bodySelect.className = 'obs-header-select obs-body-select'
    bodySelect.title = i18n.t('ui.targetPillTitle') || 'Focused Celestial Object'
    bodySelect.setAttribute('aria-label', bodySelect.title)
    this.bodySelect = bodySelect

    this.populateTypeOptions()
    typeSelect.value = 'Planet'
    this.updateBodyOptions()

    if (Array.from(bodySelect.options).some((opt) => opt.value === host.cameraTarget)) {
      bodySelect.value = host.cameraTarget
    }

    this.bindSelectEvents()
  }

  public populateTypeOptions(): void {
    const currentVal = this.typeSelect.value || 'Planet'
    this.typeSelect.innerHTML = ''
    const categories = [
      { value: 'Star', label: i18n.t('categories.star') },
      { value: 'Planet', label: i18n.t('categories.planet') },
      { value: 'Moon', label: i18n.t('categories.moon') },
      { value: 'Constellation', label: i18n.t('categories.constellation') },
      { value: 'Comet', label: i18n.t('categories.comet') },
      { value: 'Spacecraft', label: i18n.t('categories.spacecraft') },
    ]
    categories.forEach((entry) => {
      const option = document.createElement('option')
      option.value = entry.value
      option.textContent = stripLeadingEmoji(entry.label)
      this.typeSelect.appendChild(option)
    })
    this.typeSelect.value = currentVal
  }

  private cleanupBodyReselectMirror(): void {
    this.reselectArmedOpen = false
    const mirror = this.bodySelect.querySelector<HTMLOptionElement>('option[data-reselect-mirror]')
    if (!mirror) {
      return
    }
    const selectedOpt = this.bodySelect.options[this.bodySelect.selectedIndex]
    const targetVal = selectedOpt ? selectedOpt.value : mirror.value
    mirror.remove()
    const match = Array.from(this.bodySelect.options).find((o) => o.value === targetVal)
    if (match) {
      this.bodySelect.selectedIndex = match.index
    }
  }

  private armBodyReselectMirror(): void {
    if (this.bodySelect.querySelector('option[data-reselect-mirror]')) {
      if (this.reselectArmedOpen) {
        this.cleanupBodyReselectMirror()
      }
      return
    }
    const cur = this.bodySelect.options[this.bodySelect.selectedIndex]
    if (!cur) {
      return
    }
    const mirror = document.createElement('option')
    mirror.value = cur.value
    mirror.textContent = cur.textContent
    mirror.hidden = true
    mirror.style.display = 'none'
    mirror.setAttribute('data-reselect-mirror', 'true')
    cur.after(mirror)
    this.bodySelect.selectedIndex = mirror.index
    this.reselectArmedOpen = false
  }

  public updateBodyOptions(): void {
    this.cleanupBodyReselectMirror()
    const currentVal = this.bodySelect.value
    this.bodySelect.innerHTML = ''
    const selectedType = this.typeSelect.value || 'Planet'

    for (const { val, text } of collectBodyOptions(this.host.sceneManager, selectedType)) {
      const option = document.createElement('option')
      option.value = val
      option.textContent = text
      option.addEventListener('click', () => {
        this.cleanupBodyReselectMirror()
        this.bodySelect.value = val
        this.triggerBodySelection(true)
      })
      this.bodySelect.appendChild(option)
    }

    if (currentVal && Array.from(this.bodySelect.options).some((opt) => opt.value === currentVal)) {
      this.bodySelect.value = currentVal
    }
  }

  private bindSelectEvents(): void {
    this.typeSelect.addEventListener('change', () => {
      this.updateBodyOptions()
      if (this.bodySelect.options.length > 0) {
        this.bodySelect.selectedIndex = 0
        this.bodySelect.dispatchEvent(new Event('change'))
      }
    })

    this.bodySelect.addEventListener('pointerdown', () => {
      this.handledByPointerDown = true
      this.armBodyReselectMirror()
    })
    this.bodySelect.addEventListener('mousedown', () => {
      if (!this.handledByPointerDown) {
        this.armBodyReselectMirror()
      }
    })
    this.bodySelect.addEventListener('mouseup', () => {
      this.handledByPointerDown = false
    })
    this.bodySelect.addEventListener('click', (event: MouseEvent) => {
      this.handledByPointerDown = false
      if (event.detail === 0) {
        this.cleanupBodyReselectMirror()
        this.triggerBodySelection(true)
      } else if (this.bodySelect.querySelector('option[data-reselect-mirror]')) {
        this.reselectArmedOpen = true
      }
    })
    this.bodySelect.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.cleanupBodyReselectMirror()
      } else if (event.key === 'Enter') {
        this.cleanupBodyReselectMirror()
        this.triggerBodySelection(true)
      }
    })
    this.bodySelect.addEventListener('blur', () => {
      this.handledByPointerDown = false
      this.cleanupBodyReselectMirror()
    })
    this.bodySelect.addEventListener('change', () => {
      this.triggerBodySelection(false)
    })
  }

  private triggerBodySelection(fromFallback: boolean = false): void {
    this.cleanupBodyReselectMirror()
    if (this.host.ignoreNextBodyChange) {
      return
    }

    const selectedName = this.bodySelect.value
    if (!selectedName || (fromFallback && this.lastHandledInTickValue === selectedName)) {
      return
    }
    this.lastHandledInTickValue = selectedName
    queueMicrotask(() => {
      this.lastHandledInTickValue = null
    })

    this.host.cameraTarget = selectedName
    const selectedType = this.typeSelect.value
    const sm = this.host.sceneManager

    if (sm.tourMode) {
      this.host.setTourMode(false, false)
    }
    if (sm.measureMode && typeof sm.setMeasureTarget === 'function') {
      sm.setMeasureTarget(selectedName)
      this.host.updateMeasureHud()
      return
    }

    this.host.hideInfo()
    updateTargetPillDisplay(this.host.targetPill, selectedName, selectedType)
    this.host.controlCenter?.updateActiveTargetChips(selectedName)

    if (selectedType === 'Star') {
      this.handleStarSelection(selectedName)
    } else if (selectedType === 'Constellation') {
      this.handleConstellationSelection(selectedName)
    } else {
      const foundData = findCelestialDataByName(sm, selectedName)
      this.host.focusOrSurfaceTarget(selectedName)
      if (foundData) {
        this.host.showModal(foundData)
      }
    }
  }

  private handleStarSelection(selectedName: string): void {
    const sm = this.host.sceneManager
    if (selectedName === 'Sun') {
      const sun = sm.planets.find((p) => p.data.name === 'Sun')
      if (sun) {
        this.host.showModal(sun.data)
      }
      this.host.focusOrSurfaceTarget('Sun')
      return
    }
    const star = sm.starMeshes.find((m) => m.userData?.name === selectedName)
    const starData = toModalData(star?.userData)
    if (starData) {
      this.host.showModal(starData)
    }
    if (star) {
      sm.focusOnStar(star)
    }
    this.host.syncSwitchesAndSlots()
  }

  private handleConstellationSelection(selectedName: string): void {
    const sm = this.host.sceneManager
    const center = sm.constellationManager?.getConstellationCenter(selectedName)
    if (center) {
      const group = sm.constellationManager?.constellationMeshes.find(
        (g) => g.userData?.name === selectedName,
      )
      const data = toModalData(group?.userData)
      if (data) {
        this.host.showModal(data)
      }
    }
    sm.focusOnConstellation(selectedName)
    this.host.syncSwitchesAndSlots()
  }

  private resolveTargetType(targetName: string, explicitType?: string): string {
    if (explicitType) {
      return explicitType
    }
    const sm = this.host.sceneManager
    if (targetName === 'Sun' || sm.starMeshes.some((m) => m.userData?.name === targetName)) {
      return 'Star'
    }
    if (sm.planets.find((p) => p.data.name === targetName)) {
      return 'Planet'
    }
    if (sm.planets.some((p) => p.moons.find((m) => m.data.name === targetName))) {
      return 'Moon'
    }
    if (sm.constellationManager?.constellationMeshes.some((g) => g.userData?.name === targetName)) {
      return 'Constellation'
    }
    if (sm.comets.find((c) => c.data.name === targetName)) {
      return 'Comet'
    }
    if (sm.spacecrafts.find((s) => s.data.name === targetName)) {
      return 'Spacecraft'
    }
    return 'Planet'
  }

  public syncDropdownSelection(targetName: string, targetType?: string): void {
    this.host.cameraTarget = targetName
    const typeSelect =
      (document.getElementById('typeSelect') as HTMLSelectElement | null) ?? this.typeSelect
    const bodySelect =
      (document.getElementById('bodySelect') as HTMLSelectElement | null) ?? this.bodySelect
    const determinedType = this.resolveTargetType(targetName, targetType)

    if (typeSelect && bodySelect) {
      this.host.ignoreNextBodyChange = true
      try {
        bodySelect.querySelector('option[data-reselect-mirror]')?.remove()
        if (typeSelect.value !== determinedType) {
          typeSelect.value = determinedType
          typeSelect.dispatchEvent(new Event('change'))
        }
        bodySelect.value = targetName
      } finally {
        this.host.ignoreNextBodyChange = false
      }
    }

    updateTargetPillDisplay(this.host.targetPill, targetName, determinedType)
    this.host.controlCenter?.updateActiveTargetChips(targetName)
  }

  public selectInitialBody(targetName: string = 'Earth', openModal: boolean = false): boolean {
    const planet = this.host.sceneManager?.planets?.find((p) => p.data?.name === targetName)
    if (!planet) {
      return false
    }

    this.host.cameraTarget = targetName
    this.host.selectedBody = planet.data
    this.syncDropdownSelection(targetName, 'Planet')
    if (typeof this.host.sceneManager.focusOnBody === 'function') {
      this.host.sceneManager.focusOnBody(targetName, false)
    }
    if (openModal && planet.data) {
      this.host.showModal(planet.data)
    }
    this.host.syncSwitchesAndSlots()
    return true
  }

  public focusOrSurfaceTarget(targetName: string): void {
    if (!targetName) {
      return
    }
    this.host.cameraTarget = targetName
    const sm = this.host.sceneManager
    const prevSimMs = sm?.simDate?.getTime()

    if (sm?.surfaceViewBody) {
      let surfaceSuccess = false
      if (typeof sm.setSurfaceView === 'function') {
        const res = sm.setSurfaceView(targetName)
        surfaceSuccess = res === true || (res === undefined && Boolean(sm.surfaceViewBody))
      }
      if (!surfaceSuccess && typeof sm?.focusOnBody === 'function') {
        sm.focusOnBody(targetName)
      }
    } else if (typeof sm?.focusOnBody === 'function') {
      sm.focusOnBody(targetName)
    }

    const nextSimDate = sm?.simDate
    if (nextSimDate && prevSimMs !== undefined && nextSimDate.getTime() !== prevSimMs) {
      this.host.syncSimDateAfterFocus(nextSimDate)
    }

    this.host.syncSwitchesAndSlots()
  }

  public updateTranslations(): void {
    this.typeSelect.title = i18n.t('controls.sections.celestialNav') || 'Celestial Navigation'
    this.typeSelect.setAttribute('aria-label', this.typeSelect.title)

    this.bodySelect.title = i18n.t('ui.targetPillTitle') || 'Focused Celestial Object'
    this.bodySelect.setAttribute('aria-label', this.bodySelect.title)

    this.populateTypeOptions()
    this.updateBodyOptions()
  }
}
