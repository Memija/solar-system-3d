import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import type { ControlCenterTab, HeaderSlotUIContext, SvgIconName } from '../../types'
import { isMobileViewport } from '../../utils/ui/device-capabilities'
import { stripLeadingEmoji, svgIcon } from '../../utils/ui/svg-icons'
import { HeaderSlotsManager, stripShortcutFromLabel } from '../Header/HeaderSlotsManager'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIManager } from '../UIManager'
import { focusCurrentCameraTarget } from '../UIManager/UIActionHandlers'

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
  labelKey: string
  fallback?: string
  iconHtml: string
  kbd?: string
  initial: boolean
  stripShortcut?: boolean
  inputAriaLabel?: boolean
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
  labelWrap.appendChild(ctx.createInfoButton(cfg.prop, infoLabel))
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

// =========================================================================
// TAB 1: TARGET PANEL
// =========================================================================
export function createTargetPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'target')

  const quickGroup = document.createElement('div')
  quickGroup.className = 'ctrl-group'

  const quickTitle = document.createElement('h3')
  quickTitle.className = 'ctrl-group-title'
  quickTitle.innerHTML = `<span data-i18n-key="controls.sections.quickTargets">${i18n.t('controls.sections.quickTargets') || 'Quick Focus Targets'}</span>`
  quickGroup.appendChild(quickTitle)

  const chipsWrap = document.createElement('div')
  chipsWrap.className = 'quick-target-chips'

  const quickTargets: Array<{ name: string; icon: SvgIconName; type: string }> = [
    { name: 'Sun', icon: 'sun', type: 'Star' },
    { name: 'Mercury', icon: 'planet', type: 'Planet' },
    { name: 'Venus', icon: 'planet', type: 'Planet' },
    { name: 'Earth', icon: 'earth', type: 'Planet' },
    { name: 'Moon', icon: 'moons', type: 'Moon' },
    { name: 'Mars', icon: 'planet', type: 'Planet' },
    { name: 'Jupiter', icon: 'planet', type: 'Planet' },
    { name: 'Saturn', icon: 'planet', type: 'Planet' },
    { name: 'Uranus', icon: 'planet', type: 'Planet' },
    { name: 'Neptune', icon: 'planet', type: 'Planet' },
    { name: 'Pluto', icon: 'planet', type: 'Planet' },
    { name: 'ISS (International Space Station)', icon: 'spacecraft', type: 'Spacecraft' },
    { name: 'Voyager 1', icon: 'spacecraft', type: 'Spacecraft' },
  ]

  quickTargets.forEach((t) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = `target-chip-btn ${ctx.uiManager?.cameraTarget === t.name ? 'active' : ''}`
    chip.dataset.targetType = t.type
    const locName = getQuickTargetChipLabel(t.name, t.type)
    chip.innerHTML = `<span class="chip-icon">${svgIcon(t.icon)}</span> <span class="chip-name">${locName}</span>`
    chip.onclick = () => {
      ctx.uiManager.syncDropdownSelection(t.name, t.type)
      EventBus.emit('select-celestial-body', { name: t.name })
      ctx.updateActiveTargetChips(t.name)
    }
    chipsWrap.appendChild(chip)
    ctx.targetChipButtons.set(t.name, chip)
  })

  quickGroup.appendChild(chipsWrap)
  panel.appendChild(quickGroup)

  const actionsGroup = document.createElement('div')
  actionsGroup.className = 'ctrl-group'

  const actionBtn1 = document.createElement('button')
  actionBtn1.type = 'button'
  actionBtn1.className = 'master-action-btn focus-action-btn'
  actionBtn1.innerHTML = `<span>${svgIcon('attach-camera')} <span data-i18n-key="controls.sections.focusAlign">${stripLeadingEmoji(i18n.t('controls.sections.focusAlign') || 'Focus & Align Camera')}</span></span>`
  actionBtn1.onclick = () => {
    if (typeof ctx.uiManager?.focusCurrentTarget === 'function') {
      ctx.uiManager.focusCurrentTarget(ctx.uiManager.cameraTarget)
    } else {
      focusCurrentCameraTarget(ctx.sceneManager, ctx.uiManager.cameraTarget)
      ctx.syncSwitches()
    }
  }
  actionsGroup.appendChild(actionBtn1)

  const actionBtn2 = document.createElement('button')
  actionBtn2.type = 'button'
  actionBtn2.className = 'master-action-btn surface-action-btn'
  actionBtn2.innerHTML = `<span>${svgIcon('surface-view')} <span data-i18n-key="controls.sections.viewSurface">${stripLeadingEmoji(i18n.t('controls.sections.viewSurface') || 'View From Surface')}</span></span>`
  actionBtn2.onclick = () => {
    ctx.sceneManager.setSurfaceView(ctx.uiManager.cameraTarget)
    ctx.syncSwitches()
  }
  actionsGroup.appendChild(actionBtn2)

  panel.appendChild(actionsGroup)
  return panel
}

// =========================================================================
// TAB 2: TIME & SIMULATION PANEL
// =========================================================================
export function createTimePanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'time')

  const presetGroup = document.createElement('div')
  presetGroup.className = 'ctrl-group'

  const presetTitle = document.createElement('h3')
  presetTitle.className = 'ctrl-group-title'
  presetTitle.innerHTML = `<span data-i18n-key="controls.speedPreset">${i18n.t('controls.speedPreset') || 'Speed Presets'}</span>`
  presetTitle.appendChild(ctx.createInfoButton('speedPresets', 'Speed Presets'))
  presetGroup.appendChild(presetTitle)

  const presetGrid = document.createElement('div')
  presetGrid.className = 'speed-presets-grid'

  const presets: Array<{ key: string; labelKey: string; fallback: string; speed: number }> = [
    {
      key: 'realTime',
      labelKey: 'controls.speedPresets.realTime',
      fallback: '1:1 Real',
      speed: CONTROL_CENTER_SPEED_PRESETS.realTime,
    },
    {
      key: 'oneHour',
      labelKey: 'controls.speedPresets.oneHourPerSec',
      fallback: '1 hr / s',
      speed: CONTROL_CENTER_SPEED_PRESETS.oneHour,
    },
    {
      key: 'oneDay',
      labelKey: 'controls.speedPresets.oneDayPerSec',
      fallback: '1 day / s',
      speed: CONTROL_CENTER_SPEED_PRESETS.oneDay,
    },
    {
      key: 'oneWeek',
      labelKey: 'controls.speedPresets.oneWeekPerSec',
      fallback: '1 wk / s',
      speed: CONTROL_CENTER_SPEED_PRESETS.oneWeek,
    },
    {
      key: 'oneMonth',
      labelKey: 'controls.speedPresets.oneMonthPerSec',
      fallback: '1 mo / s',
      speed: CONTROL_CENTER_SPEED_PRESETS.oneMonth,
    },
  ]

  presets.forEach((p) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'preset-btn'
    btn.dataset.presetKey = p.key
    btn.textContent = i18n.t(p.labelKey) || p.fallback
    btn.onclick = () => {
      if (typeof ctx.uiManager?.applyTimeSpeed === 'function') {
        ctx.uiManager.applyTimeSpeed(p.speed)
      } else {
        ctx.sceneManager.timeScale = p.speed
        if (ctx.sceneManager.onTimeScaleChange) {
          ctx.sceneManager.onTimeScaleChange(p.speed)
        }
        ctx.syncTimePanel()
      }
    }
    presetGrid.appendChild(btn)
    ctx.presetButtons.set(p.key, btn)
  })

  presetGroup.appendChild(presetGrid)
  panel.appendChild(presetGroup)
  return panel
}

// =========================================================================
// TAB 3: COSMIC LAYERS PANEL
// =========================================================================
export function createLayersPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'layers')

  const group = document.createElement('div')
  group.className = 'ctrl-group'

  const title = document.createElement('h3')
  title.className = 'ctrl-group-title'
  title.innerHTML = `<span data-i18n-key="controls.sections.entitiesTrails">${i18n.t('controls.sections.entitiesTrails') || 'Cosmic Entities & Trails'}</span>`
  group.appendChild(title)

  const sm = ctx.sceneManager
  const layersConfig: ToggleRowConfig[] = [
    {
      prop: 'showOrbits',
      labelKey: 'controls.showOrbits',
      iconHtml: svgIcon('orbits'),
      kbd: 'O',
      initial: sm.showOrbits ?? true,
      onChange: (v) => sm.toggleOrbits(v),
    },
    {
      prop: 'showMoons',
      labelKey: 'controls.showMoons',
      iconHtml: svgIcon('moons'),
      kbd: 'N',
      initial: sm.showMoons ?? true,
      onChange: (v) => sm.toggleMoons(v),
    },
    {
      prop: 'showConstellations',
      labelKey: 'controls.showConstellations',
      iconHtml: svgIcon('constellations'),
      kbd: 'C',
      initial: sm.showConstellations ?? sm.constellationManager?.isVisible ?? true,
      onChange: (v) => {
        if (typeof sm.toggleConstellations === 'function') {
          sm.toggleConstellations(v)
        } else {
          sm.constellationManager?.toggleVisibility(v)
        }
      },
    },
    {
      prop: 'showAsteroids',
      labelKey: 'controls.showAsteroids',
      iconHtml: svgIcon('asteroids'),
      kbd: 'E',
      initial: sm.showAsteroids ?? true,
      onChange: (v) => sm.toggleAsteroids(v),
    },
    {
      prop: 'showKuiperBelt',
      labelKey: 'controls.showKuiperBelt',
      iconHtml: svgIcon('kuiper'),
      kbd: 'U',
      initial: sm.showKuiperBelt ?? true,
      onChange: (v) => sm.toggleKuiperBelt(v),
    },
    {
      prop: 'showDwarfPlanets',
      labelKey: 'controls.showDwarfPlanets',
      iconHtml: svgIcon('dwarf'),
      kbd: 'W',
      initial: sm.showDwarfPlanets ?? true,
      onChange: (v) => sm.toggleDwarfPlanets(v),
    },
    {
      prop: 'showComets',
      labelKey: 'controls.showComets',
      iconHtml: svgIcon('comets'),
      kbd: 'Q',
      initial: sm.showComets ?? true,
      onChange: (v) => sm.toggleComets(v),
    },
    {
      prop: 'showSpacecraft',
      labelKey: 'controls.showSpacecraft',
      iconHtml: svgIcon('spacecraft'),
      kbd: 'J',
      initial: sm.showSpacecrafts ?? true,
      onChange: (v) => sm.toggleSpacecrafts(v),
    },
    {
      prop: 'showMeteors',
      labelKey: 'controls.showMeteors',
      iconHtml: svgIcon('meteors'),
      kbd: 'Y',
      initial: sm.showMeteors ?? false,
      onChange: (v) => {
        if (typeof ctx.uiManager?.setMeteorsVisible === 'function') {
          ctx.uiManager.setMeteorsVisible(v)
          return
        }
        sm.toggleMeteors(v)
        if (v) {
          sm.focusOnBody?.('Earth')
          ctx.uiManager?.syncDropdownSelection?.('Earth', 'Planet')
          ctx.uiManager?.modal?.show?.({
            titleKey: 'popups.meteorsTitle',
            descKey: 'popups.meteorsDesc',
            name: i18n.t('popups.meteorsTitle'),
            description: i18n.t('popups.meteorsDesc'),
          })
        } else if (
          ctx.uiManager?.modal?.isOpen &&
          (ctx.uiManager.modal.isShowingPopup?.('popups.meteorsTitle') ||
            ctx.uiManager.modal.titleElement?.textContent === i18n.t('popups.meteorsTitle'))
        ) {
          ctx.uiManager.modal.hide()
        }
      },
    },
    {
      prop: 'showTrails',
      labelKey: 'controls.showTrails',
      iconHtml: svgIcon('trails'),
      kbd: 'I',
      initial: sm.showTrails ?? true,
      onChange: (v) => sm.toggleTrails(v),
    },
  ]

  layersConfig.forEach((cfg) => appendToggleRow(group, ctx, cfg))
  panel.appendChild(group)
  return panel
}
