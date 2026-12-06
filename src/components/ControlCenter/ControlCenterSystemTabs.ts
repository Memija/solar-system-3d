import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import type { SvgIconName } from '../../types'
import {
  isFullscreenSupported,
  isKeyboardShortcutsUiSupported,
} from '../../utils/ui/device-capabilities'
import { stripLeadingEmoji, svgIcon } from '../../utils/ui/svg-icons'
import { focusCurrentCameraTarget } from '../UIManager/UIActionHandlers'
import type { ControlCenterPanelContext, ToggleRowConfig } from './ControlCenterTabs'
import { appendToggleRow, cleanControlLabel, updateHeaderSlots } from './ControlCenterTabs'

export { isFullscreenSupported }

interface AudioControllerLike {
  setEnabled?: (enabled: boolean) => boolean
  getAudioEnabled?: () => boolean
  toggle?: () => boolean
}

export function formatTourSpeedText(intervalSec: number): string {
  const translated = i18n.t('ui.secPerBody', { sec: String(intervalSec) })
  if (translated && translated !== 'ui.secPerBody') {
    return translated
  }
  return `${intervalSec}s / body`
}

export function setFullscreen(enable: boolean): void {
  if (typeof document === 'undefined') {
    return
  }
  if (enable && !document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {})
  } else if (!enable && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {})
  }
}

function createSystemActionButton(
  optionId: string,
  icon: SvgIconName,
  labelKey: string,
  fallback: string,
  kbd: string,
): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'master-action-btn system-action-btn'
  btn.dataset.optionId = optionId
  btn.innerHTML = `<span>${svgIcon(icon)} <span data-i18n-key="${labelKey}" data-strip-shortcut="true">${cleanControlLabel(labelKey, fallback)}</span></span><kbd class="ctrl-kbd-badge">${kbd}</kbd>`
  return btn
}

// =========================================================================
// TAB 4: CAMERA & OBSERVATORY MODES PANEL
// =========================================================================
export function createCameraPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'camera')

  const modesGroup = document.createElement('div')
  modesGroup.className = 'ctrl-group'

  const modesTitle = document.createElement('h3')
  modesTitle.className = 'ctrl-group-title'
  modesTitle.innerHTML = `<span data-i18n-key="controls.sections.cameraPerspective">${i18n.t('controls.sections.cameraPerspective') || 'Camera Perspective'}</span>`
  modesGroup.appendChild(modesTitle)

  const segmented = document.createElement('div')
  segmented.className = 'camera-modes-segmented'

  const modes: Array<{
    key: string
    optionId: string
    icon: SvgIconName
    labelKey: string
    fallback: string
    kbd: string
    action: () => void
  }> = [
    {
      key: 'orbit',
      optionId: 'orbitFocus',
      icon: 'attach-camera',
      labelKey: 'controls.sections.orbitFocus',
      fallback: 'Orbit Focus',
      kbd: 'A',
      action: () => focusCurrentCameraTarget(ctx.sceneManager, ctx.uiManager.cameraTarget),
    },
    {
      key: 'surface',
      optionId: 'surfaceView',
      icon: 'surface-view',
      labelKey: 'controls.sections.surfaceView',
      fallback: 'Surface View',
      kbd: 'V',
      action: () => ctx.sceneManager.setSurfaceView(ctx.uiManager.cameraTarget),
    },
    {
      key: 'detach',
      optionId: 'freeCamera',
      icon: 'free-camera',
      labelKey: 'controls.sections.freeCam',
      fallback: 'Free Camera',
      kbd: 'D',
      action: () => ctx.sceneManager.detachCamera(),
    },
  ]

  modes.forEach((m) => {
    const itemWrap = document.createElement('div')
    itemWrap.className = `cam-mode-item ${m.key === 'orbit' ? 'active' : ''}`
    itemWrap.dataset.modeItem = m.key

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = `cam-mode-btn ${m.key === 'orbit' ? 'active' : ''}`
    btn.dataset.modeKey = m.key
    btn.innerHTML = `${svgIcon(m.icon)} <span data-i18n-key="${m.labelKey}">${stripLeadingEmoji(i18n.t(m.labelKey) || m.fallback)}</span> <kbd class="ctrl-kbd-badge">${m.kbd}</kbd>`
    btn.onclick = () => {
      m.action()
      ctx.syncSwitches()
    }

    itemWrap.appendChild(btn)
    itemWrap.appendChild(ctx.createInfoButton(m.optionId, m.fallback))
    segmented.appendChild(itemWrap)
    ctx.camModeButtons.set(m.key, btn)
  })

  modesGroup.appendChild(segmented)
  panel.appendChild(modesGroup)

  // Cinematic Tour Section
  const tourGroup = document.createElement('div')
  tourGroup.className = 'ctrl-group'

  const tourTitle = document.createElement('h3')
  tourTitle.className = 'ctrl-group-title'
  tourTitle.innerHTML = `<span data-i18n-key="controls.cinematicTour">${stripLeadingEmoji(i18n.t('controls.cinematicTour') || 'Cinematic Grand Tour')}</span>`
  tourGroup.appendChild(tourTitle)

  const tourRow = document.createElement('div')
  tourRow.className = 'ctrl-row-toggle'

  const tourInputId = 'ctrl-switch-tourMode'
  const tourLabelText = stripLeadingEmoji(
    i18n.t('controls.sections.autonomousTour') || 'Autonomous Grand Tour',
  )
  const tourLabel = document.createElement('label')
  tourLabel.className = 'toggle-label-wrap'
  tourLabel.htmlFor = tourInputId
  tourLabel.innerHTML = `<span class="toggle-icon">${svgIcon('cinematic-tour')}</span><span data-i18n-key="controls.sections.autonomousTour">${tourLabelText}</span><kbd class="ctrl-kbd-badge">T</kbd>`
  tourLabel.appendChild(ctx.createInfoButton('cinematicTour', 'Autonomous Grand Tour'))
  tourRow.appendChild(tourLabel)

  const tourSwitch = document.createElement('label')
  tourSwitch.className = 'sci-switch'

  const tourInput = document.createElement('input')
  tourInput.type = 'checkbox'
  tourInput.id = tourInputId
  tourInput.dataset.labelKey = 'controls.sections.autonomousTour'
  tourInput.dataset.fallback = 'Autonomous Grand Tour'
  tourInput.setAttribute('aria-label', tourLabelText)
  tourInput.checked = ctx.sceneManager.tourMode
  tourInput.onchange = () => {
    const val = tourInput.checked
    if (typeof ctx.uiManager?.setTourMode === 'function') {
      ctx.uiManager.setTourMode(val)
    } else {
      ctx.sceneManager.tourMode = val
      if (val) {
        ctx.sceneManager.tourTimer = 0
        const targetName = ctx.sceneManager.tourTargets[ctx.sceneManager.tourIndex]
        ctx.sceneManager.focusOnBody(targetName)
        EventBus.emit('tour-focus', targetName)
      } else {
        ctx.sceneManager.detachCamera()
      }
      updateHeaderSlots(ctx.uiManager)
    }
  }
  tourSwitch.appendChild(tourInput)
  const tourSliderSpan = document.createElement('span')
  tourSliderSpan.className = 'sci-slider'
  tourSwitch.appendChild(tourSliderSpan)
  tourRow.appendChild(tourSwitch)
  tourGroup.appendChild(tourRow)
  ctx.switches.set('tourMode', tourInput)

  // Tour Speed Slider
  const tourSpeedHeader = document.createElement('div')
  tourSpeedHeader.className = 'speed-slider-label-row'
  tourSpeedHeader.innerHTML = `<span class="slider-sublabel">${svgIcon('time')} <span data-i18n-key="controls.tourSpeed">${stripLeadingEmoji(i18n.t('controls.tourSpeed') || 'Tour Dwell Duration')}</span></span>`
  tourSpeedHeader.appendChild(ctx.createInfoButton('tourSpeed', 'Tour Dwell Duration'))
  tourGroup.appendChild(tourSpeedHeader)

  const tourSpeedWrap = document.createElement('div')
  tourSpeedWrap.className = 'speed-slider-wrap'

  const tourSpeedVal = document.createElement('span')
  tourSpeedVal.className = 'speed-val-display'
  const initialInterval = ctx.sceneManager.tourInterval || 12
  tourSpeedVal.textContent = formatTourSpeedText(initialInterval)
  ctx.setTourSpeedDisplay(tourSpeedVal)

  const tourSlider = document.createElement('input')
  tourSlider.type = 'range'
  tourSlider.min = '1'
  tourSlider.max = '10'
  tourSlider.step = '1'
  tourSlider.value = String(Math.min(10, Math.max(1, Math.round((22 - initialInterval) / 2))))
  tourSlider.setAttribute(
    'aria-label',
    stripLeadingEmoji(i18n.t('controls.tourSpeed') || 'Tour Dwell Duration'),
  )
  tourSlider.oninput = () => {
    const speed = parseInt(tourSlider.value, 10)
    ctx.sceneManager.tourInterval = 22 - speed * 2
    tourSpeedVal.textContent = formatTourSpeedText(ctx.sceneManager.tourInterval)
  }
  ctx.setTourSlider(tourSlider)

  tourSpeedWrap.appendChild(tourSlider)
  tourSpeedWrap.appendChild(tourSpeedVal)
  tourGroup.appendChild(tourSpeedWrap)
  panel.appendChild(tourGroup)

  return panel
}

// =========================================================================
// TAB 5: OPTICS & ENVIRONMENT PANEL
// =========================================================================
export function createOpticsPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'optics')

  const group = document.createElement('div')
  group.className = 'ctrl-group'

  const title = document.createElement('h3')
  title.className = 'ctrl-group-title'
  title.innerHTML = `<span data-i18n-key="controls.sections.opticsScale">${i18n.t('controls.sections.opticsScale') || 'Optics & Physical Scale'}</span>`
  group.appendChild(title)

  const sm = ctx.sceneManager
  const opticsConfig: ToggleRowConfig[] = [
    {
      prop: 'realisticDistances',
      labelKey: 'controls.realisticScale',
      iconHtml: svgIcon('scale'),
      kbd: 'R',
      initial: sm.realisticDistances ?? false,
      onChange: (v) => {
        if (typeof ctx.uiManager?.setRealisticDistances === 'function') {
          ctx.uiManager.setRealisticDistances(v)
        } else {
          sm.toggleRealisticDistances(v)
          if (v) {
            ctx.uiManager.modal?.show?.({
              titleKey: 'popups.trueScaleTitle',
              descKey: 'popups.trueScaleDesc',
              name: i18n.t('popups.trueScaleTitle'),
              description: i18n.t('popups.trueScaleDesc'),
            })
          } else if (
            ctx.uiManager.modal?.isOpen &&
            (ctx.uiManager.modal.isShowingPopup?.('popups.trueScaleTitle') ||
              ctx.uiManager.modal.titleElement?.textContent === i18n.t('popups.trueScaleTitle'))
          ) {
            ctx.uiManager.modal.hide()
          }
        }
      },
    },
    {
      prop: 'showHabitableZone',
      labelKey: 'controls.habitableZone',
      iconHtml: svgIcon('habitable'),
      kbd: 'Z',
      initial: sm.showHabitableZone ?? false,
      onChange: (v) => sm.toggleHabitableZone(v),
    },
    {
      prop: 'showEclipticGrid',
      labelKey: 'controls.eclipticGrid',
      iconHtml: svgIcon('grid'),
      kbd: 'G',
      initial: sm.showEclipticGrid ?? false,
      onChange: (v) => sm.toggleEclipticGrid(v),
    },
    {
      prop: 'enableBloom',
      labelKey: 'controls.enableBloom',
      iconHtml: svgIcon('bloom'),
      kbd: 'B',
      initial: sm.bloomPass ? sm.bloomPass.enabled : true,
      onChange: (v) => sm.toggleBloom(v),
    },
    {
      prop: 'realisticLighting',
      labelKey: 'controls.realisticLighting',
      iconHtml: svgIcon('lighting'),
      kbd: 'L',
      initial: sm.realisticLighting,
      onChange: (v) => sm.toggleRealisticLighting(v),
    },
    {
      prop: 'showAxes',
      labelKey: 'controls.showAxes',
      iconHtml: svgIcon('axes'),
      kbd: 'X',
      initial: sm.showAxes ?? false,
      onChange: (v) => sm.toggleAxes(v),
    },
  ]

  opticsConfig.forEach((cfg) => appendToggleRow(group, ctx, cfg))
  panel.appendChild(group)
  return panel
}

// =========================================================================
// TAB 6: SYSTEM & OBSERVATORY TOOLS PANEL
// =========================================================================
export function createSystemPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'system')

  const toolsGroup = document.createElement('div')
  toolsGroup.className = 'ctrl-group'

  const toolsTitle = document.createElement('h3')
  toolsTitle.className = 'ctrl-group-title'
  toolsTitle.innerHTML = `<span data-i18n-key="controls.sections.observatoryInstruments">${i18n.t('controls.sections.observatoryInstruments') || 'Observatory Instruments'}</span>`
  toolsGroup.appendChild(toolsTitle)

  // Radar Toggle (hidden on mobile view)
  appendToggleRow(toolsGroup, ctx, {
    prop: 'minimap',
    labelKey: 'controls.showMinimap',
    fallback: 'Tactical Radar Minimap',
    iconHtml: svgIcon('minimap'),
    kbd: 'M',
    desktopOnly: true,
    initial: ctx.uiManager?.minimap?.isVisible || false,
    onChange: (checked) => {
      ctx.uiManager.minimap.setVisible(checked)
      const radarBtn = document.getElementById('hudRadarBtn')
      if (radarBtn) {
        radarBtn.classList.toggle('active', checked)
        radarBtn.setAttribute('aria-pressed', String(checked))
      }
      ctx.uiManager?.audioManager?.playTick?.()
    },
  })

  // Performance Telemetry Toggle (hidden on mobile view)
  appendToggleRow(toolsGroup, ctx, {
    prop: 'telemetry',
    labelKey: 'ui.telemetry',
    fallback: 'Engine Performance Telemetry',
    iconHtml: svgIcon('telemetry'),
    kbd: 'P',
    desktopOnly: true,
    initial: ctx.uiManager?.performanceMonitor?.getVisible() ?? true,
    onChange: (checked) => {
      ctx.uiManager.performanceMonitor.setVisible(checked)
      const perfBtn = document.getElementById('hudPerfBtn')
      if (perfBtn) {
        perfBtn.classList.toggle('active', checked)
        perfBtn.setAttribute('aria-pressed', String(checked))
      }
      ctx.uiManager?.audioManager?.playTick?.()
    },
  })

  // Distance Measuring Tool Toggle
  appendToggleRow(toolsGroup, ctx, {
    prop: 'measureMode',
    labelKey: 'controls.measureTool',
    fallback: 'Distance Measuring Tool',
    iconHtml: svgIcon('measure'),
    initial: Boolean(ctx.sceneManager?.measureMode ?? false),
    onChange: (checked) => {
      if (typeof ctx.sceneManager?.toggleMeasureMode === 'function') {
        ctx.sceneManager.toggleMeasureMode(checked)
      } else if (ctx.sceneManager) {
        ctx.sceneManager.measureMode = checked
      }
      const measureBtn = document.getElementById('hudSlot_measureMode')
      if (measureBtn) {
        measureBtn.classList.toggle('active', checked)
        measureBtn.setAttribute('aria-pressed', String(checked))
      }
      ctx.uiManager?.updateMeasureHud?.()
      ctx.uiManager?.audioManager?.playTick?.()
    },
  })

  // Cosmic Audio Ambience Toggle
  appendToggleRow(toolsGroup, ctx, {
    prop: 'audio',
    labelKey: 'ui.audioAmbience',
    fallback: 'Cosmic Audio Ambience',
    iconHtml: svgIcon('audio-on'),
    kbd: 'S',
    initial: ctx.uiManager?.audioManager?.getAudioEnabled?.() ?? false,
    stripShortcut: true,
    inputAriaLabel: true,
    onChange: (checked) => {
      const audio = ctx.uiManager?.audioManager as AudioControllerLike | undefined
      if (!audio) {
        return
      }
      if (typeof audio.setEnabled === 'function') {
        audio.setEnabled(checked)
      } else if (audio.getAudioEnabled?.() !== checked) {
        audio.toggle?.()
      }
    },
  })

  // Fullscreen Toggle (hidden where the Fullscreen API is unavailable)
  if (isFullscreenSupported()) {
    appendToggleRow(toolsGroup, ctx, {
      prop: 'fullscreen',
      labelKey: 'shortcuts.fullscreen',
      fallback: 'Fullscreen Display',
      iconHtml: svgIcon('fullscreen'),
      kbd: 'F',
      initial: typeof document !== 'undefined' && Boolean(document.fullscreenElement),
      stripShortcut: true,
      inputAriaLabel: true,
      onChange: (checked) => {
        setFullscreen(checked)
        ctx.uiManager?.audioManager?.playTick?.()
      },
    })
  }

  panel.appendChild(toolsGroup)

  // One-shot observatory actions
  const actionsGroup = document.createElement('div')
  actionsGroup.className = 'ctrl-group system-actions-group'

  const snapBtn = createSystemActionButton(
    'snapshot',
    'snapshot',
    'ui.astrophotography',
    'Astrophotography Snapshot',
    'K',
  )
  snapBtn.classList.add('snap-action-btn')
  snapBtn.onclick = () => {
    ctx.uiManager?.audioManager?.playShutter?.()
    ctx.sceneManager?.captureScreenshot?.(ctx.uiManager?.cameraTarget)
  }
  actionsGroup.appendChild(snapBtn)

  const shortcutsBtn = createSystemActionButton(
    'shortcuts',
    'shortcuts',
    'ui.keyboardShortcuts',
    'Keyboard Shortcuts',
    '?',
  )
  shortcutsBtn.classList.add('shortcuts-action-btn')
  shortcutsBtn.hidden = !isKeyboardShortcutsUiSupported()
  shortcutsBtn.onclick = () => {
    ctx.closeDrawer()
    ctx.uiManager?.toggleShortcutsModal?.()
    ctx.uiManager?.audioManager?.playTick?.()
  }
  actionsGroup.appendChild(shortcutsBtn)

  panel.appendChild(actionsGroup)
  return panel
}
