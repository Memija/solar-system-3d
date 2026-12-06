import { i18n } from '../i18n'
import { PreferencesManager } from '../store/preferences-manager'
import type { HeaderSlotCategory, HeaderSlotDefinition } from '../types'
import {
  isFullscreenSupported,
  isKeyboardShortcutsUiSupported,
  isMobileViewport,
} from '../utils/ui/device-capabilities'
import { svgIcon } from '../utils/ui/svg-icons'

export type { HeaderSlotCategory, HeaderSlotDefinition }

export function stripShortcutFromLabel(label: string): string {
  return label.replace(/\s*\([A-Z0-9?/\s-]+\)\s*$/i, '').trim()
}

export const AVAILABLE_HEADER_SLOTS: HeaderSlotDefinition[] = [
  // CAMERA & PERSPECTIVE
  {
    id: 'attachCamera',
    category: 'camera',
    labelKey: 'controls.attachCamera',
    icon: svgIcon('attach-camera'),
    shortcut: 'A',
    domId: 'hudSlot_attachCamera',
    getState: (ui) =>
      Boolean(
        ui.sceneManager?.focusedBody ||
        ui.sceneManager?.focusedStar ||
        ui.sceneManager?.focusedConstellation,
      ) && !ui.sceneManager?.surfaceViewBody,
    action: (ui) => {
      if (!ui.cameraTarget) {
        return
      }
      if (typeof ui.focusCurrentTarget === 'function') {
        ui.focusCurrentTarget(ui.cameraTarget)
        return
      }
      const target = ui.cameraTarget
      const star = ui.sceneManager?.starMeshes?.find((m) => m.userData?.name === target)
      if (star) {
        ui.sceneManager?.focusOnStar?.(star)
      } else if (
        ui.sceneManager?.constellationManager?.constellationMeshes?.some(
          (g) => g.userData?.name === target,
        )
      ) {
        ui.sceneManager?.focusOnConstellation?.(target)
      } else if (typeof ui.sceneManager?.focusOnBody === 'function') {
        ui.sceneManager.focusOnBody(target)
      }
    },
  },
  {
    id: 'surfaceView',
    category: 'camera',
    labelKey: 'controls.viewFromSurface',
    icon: svgIcon('surface-view'),
    shortcut: 'V',
    domId: 'hudSlot_surfaceView',
    getState: (ui) => Boolean(ui.sceneManager?.surfaceViewBody),
    action: (ui) => {
      if (ui.cameraTarget && typeof ui.sceneManager?.setSurfaceView === 'function') {
        ui.sceneManager.setSurfaceView(ui.cameraTarget)
      }
    },
  },
  {
    id: 'freeCamera',
    category: 'camera',
    labelKey: 'controls.freeCamera',
    icon: svgIcon('free-camera'),
    shortcut: 'D',
    domId: 'hudSlot_freeCamera',
    getState: (ui) =>
      !ui.sceneManager?.focusedBody &&
      !ui.sceneManager?.surfaceViewBody &&
      !ui.sceneManager?.focusedStar &&
      !ui.sceneManager?.focusedConstellation,
    action: (ui) => {
      if (typeof ui.sceneManager?.detachCamera === 'function') {
        ui.sceneManager.detachCamera()
      }
    },
  },
  {
    id: 'cinematicTour',
    category: 'camera',
    labelKey: 'controls.cinematicTour',
    icon: svgIcon('cinematic-tour'),
    shortcut: 'T',
    domId: 'hudSlot_cinematicTour',
    locked: true,
    getState: (ui) => Boolean(ui.sceneManager?.tourMode),
    action: (ui) => {
      if (typeof ui.setTourMode === 'function') {
        ui.setTourMode(!ui.sceneManager?.tourMode)
      } else if (ui.sceneManager) {
        const next = !ui.sceneManager.tourMode
        ui.sceneManager.tourMode = next
        if (next) {
          ui.sceneManager.tourTimer = 0
          const targetName = ui.sceneManager.tourTargets
            ? ui.sceneManager.tourTargets[ui.sceneManager.tourIndex || 0]
            : 'Mercury'
          if (typeof ui.sceneManager.focusOnBody === 'function') {
            ui.sceneManager.focusOnBody(targetName)
          }
        } else if (typeof ui.sceneManager.detachCamera === 'function') {
          ui.sceneManager.detachCamera()
        }
      }
    },
  },

  // OPTICS & PHYSICAL SCALE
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
  {
    id: 'realisticLighting',
    category: 'optics',
    labelKey: 'controls.realisticLighting',
    icon: svgIcon('lighting'),
    shortcut: 'L',
    domId: 'hudSlot_realisticLighting',
    getState: (ui) => Boolean(ui.sceneManager?.realisticLighting),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleRealisticLighting === 'function') {
        ui.sceneManager.toggleRealisticLighting(!ui.sceneManager.realisticLighting)
      }
    },
  },
  {
    id: 'showEclipticGrid',
    category: 'optics',
    labelKey: 'controls.eclipticGrid',
    icon: svgIcon('grid'),
    shortcut: 'G',
    domId: 'hudSlot_showEclipticGrid',
    getState: (ui) => Boolean(ui.sceneManager?.showEclipticGrid),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleEclipticGrid === 'function') {
        ui.sceneManager.toggleEclipticGrid(!ui.sceneManager.showEclipticGrid)
      }
    },
  },
  {
    id: 'showHabitableZone',
    category: 'optics',
    labelKey: 'controls.habitableZone',
    icon: svgIcon('habitable'),
    shortcut: 'Z',
    domId: 'hudSlot_showHabitableZone',
    getState: (ui) => Boolean(ui.sceneManager?.showHabitableZone),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleHabitableZone === 'function') {
        ui.sceneManager.toggleHabitableZone(!ui.sceneManager.showHabitableZone)
      }
    },
  },
  {
    id: 'showAxes',
    category: 'optics',
    labelKey: 'controls.showAxes',
    icon: svgIcon('axes'),
    shortcut: 'X',
    domId: 'hudSlot_showAxes',
    getState: (ui) => Boolean(ui.sceneManager?.showAxes),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleAxes === 'function') {
        ui.sceneManager.toggleAxes(!ui.sceneManager.showAxes)
      }
    },
  },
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

  // CELESTIAL LAYERS
  {
    id: 'showOrbits',
    category: 'layers',
    labelKey: 'controls.showOrbits',
    icon: svgIcon('orbits'),
    shortcut: 'O',
    domId: 'hudSlot_showOrbits',
    getState: (ui) => Boolean(ui.sceneManager?.showOrbits),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleOrbits === 'function') {
        ui.sceneManager.toggleOrbits(!ui.sceneManager.showOrbits)
      }
    },
  },
  {
    id: 'showMoons',
    category: 'layers',
    labelKey: 'controls.showMoons',
    icon: svgIcon('moons'),
    shortcut: 'N',
    domId: 'hudSlot_showMoons',
    getState: (ui) => Boolean(ui.sceneManager?.showMoons),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleMoons === 'function') {
        ui.sceneManager.toggleMoons(!ui.sceneManager.showMoons)
      }
    },
  },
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
  {
    id: 'showAsteroids',
    category: 'layers',
    labelKey: 'controls.showAsteroids',
    icon: svgIcon('asteroids'),
    shortcut: 'E',
    domId: 'hudSlot_showAsteroids',
    getState: (ui) => Boolean(ui.sceneManager?.showAsteroids),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleAsteroids === 'function') {
        ui.sceneManager.toggleAsteroids(!ui.sceneManager.showAsteroids)
      }
    },
  },
  {
    id: 'showKuiperBelt',
    category: 'layers',
    labelKey: 'controls.showKuiperBelt',
    icon: svgIcon('kuiper'),
    shortcut: 'U',
    domId: 'hudSlot_showKuiperBelt',
    getState: (ui) => Boolean(ui.sceneManager?.showKuiperBelt),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleKuiperBelt === 'function') {
        ui.sceneManager.toggleKuiperBelt(!ui.sceneManager.showKuiperBelt)
      }
    },
  },
  {
    id: 'showDwarfPlanets',
    category: 'layers',
    labelKey: 'controls.showDwarfPlanets',
    icon: svgIcon('dwarf'),
    shortcut: 'W',
    domId: 'hudSlot_showDwarfPlanets',
    getState: (ui) => Boolean(ui.sceneManager?.showDwarfPlanets),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleDwarfPlanets === 'function') {
        ui.sceneManager.toggleDwarfPlanets(!ui.sceneManager.showDwarfPlanets)
      }
    },
  },
  {
    id: 'showComets',
    category: 'layers',
    labelKey: 'controls.showComets',
    icon: svgIcon('comets'),
    shortcut: 'Q',
    domId: 'hudSlot_showComets',
    getState: (ui) => Boolean(ui.sceneManager?.showComets),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleComets === 'function') {
        ui.sceneManager.toggleComets(!ui.sceneManager.showComets)
      }
    },
  },
  {
    id: 'showSpacecraft',
    category: 'layers',
    labelKey: 'controls.showSpacecraft',
    icon: svgIcon('spacecraft'),
    shortcut: 'J',
    domId: 'hudSlot_showSpacecraft',
    getState: (ui) => Boolean(ui.sceneManager?.showSpacecrafts),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleSpacecrafts === 'function') {
        ui.sceneManager.toggleSpacecrafts(!ui.sceneManager.showSpacecrafts)
      }
    },
  },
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
  {
    id: 'showTrails',
    category: 'layers',
    labelKey: 'controls.showTrails',
    icon: svgIcon('trails'),
    shortcut: 'I',
    domId: 'hudSlot_showTrails',
    getState: (ui) => Boolean(ui.sceneManager?.showTrails),
    action: (ui) => {
      if (typeof ui.sceneManager?.toggleTrails === 'function') {
        ui.sceneManager.toggleTrails(!ui.sceneManager.showTrails)
      }
    },
  },

  // OBSERVATORY TOOLS & ACTIONS
  {
    id: 'minimap',
    category: 'tools',
    labelKey: 'ui.radarToggle',
    icon: svgIcon('minimap'),
    shortcut: 'M',
    domId: 'hudRadarBtn',
    isSupported: () => !isMobileViewport(),
    getState: (ui) => ui.minimap?.isVisible ?? false,
    action: (ui) => {
      ui.toggleMinimap?.()
    },
  },
  {
    id: 'snapshot',
    category: 'tools',
    labelKey: 'ui.astrophotography',
    icon: svgIcon('snapshot'),
    shortcut: 'K',
    domId: 'hudSnapshotBtn',
    playsOwnSound: true,
    action: (ui) => {
      ui.audioManager?.playShutter?.()
      ui.sceneManager?.captureScreenshot?.(ui.cameraTarget)
    },
  },
  {
    id: 'audio',
    category: 'tools',
    labelKey: 'ui.audioAmbience',
    icon: (ui) => svgIcon(ui.audioManager?.getAudioEnabled?.() ? 'audio-on' : 'audio-off'),
    shortcut: 'S',
    domId: 'hudSoundBtn',
    getState: (ui) => ui.audioManager?.getAudioEnabled?.() ?? false,
    playsOwnSound: true,
    action: (ui) => {
      ui.audioManager?.toggle?.()
    },
  },
  {
    id: 'telemetry',
    category: 'tools',
    labelKey: 'ui.telemetry',
    icon: svgIcon('telemetry'),
    shortcut: 'P',
    domId: 'hudPerfBtn',
    isSupported: () => !isMobileViewport(),
    getState: (ui) => ui.performanceMonitor?.getVisible?.() ?? false,
    action: (ui) => {
      ui.performanceMonitor?.toggle?.()
    },
  },
  {
    id: 'shortcuts',
    category: 'tools',
    labelKey: 'ui.keyboardShortcuts',
    icon: svgIcon('shortcuts'),
    shortcut: '?',
    domId: 'hudHelpBtn',
    isSupported: isKeyboardShortcutsUiSupported,
    getState: (ui) =>
      ('_shortcutsModal' in ui ? ui._shortcutsModal?.isOpen : ui.shortcutsModal?.isOpen) ?? false,
    action: (ui) => {
      ui.toggleShortcutsModal?.()
    },
  },
  {
    id: 'measureMode',
    category: 'tools',
    labelKey: 'controls.measureTool',
    icon: svgIcon('measure'),
    domId: 'hudSlot_measureMode',
    locked: true,
    getState: (ui) =>
      Boolean(ui.sceneManager?.measureMode ?? PreferencesManager.get('measureMode')),
    action: (ui) => {
      const current = Boolean(ui.sceneManager?.measureMode ?? PreferencesManager.get('measureMode'))
      if (typeof ui.sceneManager?.toggleMeasureMode === 'function') {
        ui.sceneManager.toggleMeasureMode(!current)
      } else if (ui.sceneManager) {
        ui.sceneManager.measureMode = !current
        PreferencesManager.set('measureMode', !current)
      }
    },
  },
  {
    id: 'fullscreen',
    category: 'tools',
    labelKey: 'shortcuts.fullscreen',
    icon: svgIcon('fullscreen'),
    shortcut: 'F',
    domId: 'hudSlot_fullscreen',
    isSupported: isFullscreenSupported,
    getState: () => (typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false),
    action: () => {
      if (typeof document === 'undefined') {
        return
      }
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {})
      } else {
        document.exitFullscreen?.().catch(() => {})
      }
    },
  },
]
