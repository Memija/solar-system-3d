import type * as THREE from 'three'

import type { CustomModalData } from './ui'

export type HeaderSlotCategory = 'camera' | 'optics' | 'layers' | 'tools'

export interface HeaderSlotConstellationContext {
  isVisible?: boolean
  constellationMeshes?: THREE.Object3D[]
  toggleVisibility?: (v: boolean) => void
}

export interface HeaderSlotSceneContext {
  focusedBody?: unknown
  surfaceViewBody?: unknown
  focusedStar?: unknown
  focusedConstellation?: unknown
  starMeshes?: THREE.Object3D[]
  tourMode?: boolean
  tourTimer?: number
  tourTargets?: string[]
  tourIndex?: number
  showOrbits?: boolean
  showMoons?: boolean
  showConstellations?: boolean
  showAsteroids?: boolean
  showKuiperBelt?: boolean
  showDwarfPlanets?: boolean
  showComets?: boolean
  showSpacecrafts?: boolean
  showMeteors?: boolean
  showTrails?: boolean
  realisticDistances?: boolean
  showHabitableZone?: boolean
  showEclipticGrid?: boolean
  realisticLighting?: boolean
  showAxes?: boolean
  measureMode?: boolean
  bloomPass?: { enabled: boolean } | null
  constellationManager?: HeaderSlotConstellationContext | null
  focusOnStar?: (star: THREE.Object3D) => void
  focusOnConstellation?: (name: string) => void
  focusOnBody?: (name: string) => void
  setSurfaceView?: (name: string) => void
  detachCamera?: () => void
  toggleBloom?: () => void
  toggleRealisticLighting?: (v: boolean) => void
  toggleRealisticDistances?: (v: boolean) => void
  toggleEclipticGrid?: (v: boolean) => void
  toggleHabitableZone?: (v: boolean) => void
  toggleAxes?: (v: boolean) => void
  toggleOrbits?: (v: boolean) => void
  toggleMoons?: (v: boolean) => void
  toggleConstellations?: (v: boolean) => void
  toggleAsteroids?: (v: boolean) => void
  toggleKuiperBelt?: (v: boolean) => void
  toggleDwarfPlanets?: (v: boolean) => void
  toggleComets?: (v: boolean) => void
  toggleSpacecrafts?: (v: boolean) => void
  toggleMeteors?: (v: boolean) => void
  toggleTrails?: (v: boolean) => void
  toggleMeasureMode?: (v?: boolean) => void
  captureScreenshot?: (target?: string) => void
}

export interface HeaderSlotAudioContext {
  getAudioEnabled?: () => boolean
  toggle?: () => boolean
  playTick?: () => void
  playShutter?: () => void
}

export interface HeaderSlotModalContext {
  isOpen?: boolean
  titleElement?: HTMLElement | null
  show?: (data: CustomModalData) => void
  hide?: () => void
  isShowingPopup?: (key: string) => boolean
}

export interface HeaderSlotUIContext {
  cameraTarget?: string
  sceneManager?: HeaderSlotSceneContext
  audioManager?: HeaderSlotAudioContext
  performanceMonitor?: {
    getVisible?: () => boolean
    toggle?: () => boolean
  }
  minimap?: {
    isVisible?: boolean
  }
  modal?: HeaderSlotModalContext
  /** Lazy backing field checked without triggering the shortcutsModal getter. */
  _shortcutsModal?: { isOpen?: boolean } | null
  shortcutsModal?: { isOpen?: boolean } | null
  controlCenter?: {
    syncSwitches?: () => void
  } | null
  setTourMode?: (active: boolean) => void
  setRealisticDistances?: (active: boolean) => void
  setMeteorsVisible?: (active: boolean) => void
  focusCurrentTarget?: (target?: string) => void
  toggleMinimap?: () => void
  toggleShortcutsModal?: () => void
  updateMeasureHud?: () => void
}

export interface HeaderSlotDefinition {
  id: string
  category: HeaderSlotCategory
  labelKey: string
  icon: string | ((ui: HeaderSlotUIContext) => string)
  shortcut?: string
  domId?: string
  locked?: boolean
  getState?: (ui: HeaderSlotUIContext) => boolean
  /** Action plays its own sound cue, so the generic click tick is skipped. */
  playsOwnSound?: boolean
  /** Returns false when the feature is unavailable on this device (slot is hidden). */
  isSupported?: () => boolean
  action: (ui: HeaderSlotUIContext, btn?: HTMLElement) => void
}
