import { i18n } from '../../../i18n'
import { EventBus } from '../../../store/event-bus'
import type { SvgIconName } from '../../../types'
import { stripLeadingEmoji, svgIcon } from '../../../utils/ui/svg-icons'
import { escapeAttr } from '../../Modal'
import { focusCurrentCameraTarget } from '../../UIManager/UIActionHandlers'
import type { ControlCenterPanelContext, ToggleRowConfig } from './ControlCenterPanelHelpers'
import {
  appendToggleRow,
  CONTROL_CENTER_SPEED_PRESETS,
  createSectionHeading,
  getQuickTargetChipLabel,
} from './ControlCenterPanelHelpers'

const QUICK_TARGETS: ReadonlyArray<{ name: string; icon: SvgIconName; type: string }> = [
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

const SPEED_PRESET_ITEMS: ReadonlyArray<{
  key: string
  labelKey: string
  fallback: string
  speed: number
}> = [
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

// =========================================================================
// TAB 1: TARGET PANEL
// =========================================================================
export function createTargetPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'target')

  const quickGroup = document.createElement('div')
  quickGroup.className = 'ctrl-group'
  quickGroup.appendChild(
    createSectionHeading('controls.sections.quickTargets', 'Quick Focus Targets'),
  )

  const chipsWrap = document.createElement('div')
  chipsWrap.className = 'quick-target-chips'

  for (const t of QUICK_TARGETS) {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = `target-chip-btn ${ctx.uiManager?.cameraTarget === t.name ? 'active' : ''}`
    chip.dataset.targetType = t.type
    const locName = escapeAttr(getQuickTargetChipLabel(t.name, t.type))
    chip.innerHTML = `<span class="chip-icon" aria-hidden="true">${svgIcon(t.icon)}</span> <span class="chip-name">${locName}</span>`
    chip.onclick = () => {
      ctx.uiManager.syncDropdownSelection(t.name, t.type)
      EventBus.emit('select-celestial-body', { name: t.name })
      ctx.updateActiveTargetChips(t.name)
    }
    chipsWrap.appendChild(chip)
    ctx.targetChipButtons.set(t.name, chip)
  }

  quickGroup.appendChild(chipsWrap)
  panel.appendChild(quickGroup)

  const actionsGroup = document.createElement('div')
  actionsGroup.className = 'ctrl-group'

  const actionBtn1 = document.createElement('button')
  actionBtn1.type = 'button'
  actionBtn1.className = 'master-action-btn focus-action-btn'
  const focusLabel = escapeAttr(
    stripLeadingEmoji(i18n.t('controls.sections.focusAlign') || 'Focus & Align Camera'),
  )
  actionBtn1.innerHTML = `<span>${svgIcon('attach-camera')} <span data-i18n-key="controls.sections.focusAlign">${focusLabel}</span></span>`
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
  const surfaceLabel = escapeAttr(
    stripLeadingEmoji(i18n.t('controls.sections.viewSurface') || 'View From Surface'),
  )
  actionBtn2.innerHTML = `<span>${svgIcon('surface-view')} <span data-i18n-key="controls.sections.viewSurface">${surfaceLabel}</span></span>`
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

  const presetTitle = createSectionHeading('controls.speedPreset', 'Speed Presets')
  presetTitle.appendChild(ctx.createInfoButton('speedPresets', 'Speed Presets'))
  presetGroup.appendChild(presetTitle)

  const presetGrid = document.createElement('div')
  presetGrid.className = 'speed-presets-grid'

  for (const p of SPEED_PRESET_ITEMS) {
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
        ctx.sceneManager.onTimeScaleChange?.(p.speed)
        ctx.syncTimePanel()
      }
    }
    presetGrid.appendChild(btn)
    ctx.presetButtons.set(p.key, btn)
  }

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
  group.appendChild(
    createSectionHeading('controls.sections.entitiesTrails', 'Cosmic Entities & Trails'),
  )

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
