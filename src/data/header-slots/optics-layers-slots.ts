import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotDefinition } from '../../types'
import { svgIcon } from '../../utils/ui/svg-icons'
import { createSceneToggleSlot } from './slot-helpers'

export const OPTICS_HEADER_SLOTS: HeaderSlotDefinition[] = [
  {
    id: 'enableBloom',
    category: 'optics',
    labelKey: 'controls.enableBloom',
    icon: svgIcon('bloom'),
    shortcut: 'B',
    domId: 'hudSlot_enableBloom',
    getState: (ui) =>
      ui.sceneManager?.bloomPass
        ? ui.sceneManager.bloomPass.enabled
        : PreferencesManager.get('enableBloom'),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleBloom === 'function') {
        ui.sceneManager.toggleBloom()
      } else if (ui.sceneManager?.bloomPass) {
        const next = !ui.sceneManager.bloomPass.enabled
        ui.sceneManager.bloomPass.enabled = next
        PreferencesManager.set('enableBloom', next)
      }
    },
  },
  createSceneToggleSlot({
    id: 'realisticLighting',
    category: 'optics',
    labelKey: 'controls.realisticLighting',
    iconName: 'lighting',
    shortcut: 'L',
    stateKey: 'realisticLighting',
    toggleKey: 'toggleRealisticLighting',
  }),
  createSceneToggleSlot({
    id: 'showEclipticGrid',
    category: 'optics',
    labelKey: 'controls.eclipticGrid',
    iconName: 'grid',
    shortcut: 'G',
    stateKey: 'showEclipticGrid',
    toggleKey: 'toggleEclipticGrid',
  }),
  createSceneToggleSlot({
    id: 'showHabitableZone',
    category: 'optics',
    labelKey: 'controls.habitableZone',
    iconName: 'habitable',
    shortcut: 'Z',
    stateKey: 'showHabitableZone',
    toggleKey: 'toggleHabitableZone',
  }),
  createSceneToggleSlot({
    id: 'showAxes',
    category: 'optics',
    labelKey: 'controls.showAxes',
    iconName: 'axes',
    shortcut: 'X',
    stateKey: 'showAxes',
    toggleKey: 'toggleAxes',
  }),
  {
    id: 'realisticDistances',
    category: 'optics',
    labelKey: 'controls.realisticScale',
    icon: svgIcon('scale'),
    shortcut: 'R',
    domId: 'hudSlot_realisticDistances',
    getState: (ui) => Boolean(ui.sceneManager?.realisticDistances),
    action: (ui) => {
      if (typeof ui.setRealisticDistances === 'function') {
        ui.setRealisticDistances(!ui.sceneManager?.realisticDistances)
      } else if (typeof ui.sceneManager?.toggleRealisticDistances === 'function') {
        const next = !ui.sceneManager.realisticDistances
        ui.sceneManager.toggleRealisticDistances(next)
        if (next) {
          ui.modal?.show?.({
            titleKey: 'popups.trueScaleTitle',
            descKey: 'popups.trueScaleDesc',
            name: i18n.t('popups.trueScaleTitle'),
            description: i18n.t('popups.trueScaleDesc'),
          })
        } else if (
          ui.modal?.isOpen &&
          (ui.modal.isShowingPopup?.('popups.trueScaleTitle') ||
            (ui.modal.titleElement &&
              ui.modal.titleElement.textContent === i18n.t('popups.trueScaleTitle')))
        ) {
          ui.modal.hide?.()
        }
      }
    },
  },
]

export const LAYER_HEADER_SLOTS: HeaderSlotDefinition[] = [
  createSceneToggleSlot({
    id: 'showOrbits',
    category: 'layers',
    labelKey: 'controls.showOrbits',
    iconName: 'orbits',
    shortcut: 'O',
    stateKey: 'showOrbits',
    toggleKey: 'toggleOrbits',
  }),
  createSceneToggleSlot({
    id: 'showMoons',
    category: 'layers',
    labelKey: 'controls.showMoons',
    iconName: 'moons',
    shortcut: 'N',
    stateKey: 'showMoons',
    toggleKey: 'toggleMoons',
  }),
  {
    id: 'constellations',
    category: 'layers',
    labelKey: 'controls.showConstellations',
    icon: svgIcon('constellations'),
    shortcut: 'C',
    domId: 'hudSlot_constellations',
    getState: (ui) =>
      ui.sceneManager?.showConstellations ??
      ui.sceneManager?.constellationManager?.isVisible ??
      true,
    action: (ui) => {
      const cur =
        ui.sceneManager?.showConstellations ??
        ui.sceneManager?.constellationManager?.isVisible ??
        true
      if (typeof ui.sceneManager?.toggleConstellations === 'function') {
        ui.sceneManager.toggleConstellations(!cur)
      } else if (ui.sceneManager?.constellationManager?.toggleVisibility) {
        ui.sceneManager.constellationManager.toggleVisibility(!cur)
      }
    },
  },
  createSceneToggleSlot({
    id: 'showAsteroids',
    category: 'layers',
    labelKey: 'controls.showAsteroids',
    iconName: 'asteroids',
    shortcut: 'E',
    stateKey: 'showAsteroids',
    toggleKey: 'toggleAsteroids',
  }),
  createSceneToggleSlot({
    id: 'showKuiperBelt',
    category: 'layers',
    labelKey: 'controls.showKuiperBelt',
    iconName: 'kuiper',
    shortcut: 'U',
    stateKey: 'showKuiperBelt',
    toggleKey: 'toggleKuiperBelt',
  }),
  createSceneToggleSlot({
    id: 'showDwarfPlanets',
    category: 'layers',
    labelKey: 'controls.showDwarfPlanets',
    iconName: 'dwarf',
    shortcut: 'W',
    stateKey: 'showDwarfPlanets',
    toggleKey: 'toggleDwarfPlanets',
  }),
  createSceneToggleSlot({
    id: 'showComets',
    category: 'layers',
    labelKey: 'controls.showComets',
    iconName: 'comets',
    shortcut: 'Q',
    stateKey: 'showComets',
    toggleKey: 'toggleComets',
  }),
  createSceneToggleSlot({
    id: 'showSpacecraft',
    category: 'layers',
    labelKey: 'controls.showSpacecraft',
    iconName: 'spacecraft',
    shortcut: 'J',
    stateKey: 'showSpacecrafts',
    toggleKey: 'toggleSpacecrafts',
  }),
  {
    id: 'showMeteors',
    category: 'layers',
    labelKey: 'controls.showMeteors',
    icon: svgIcon('meteors'),
    shortcut: 'Y',
    domId: 'hudSlot_showMeteors',
    getState: (ui) => Boolean(ui.sceneManager?.showMeteors),
    action: (ui) => {
      if (typeof ui.setMeteorsVisible === 'function') {
        ui.setMeteorsVisible(!ui.sceneManager?.showMeteors)
      } else if (typeof ui.sceneManager?.toggleMeteors === 'function') {
        ui.sceneManager.toggleMeteors(!ui.sceneManager.showMeteors)
      }
    },
  },
  createSceneToggleSlot({
    id: 'showTrails',
    category: 'layers',
    labelKey: 'controls.showTrails',
    iconName: 'trails',
    shortcut: 'I',
    stateKey: 'showTrails',
    toggleKey: 'toggleTrails',
  }),
]
