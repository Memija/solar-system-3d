import { PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotDefinition } from '../../types'
import {
  isFullscreenSupported,
  isKeyboardShortcutsUiSupported,
  isMobileViewport,
} from '../../utils/ui/device-capabilities'
import { svgIcon } from '../../utils/ui/svg-icons'

export const TOOL_HEADER_SLOTS: HeaderSlotDefinition[] = [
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
