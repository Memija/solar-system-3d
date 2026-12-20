import { i18n } from '../../../i18n'
import { EventBus } from '../../../store/event-bus'
import type { SvgIconName } from '../../../types'
import { stripLeadingEmoji, svgIcon } from '../../../utils/ui/svg-icons'
import { escapeAttr } from '../../Modal'
import { focusCurrentCameraTarget } from '../../UIManager/UIActionHandlers'
import type { ControlCenterPanelContext, ToggleRowConfig } from './ControlCenterPanelHelpers'
import {
  appendToggleRow,
  createSectionHeading,
  formatTourSpeedText,
} from './ControlCenterPanelHelpers'

// =========================================================================
// TAB 4: CAMERA & OBSERVATORY MODES PANEL
// =========================================================================
export function createCameraPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'camera')

  const modesGroup = document.createElement('div')
  modesGroup.className = 'ctrl-group'
  modesGroup.appendChild(
    createSectionHeading('controls.sections.cameraPerspective', 'Camera Perspective'),
  )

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

  for (const m of modes) {
    const itemWrap = document.createElement('div')
    itemWrap.className = `cam-mode-item ${m.key === 'orbit' ? 'active' : ''}`
    itemWrap.dataset.modeItem = m.key

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = `cam-mode-btn ${m.key === 'orbit' ? 'active' : ''}`
    btn.dataset.modeKey = m.key
    const labelText = escapeAttr(stripLeadingEmoji(i18n.t(m.labelKey) || m.fallback))
    btn.innerHTML = `${svgIcon(m.icon)} <span data-i18n-key="${escapeAttr(m.labelKey)}">${labelText}</span> <kbd class="ctrl-kbd-badge">${escapeAttr(m.kbd)}</kbd>`
    btn.onclick = () => {
      m.action()
      ctx.syncSwitches()
    }

    itemWrap.append(btn, ctx.createInfoButton(m.optionId, m.fallback))
    segmented.appendChild(itemWrap)
    ctx.camModeButtons.set(m.key, btn)
  }

  modesGroup.appendChild(segmented)
  panel.appendChild(modesGroup)

  // Cinematic Tour Section
  const tourGroup = document.createElement('div')
  tourGroup.className = 'ctrl-group'
  tourGroup.appendChild(createSectionHeading('controls.cinematicTour', 'Cinematic Grand Tour'))

  appendToggleRow(tourGroup, ctx, {
    prop: 'tourMode',
    infoOptionId: 'cinematicTour',
    labelKey: 'controls.sections.autonomousTour',
    fallback: 'Autonomous Grand Tour',
    iconHtml: svgIcon('cinematic-tour'),
    kbd: 'T',
    initial: ctx.sceneManager.tourMode,
    onChange: (val) => {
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
      }
    },
  })

  // Tour Speed Slider
  const tourSpeedHeader = document.createElement('div')
  tourSpeedHeader.className = 'speed-slider-label-row'
  const tourSpeedTitle = escapeAttr(
    stripLeadingEmoji(i18n.t('controls.tourSpeed') || 'Tour Dwell Duration'),
  )
  tourSpeedHeader.innerHTML = `<span class="slider-sublabel">${svgIcon('time')} <span data-i18n-key="controls.tourSpeed">${tourSpeedTitle}</span></span>`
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

  tourSpeedWrap.append(tourSlider, tourSpeedVal)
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
  group.appendChild(
    createSectionHeading('controls.sections.opticsScale', 'Optics & Physical Scale'),
  )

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
