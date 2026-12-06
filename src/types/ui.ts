import type * as THREE from 'three'

import type { SupportedLanguage } from '../i18n/types'
import type { LinkData } from './astronomy'

export type SvgIconName =
  | 'attach-camera'
  | 'surface-view'
  | 'free-camera'
  | 'cinematic-tour'
  | 'bloom'
  | 'lighting'
  | 'grid'
  | 'habitable'
  | 'axes'
  | 'scale'
  | 'orbits'
  | 'moons'
  | 'constellations'
  | 'asteroids'
  | 'kuiper'
  | 'dwarf'
  | 'comets'
  | 'spacecraft'
  | 'meteors'
  | 'trails'
  | 'minimap'
  | 'snapshot'
  | 'audio-on'
  | 'audio-off'
  | 'telemetry'
  | 'shortcuts'
  | 'measure'
  | 'fullscreen'
  | 'target'
  | 'time'
  | 'layers'
  | 'camera'
  | 'optics'
  | 'system'
  | 'controls-sliders'
  | 'plus'
  | 'close'
  | 'calendar'
  | 'clock'
  | 'play'
  | 'pause'
  | 'rewind'
  | 'fast-forward'
  | 'globe'
  | 'sun'
  | 'earth'
  | 'planet'
  | 'rocket'
  | 'headphones'
  | 'info'
  | 'lock'
  | 'reset'
  | 'check'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevrons-left'
  | 'chevrons-right'
  | 'chevron-down'

export type ControlCenterTab = 'target' | 'time' | 'layers' | 'camera' | 'optics' | 'system'

export type HeaderSlotCategory = 'camera' | 'optics' | 'layers' | 'tools'

export interface HistoricalSpaceEvent {
  id: 'sputnik1' | 'apollo11' | 'voyager2' | 'voyager1' | 'hubble' | 'cassini' | 'iss' | 'jwst'
  name: string
  date: Date
  target?: string
  impact?: string
  iconName: SvgIconName
  showInCalendar?: boolean
}

export interface CustomDatePickerOptions {
  portalContainer?: HTMLElement
  displayId?: string
  ariaLabel?: string
  ariaLabelKey?: string
  onSnapToLive?: (date: Date) => void
  lazyPopup?: boolean
}

export interface CustomModalData<TModal = unknown> {
  name: string
  description: string
  titleKey?: string
  descKey?: string
  titleIcon?: SvgIconName
  hideAudioGuide?: boolean
  images?: string[]
  imageUrl?: string
  links?: LinkData[]
  onAfterShow?: (modal: TModal) => void
}

export interface ModalOptions {
  enableAudioGuide?: boolean
  autoReRenderOnLanguageChange?: boolean
  onShow?: () => void
  onHide?: () => void
  onSheetStateChange?: () => void
  contentId?: string
  getSimDate?: () => Date | null | undefined
}

export interface LoadingScreenOptions {
  minDisplayDuration?: number
  safetyTimeoutDuration?: number
}

export interface NotFoundPageOptions {
  container?: HTMLElement
  baseUrl?: string
  requestedPath?: string
  initialLanguage?: SupportedLanguage
  onNavigateHome?: (url: string) => void
  onNavigateBack?: () => void
}

export interface SettingOptionInfo {
  id: string
  iconName: SvgIconName
  titleKey: string
  fallbackTitle: string
  categoryKey: string
  fallbackCategory: string
  kbd?: string
  summary: string
}

export interface ResolvedSettingOptionInfo {
  id: string
  icon: string
  title: string
  category: string
  kbd?: string
  summary: string
}

export interface EphemerisTimeDetails {
  jdBadge: string
  jdTitle: string
  jdDesc: string
  j2000Badge: string
  j2000Title: string
  j2000Desc: string
}

export type TelemetryMetricKey = 'fps' | 'ms' | 'calls' | 'tris' | 'tex' | 'mem'

export interface TelemetryMetricDetailItem {
  key: TelemetryMetricKey
  badge: string
  title: string
  desc: string
}

export type TelemetryMetricDetails = Record<TelemetryMetricKey, TelemetryMetricDetailItem>

export interface HeaderSlotUIContext {
  cameraTarget?: string
  sceneManager?: {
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
    constellationManager?: {
      isVisible?: boolean
      constellationMeshes?: THREE.Object3D[]
      toggleVisibility?: (v: boolean) => void
    } | null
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
  audioManager?: {
    getAudioEnabled?: () => boolean
    toggle?: () => boolean
    playTick?: () => void
    playShutter?: () => void
  }
  performanceMonitor?: {
    getVisible?: () => boolean
    toggle?: () => boolean
  }
  minimap?: {
    isVisible?: boolean
  }
  modal?: {
    isOpen?: boolean
    titleElement?: HTMLElement | null
    show?: (data: CustomModalData) => void
    hide?: () => void
    isShowingPopup?: (key: string) => boolean
  }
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
