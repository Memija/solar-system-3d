import type { SvgIconName } from '../../../types'
import { isKeyboardShortcutsUiSupported } from '../../../utils/ui/device-capabilities'
import { svgIcon } from '../../../utils/ui/svg-icons'
import { escapeAttr } from '../../Modal'
import type { ControlCenterPanelContext } from './ControlCenterPanelHelpers'
import {
  appendToggleRow,
  cleanControlLabel,
  createSectionHeading,
  isFullscreenSupported,
  setFullscreen,
} from './ControlCenterPanelHelpers'

interface AudioControllerLike {
  setEnabled?: (enabled: boolean) => boolean
  getAudioEnabled?: () => boolean
  toggle?: () => boolean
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
  const label = escapeAttr(cleanControlLabel(labelKey, fallback))
  btn.innerHTML = `<span>${svgIcon(icon)} <span data-i18n-key="${escapeAttr(labelKey)}" data-strip-shortcut="true">${label}</span></span><kbd class="ctrl-kbd-badge">${escapeAttr(kbd)}</kbd>`
  return btn
}

// =========================================================================
// TAB 6: SYSTEM & OBSERVATORY TOOLS PANEL
// =========================================================================
export function createSystemPanel(ctx: ControlCenterPanelContext): HTMLElement {
  const panel = document.createElement('div')
  ctx.configureTabPanel(panel, 'system')

  const toolsGroup = document.createElement('div')
  toolsGroup.className = 'ctrl-group'
  toolsGroup.appendChild(
    createSectionHeading('controls.sections.observatoryInstruments', 'Observatory Instruments'),
  )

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
      initial: Boolean(document.fullscreenElement),
      stripShortcut: true,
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
