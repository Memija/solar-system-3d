import { getSettingOptionInfo } from '../../data/setting-options-data'
import { i18n } from '../../i18n'
import type { ControlCenterTab } from '../../types'
import {
  isKeyboardShortcutsUiSupported,
  isMobileViewport,
} from '../../utils/ui/device-capabilities'
import { stripLeadingEmoji } from '../../utils/ui/svg-icons'
import { stripShortcutFromLabel } from '../Header/HeaderSlotsManager'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIManager } from '../UIManager'
import { formatTourSpeedText } from './ControlCenterSystemTabs'
import {
  cleanControlLabel,
  CONTROL_CENTER_DEFAULT_TIME_SCALE,
  CONTROL_CENTER_SPEED_PRESETS,
  getQuickTargetChipLabel,
  updateHeaderSlots,
} from './ControlCenterTabs'

export interface ControlCenterSyncState {
  uiManager: UIManager
  sceneManager: SceneManager
  drawerElement: HTMLElement
  mainTitleEl: HTMLElement | null
  subTitleEl: HTMLElement | null
  closeBtnEl: HTMLElement | null
  tourSpeedDisplay: HTMLElement | null
  tourSliderEl: HTMLInputElement | null
  tabButtons: Map<ControlCenterTab, HTMLElement>
  switches: Map<string, HTMLInputElement>
  presetButtons: Map<string, HTMLElement>
  targetChipButtons: Map<string, HTMLElement>
  camModeButtons: Map<string, HTMLElement>
}

export function getControlCenterTabLabel(tab: ControlCenterTab): string {
  switch (tab) {
    case 'target':
      return stripLeadingEmoji(i18n.t('controls.tabs.target') || 'Target')
    case 'time':
      return stripLeadingEmoji(
        i18n.t('controls.tabs.time') || i18n.t('controls.simulationFolder') || 'Simulation',
      )
    case 'layers':
      return stripLeadingEmoji(i18n.t('controls.tabs.layers') || 'Layers')
    case 'camera':
      return stripLeadingEmoji(
        i18n.t('controls.tabs.camera') || i18n.t('controls.cameraFolder') || 'Camera',
      )
    case 'optics':
      return stripLeadingEmoji(
        i18n.t('controls.tabs.optics') || i18n.t('controls.environmentFolder') || 'Optics',
      )
    case 'system':
      return stripLeadingEmoji(
        i18n.t('controls.tabs.system') || i18n.t('controls.toolsFolder') || 'System',
      )
  }
}

export function syncControlCenterTimePanel(
  sceneManager: SceneManager,
  presetButtons: Map<string, HTMLElement>,
): number {
  const currentSpeed = sceneManager?.timeScale ?? CONTROL_CENTER_DEFAULT_TIME_SCALE
  const isPaused = sceneManager?.timeScale === 0

  const presets = CONTROL_CENTER_SPEED_PRESETS
  let matchedKey = 'custom'
  if (isPaused) {
    matchedKey = 'paused'
  } else if (currentSpeed > 0 && currentSpeed <= presets.realTime * 1.5) {
    matchedKey = 'realTime'
  } else if (Math.abs(currentSpeed - presets.oneHour) < 0.0002) {
    matchedKey = 'oneHour'
  } else if (Math.abs(currentSpeed - presets.oneDay) < 0.002) {
    matchedKey = 'oneDay'
  } else if (Math.abs(currentSpeed - presets.oneWeek) < 0.01) {
    matchedKey = 'oneWeek'
  } else if (Math.abs(currentSpeed - presets.oneMonth) < 0.05) {
    matchedKey = 'oneMonth'
  }

  presetButtons.forEach((btn, key) => {
    btn.classList.toggle('active', key === matchedKey)
  })
  return currentSpeed
}

export function syncControlCenterSwitches(state: ControlCenterSyncState): void {
  const sm = state.sceneManager
  if (!sm) {
    return
  }

  const setChecked = (key: string, val: boolean) => {
    const sw = state.switches.get(key)
    if (sw && sw.checked !== val) {
      sw.checked = val
    }
  }

  setChecked('showOrbits', sm.showOrbits)
  setChecked('showMoons', sm.showMoons)
  setChecked(
    'showConstellations',
    sm.showConstellations ?? sm.constellationManager?.isVisible ?? true,
  )
  setChecked('showAsteroids', sm.showAsteroids)
  setChecked('showKuiperBelt', sm.showKuiperBelt)
  setChecked('showDwarfPlanets', sm.showDwarfPlanets)
  setChecked('showComets', sm.showComets)
  setChecked('showSpacecraft', sm.showSpacecrafts)
  setChecked('showMeteors', sm.showMeteors)
  setChecked('showTrails', sm.showTrails)
  setChecked('showHabitableZone', sm.showHabitableZone)
  setChecked('showEclipticGrid', sm.showEclipticGrid)
  setChecked('enableBloom', sm.bloomPass ? sm.bloomPass.enabled : true)
  setChecked('realisticLighting', sm.realisticLighting)
  setChecked('showAxes', sm.showAxes)
  setChecked('realisticDistances', sm.realisticDistances)
  setChecked('tourMode', sm.tourMode)
  setChecked('minimap', state.uiManager?.minimap?.isVisible || false)
  setChecked('telemetry', state.uiManager?.performanceMonitor?.getVisible() || false)
  setChecked('measureMode', Boolean(sm.measureMode ?? false))
  setChecked('audio', Boolean(state.uiManager?.audioManager?.getAudioEnabled?.()))
  setChecked('fullscreen', typeof document !== 'undefined' && Boolean(document.fullscreenElement))

  const tourInterval = sm.tourInterval || 12
  if (state.tourSliderEl) {
    const sliderVal = String(Math.min(10, Math.max(1, Math.round((22 - tourInterval) / 2))))
    if (state.tourSliderEl.value !== sliderVal) {
      state.tourSliderEl.value = sliderVal
    }
  }
  if (state.tourSpeedDisplay) {
    state.tourSpeedDisplay.textContent = formatTourSpeedText(tourInterval)
  }

  const isSurface = Boolean(sm.surfaceViewBody)
  const isFree =
    !sm.focusedBody && !sm.surfaceViewBody && !sm.focusedStar && !sm.focusedConstellation
  const isOrbit = !isSurface && !isFree

  state.camModeButtons.forEach((btn, key) => {
    const active = key === 'surface' ? isSurface : key === 'detach' ? isFree : isOrbit
    btn.classList.toggle('active', active)
    btn.parentElement?.classList.toggle('active', active)
  })

  const shortcutsBtn = state.drawerElement.querySelector<HTMLButtonElement>('.shortcuts-action-btn')
  if (shortcutsBtn) {
    shortcutsBtn.hidden = !isKeyboardShortcutsUiSupported()
  }

  const hideDesktopOnly = isMobileViewport()
  state.drawerElement.querySelectorAll<HTMLElement>('.desktop-only-control').forEach((row) => {
    row.hidden = hideDesktopOnly
  })

  updateHeaderSlots(state.uiManager)
}

const PRESET_LABEL_MAP: Record<string, string> = {
  realTime: 'controls.speedPresets.realTime',
  oneHour: 'controls.speedPresets.oneHourPerSec',
  oneDay: 'controls.speedPresets.oneDayPerSec',
  oneWeek: 'controls.speedPresets.oneWeekPerSec',
  oneMonth: 'controls.speedPresets.oneMonthPerSec',
}

export function updateControlCenterTranslations(state: ControlCenterSyncState): void {
  const drawerTitle = i18n.t('controls.drawerTitle') || 'Observatory Command'
  state.drawerElement.setAttribute('aria-label', drawerTitle)
  if (state.mainTitleEl) {
    state.mainTitleEl.textContent = drawerTitle
  }
  if (state.subTitleEl) {
    state.subTitleEl.textContent =
      i18n.t('controls.drawerSubtitle') || 'Unified Celestial Simulation Controls'
  }
  if (state.closeBtnEl) {
    state.closeBtnEl.setAttribute('aria-label', i18n.t('ui.close') || 'Close Menu')
  }

  state.tabButtons.forEach((btn, id) => {
    const labelSpan = btn.querySelector('.tab-label')
    const label = getControlCenterTabLabel(id)
    if (labelSpan) {
      labelSpan.textContent = label
    }
    btn.title = label
    btn.setAttribute('aria-label', label)
  })

  state.drawerElement.querySelectorAll<HTMLElement>('[data-i18n-key]').forEach((el) => {
    const key = el.dataset.i18nKey
    if (!key) {
      return
    }
    const text = i18n.t(key)
    if (!text || text === key) {
      return
    }
    if (el.classList.contains('toggle-info-hint')) {
      el.title = stripLeadingEmoji(text)
    } else if (el.dataset.stripShortcut === 'true') {
      el.textContent = stripShortcutFromLabel(stripLeadingEmoji(text))
    } else {
      el.textContent = stripLeadingEmoji(text)
    }
  })

  state.targetChipButtons.forEach((chip, name) => {
    const locName = getQuickTargetChipLabel(name, chip.dataset.targetType)
    const span = chip.querySelector('.chip-name')
    if (span) {
      span.textContent = locName
    }
  })

  state.switches.forEach((input) => {
    const labelKey = input.dataset.labelKey
    if (!labelKey) {
      return
    }
    const fallback = input.dataset.fallback || ''
    const nextLabel =
      input.dataset.stripShortcut === 'true'
        ? cleanControlLabel(labelKey, fallback)
        : stripLeadingEmoji(i18n.t(labelKey) || fallback)
    if (nextLabel) {
      input.setAttribute('aria-label', nextLabel)
    }
  })

  state.presetButtons.forEach((btn, key) => {
    const lk = PRESET_LABEL_MAP[key]
    if (lk) {
      const text = i18n.t(lk)
      if (text) {
        btn.textContent = text
      }
    }
  })

  if (state.tourSliderEl) {
    state.tourSliderEl.setAttribute(
      'aria-label',
      stripLeadingEmoji(i18n.t('controls.tourSpeed') || 'Tour Dwell Duration'),
    )
  }
  if (state.tourSpeedDisplay) {
    const interval = state.sceneManager?.tourInterval || 12
    state.tourSpeedDisplay.textContent = formatTourSpeedText(interval)
  }

  state.drawerElement.querySelectorAll<HTMLButtonElement>('.ctrl-info-btn').forEach((btn) => {
    const optionId = btn.dataset.optionId
    if (!optionId) {
      return
    }
    const info = getSettingOptionInfo(optionId)
    if (info) {
      const infoWord = i18n.t('ui.help') || 'Information'
      btn.setAttribute('aria-label', `${infoWord}: ${info.title}`)
    }
  })
}
