import { i18n, isSupportedLanguage } from '../i18n'
import type { SupportedLanguage } from '../i18n/types'
import type { ResolvedSettingOptionInfo, SettingOptionInfo } from '../types'
import { svgIcon } from '../utils/ui/svg-icons'
import { stripShortcutFromLabel } from './header-slots/slot-helpers'
import { CAMERA_SYSTEM_OPTIONS_INFO } from './settings/camera-system-options'
import { NAV_LAYER_OPTIONS_INFO } from './settings/nav-layer-options'
import { SETTING_SUMMARIES_BS, SETTING_SUMMARIES_SR } from './settings/summaries-bs-sr'
import {
  SETTING_SUMMARIES_DE,
  SETTING_SUMMARIES_ID,
  SETTING_SUMMARIES_PL,
} from './settings/summaries-de-id-pl'

export type { ResolvedSettingOptionInfo, SettingOptionInfo }

export const SETTING_OPTIONS_INFO: Record<string, SettingOptionInfo> = {
  ...NAV_LAYER_OPTIONS_INFO,
  ...CAMERA_SYSTEM_OPTIONS_INFO,
}

const SETTING_SUMMARIES_EN: Record<string, string> = Object.fromEntries(
  Object.entries(SETTING_OPTIONS_INFO).map(([id, info]) => [id, info.summary]),
)

export const SETTING_SUMMARIES: Record<SupportedLanguage, Record<string, string>> = {
  en: SETTING_SUMMARIES_EN,
  bs: SETTING_SUMMARIES_BS,
  sr: SETTING_SUMMARIES_SR,
  de: SETTING_SUMMARIES_DE,
  id: SETTING_SUMMARIES_ID,
  pl: SETTING_SUMMARIES_PL,
}

function resolveTranslatedLabel(key: string | undefined, fallback: string): string {
  if (!key) {
    return fallback
  }
  const translated = i18n.t(key)
  return translated && translated !== key ? translated : fallback
}

export function getSettingOptionInfo(id: string): ResolvedSettingOptionInfo | undefined {
  if (!Object.prototype.hasOwnProperty.call(SETTING_OPTIONS_INFO, id)) {
    return undefined
  }
  const raw = SETTING_OPTIONS_INFO[id]
  const currentLang: SupportedLanguage = isSupportedLanguage(i18n.currentLanguage)
    ? i18n.currentLanguage
    : 'en'

  const title = stripShortcutFromLabel(resolveTranslatedLabel(raw.titleKey, raw.fallbackTitle))
  const category = resolveTranslatedLabel(raw.categoryKey, raw.fallbackCategory)

  const langSummaries = SETTING_SUMMARIES[currentLang]
  const summary =
    (Object.prototype.hasOwnProperty.call(langSummaries, id) ? langSummaries[id] : undefined) ||
    SETTING_SUMMARIES.en[id] ||
    raw.summary

  return {
    id: raw.id,
    icon: svgIcon(raw.iconName, 'obs-svg-icon tooltip-svg-icon'),
    title,
    category,
    kbd: raw.kbd,
    summary,
  }
}
