import { i18n } from '../i18n'
import type { ResolvedSettingOptionInfo, SettingOptionInfo } from '../types'
import { svgIcon } from '../utils/ui/svg-icons'
import { stripShortcutFromLabel } from './header-slots/slot-helpers'
import { CAMERA_SYSTEM_OPTIONS_INFO } from './settings/camera-system-options'
import { NAV_LAYER_OPTIONS_INFO } from './settings/nav-layer-options'

export type { ResolvedSettingOptionInfo, SettingOptionInfo }

export const SETTING_OPTIONS_INFO: Record<string, SettingOptionInfo> = {
  ...NAV_LAYER_OPTIONS_INFO,
  ...CAMERA_SYSTEM_OPTIONS_INFO,
}

function resolveTranslatedText(key: string | undefined, fallback: string): string {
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
  const title = stripShortcutFromLabel(resolveTranslatedText(raw.titleKey, raw.fallbackTitle))
  const category = resolveTranslatedText(raw.categoryKey, raw.fallbackCategory)
  const summary = resolveTranslatedText(`settingSummaries.${id}`, raw.summary ?? '')

  return {
    id: raw.id,
    icon: svgIcon(raw.iconName, 'obs-svg-icon tooltip-svg-icon'),
    title,
    category,
    kbd: raw.kbd,
    summary,
  }
}
