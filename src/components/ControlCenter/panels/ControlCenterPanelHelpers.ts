import { i18n } from '../../../i18n'
import type { ControlCenterTab, HeaderSlotUIContext } from '../../../types'
import { isFullscreenSupported, isMobileViewport } from '../../../utils/ui/device-capabilities'
import { stripLeadingEmoji } from '../../../utils/ui/svg-icons'
import { HeaderSlotsManager, stripShortcutFromLabel } from '../../Header'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'

export { isFullscreenSupported }

const EARTH_YEAR_SIM_SECONDS = (2 * Math.PI) / 0.5
const DAYS_PER_YEAR = 365.25

export const CONTROL_CENTER_SPEED_PRESETS = {
  realTime: ((1 / 86400) * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR,
  oneHour: ((1 / 24) * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR,
  oneDay: (1.0 * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR,
  oneWeek: (7.0 * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR,
  oneMonth: ((DAYS_PER_YEAR / 12) * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR,
} as const

export const CONTROL_CENTER_DEFAULT_TIME_SCALE = CONTROL_CENTER_SPEED_PRESETS.realTime

export interface ControlCenterPanelContext {
  uiManager: UIManager
  sceneManager: SceneManager
  switches: Map<string, HTMLInputElement>
  presetButtons: Map<string, HTMLElement>
  targetChipButtons: Map<string, HTMLElement>
  camModeButtons: Map<string, HTMLElement>
  configureTabPanel: (panel: HTMLElement, tab: ControlCenterTab) => void
  createInfoButton: (optionId: string, label: string) => HTMLButtonElement
  syncSwitches: () => void
  syncTimePanel: () => void
  updateActiveTargetChips: (targetName: string) => void
  closeDrawer: () => void
  setTourSpeedDisplay: (el: HTMLElement) => void
  setTourSlider: (el: HTMLInputElement) => void
}

export interface ToggleRowConfig {
  prop: string
  infoOptionId?: string
  labelKey: string
  fallback?: string
  iconHtml: string
  kbd?: string
  initial: boolean
  stripShortcut?: boolean
  desktopOnly?: boolean
  onChange: (checked: boolean) => void
}

export function trControlCenter(key: string, fallback: string): string {
  const val = i18n.t(key)
  return val && val !== key ? val : fallback
}

/** Localized label without trailing shortcut hints like "(S)"; kbd badges show those. */
export function cleanControlLabel(key: string, fallback: string): string {
  return stripShortcutFromLabel(stripLeadingEmoji(trControlCenter(key, fallback)))
}

export function formatTourSpeedText(intervalSec: number): string {
  const translated = i18n.t('ui.secPerBody', { sec: String(intervalSec) })
  if (translated && translated !== 'ui.secPerBody') {
    return translated
  }
  return `${intervalSec}s / body`
}

export function setFullscreen(enable: boolean): void {
  if (enable && !document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {})
  } else if (!enable && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {})
  }
}

export function updateHeaderSlots(uiManager: UIManager): void {
  if (uiManager?.headerSlotsContainer) {
    HeaderSlotsManager.updateSlotStates(
      uiManager.headerSlotsContainer,
      uiManager as unknown as HeaderSlotUIContext,
    )
  }
}

export function getQuickTargetChipLabel(canonicalName: string, targetType?: string): string {
  if (canonicalName === 'ISS (International Space Station)' || canonicalName === 'ISS') {
    return trControlCenter('datepicker.milestones.iss.shortName', 'ISS')
  }
  return i18n.getLocalizedName(canonicalName, targetType) || canonicalName
}

export function createSectionHeading(labelKey: string, fallback: string): HTMLHeadingElement {
  const heading = document.createElement('h3')
  heading.className = 'ctrl-group-title'
  const span = document.createElement('span')
  span.dataset.i18nKey = labelKey
  span.textContent = stripLeadingEmoji(i18n.t(labelKey) || fallback)
  heading.appendChild(span)
  return heading
}

export function appendToggleRow(
  group: HTMLElement,
  ctx: ControlCenterPanelContext,
  cfg: ToggleRowConfig,
): HTMLInputElement {
  const row = document.createElement('div')
  row.className = 'ctrl-row-toggle'
  if (cfg.desktopOnly) {
    row.classList.add('desktop-only-control')
    row.hidden = isMobileViewport()
  }

  const inputId = `ctrl-switch-${cfg.prop}`
  const labelWrap = document.createElement('label')
  labelWrap.className = 'toggle-label-wrap'
  labelWrap.htmlFor = inputId

  const icon = document.createElement('span')
  icon.className = 'toggle-icon'
  icon.setAttribute('aria-hidden', 'true')
  icon.innerHTML = cfg.iconHtml
  labelWrap.appendChild(icon)

  const labelText = document.createElement('span')
  labelText.dataset.i18nKey = cfg.labelKey
  const accessibleLabel = cfg.stripShortcut
    ? cleanControlLabel(cfg.labelKey, cfg.fallback || cfg.prop)
    : stripLeadingEmoji(i18n.t(cfg.labelKey) || cfg.fallback || cfg.prop)
  if (cfg.stripShortcut) {
    labelText.dataset.stripShortcut = 'true'
  }
  labelText.textContent = accessibleLabel
  labelWrap.appendChild(labelText)

  if (cfg.kbd) {
    const kbdBadge = document.createElement('kbd')
    kbdBadge.className = 'ctrl-kbd-badge'
    kbdBadge.textContent = cfg.kbd
    labelWrap.appendChild(kbdBadge)
  }

  const infoLabel = cfg.fallback || i18n.t(cfg.labelKey) || cfg.prop
  labelWrap.appendChild(ctx.createInfoButton(cfg.infoOptionId ?? cfg.prop, infoLabel))
  row.appendChild(labelWrap)

  const switchWrap = document.createElement('label')
  switchWrap.className = 'sci-switch'

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.id = inputId
  input.checked = cfg.initial
  input.dataset.labelKey = cfg.labelKey
  input.dataset.fallback = cfg.fallback || cfg.prop
  if (cfg.stripShortcut) {
    input.dataset.stripShortcut = 'true'
  }
  input.setAttribute('aria-label', accessibleLabel)
  input.onchange = () => {
    cfg.onChange(input.checked)
    updateHeaderSlots(ctx.uiManager)
  }
  switchWrap.appendChild(input)

  const slider = document.createElement('span')
  slider.className = 'sci-slider'
  switchWrap.appendChild(slider)

  row.appendChild(switchWrap)
  group.appendChild(row)
  ctx.switches.set(cfg.prop, input)
  return input
}
