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
  summary?: string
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
