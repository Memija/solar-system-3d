import type { HeaderSlotDefinition } from '../../types'
import { svgIcon } from '../../utils/ui/svg-icons'

export const CAMERA_HEADER_SLOTS: HeaderSlotDefinition[] = [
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
]
