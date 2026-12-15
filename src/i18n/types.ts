import type {
  ControlsTranslations,
  JourneyTranslations,
  MeasurementTranslations,
} from './schema/controls-types'
import type { DatepickerTranslations, MilestoneTranslation } from './schema/datepicker-types'
import type { ModalTranslations } from './schema/modal-types'
import type {
  EphemerisTimeTranslations,
  SettingOptionId,
  SettingSummaryTranslations,
  TelemetryMetricCopyItem,
  TelemetryMetricsTranslations,
} from './schema/observatory-info-types'
import type {
  CategoryTranslations,
  LoadingTranslations,
  PopupsTranslations,
  ShortcutsTranslations,
  UiTranslations,
} from './schema/ui-types'

export type {
  CategoryTranslations,
  ControlsTranslations,
  DatepickerTranslations,
  EphemerisTimeTranslations,
  JourneyTranslations,
  LoadingTranslations,
  MeasurementTranslations,
  MilestoneTranslation,
  ModalTranslations,
  PopupsTranslations,
  SettingOptionId,
  SettingSummaryTranslations,
  ShortcutsTranslations,
  TelemetryMetricCopyItem,
  TelemetryMetricsTranslations,
  UiTranslations,
}

export type SupportedLanguage = 'en' | 'id' | 'bs' | 'de' | 'pl' | 'sr'

export interface LocaleInfo {
  code: SupportedLanguage | string
  label: string
  nativeName: string
  flag: string
  flagFile?: string
}

export interface BuiltInLocaleInfo extends LocaleInfo {
  code: SupportedLanguage
  flagFile: string
}

export interface ItemTranslation {
  name: string
  description: string
  family?: string
}

export type CatalogSection = 'bodies' | 'spacecraft' | 'comets' | 'constellations' | 'stars'

export interface TranslationSchema {
  ui: UiTranslations
  categories: CategoryTranslations
  controls: ControlsTranslations
  modal: ModalTranslations
  shortcuts: ShortcutsTranslations
  popups: PopupsTranslations
  datepicker: DatepickerTranslations
  loading: LoadingTranslations
  measurement: MeasurementTranslations
  journey: JourneyTranslations
  settingSummaries: SettingSummaryTranslations
  ephemerisTime: EphemerisTimeTranslations
  telemetryMetrics: TelemetryMetricsTranslations
  bodies: Record<string, ItemTranslation>
  spacecraft: Record<string, ItemTranslation>
  comets: Record<string, ItemTranslation>
  constellations: Record<string, ItemTranslation>
  stars: Record<string, ItemTranslation>
}
