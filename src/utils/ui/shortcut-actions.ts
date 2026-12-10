import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import { PreferencesManager } from '../../store/preferences-manager'
import type { ShortcutControllerUIContext } from './shortcut-controller'
import { svgIcon } from './svg-icons'

type ShortcutSceneManager = NonNullable<ShortcutControllerUIContext['sceneManager']>
export type ShortcutHandler = (ui: ShortcutControllerUIContext, event: KeyboardEvent) => void

const INTERACTIVE_SPACE_TAGS = new Set(['button', 'a', 'input', 'summary'])
const INTERACTIVE_SPACE_ROLES = new Set([
  'button',
  'tab',
  'option',
  'switch',
  'checkbox',
  'radio',
  'menuitem',
])

function syncAndTick(ui: ShortcutControllerUIContext): void {
  ui.controlCenter?.syncSwitches?.()
  ui.audioManager?.playTick?.()
}

function selectBody(name: string): ShortcutHandler {
  return () => EventBus.emit('select-celestial-body', { name })
}

function layerToggle(toggle: (sm: ShortcutSceneManager) => void): ShortcutHandler {
  return (ui) => {
    if (ui.sceneManager) {
      toggle(ui.sceneManager)
    }
    syncAndTick(ui)
  }
}

function toggleAudioShortcut(ui: ShortcutControllerUIContext): void {
  const enabled = ui.audioManager.toggle()
  const soundBtn = document.getElementById('hudSoundBtn')
  if (soundBtn) {
    soundBtn.innerHTML = svgIcon(enabled ? 'audio-on' : 'audio-off')
    soundBtn.classList.toggle('active', enabled)
    soundBtn.setAttribute('aria-pressed', String(enabled))
  }
  ui.controlCenter?.syncSwitches?.()
}

function toggleTelemetryShortcut(ui: ShortcutControllerUIContext, event: KeyboardEvent): void {
  event.preventDefault()
  const visible = ui.performanceMonitor?.toggle() ?? false
  const perfBtn = document.getElementById('hudPerfBtn')
  if (perfBtn) {
    perfBtn.classList.toggle('active', visible)
    perfBtn.setAttribute('aria-pressed', String(visible))
  }
  syncAndTick(ui)
}

function toggleFullscreenShortcut(): void {
  const fullscreenPromise = !document.fullscreenElement
    ? document.documentElement.requestFullscreen?.()
    : document.exitFullscreen?.()
  if (fullscreenPromise && typeof fullscreenPromise.catch === 'function') {
    fullscreenPromise.catch(() => {})
  }
}

function focusCurrentTargetShortcut(ui: ShortcutControllerUIContext): void {
  const target = ui.cameraTarget
  if (!target) {
    return
  }
  const sm = ui.sceneManager
  const star = sm?.starMeshes?.find((m) => m.userData?.name === target)
  const isConstellation = sm?.constellationManager?.constellationMeshes?.some(
    (g) => g.userData?.name === target,
  )
  if (star) {
    sm?.focusOnStar?.(star)
  } else if (isConstellation) {
    sm?.focusOnConstellation?.(target)
  } else {
    sm?.focusOnBody?.(target)
  }
  syncAndTick(ui)
}

function toggleConstellationsShortcut(ui: ShortcutControllerUIContext): void {
  const sm = ui.sceneManager
  const next = !(sm?.showConstellations ?? sm?.constellationManager?.isVisible ?? true)
  if (typeof sm?.toggleConstellations === 'function') {
    sm.toggleConstellations(next)
  } else {
    sm?.constellationManager?.toggleVisibility?.(next)
  }
  syncAndTick(ui)
}

function syncMeteorsModal(ui: ShortcutControllerUIContext, isVisible: boolean): void {
  if (isVisible) {
    ui.sceneManager?.focusOnBody?.('Earth')
    ui.syncDropdownSelection?.('Earth', 'Planet')
    ui.modal.show({
      titleKey: 'popups.meteorsTitle',
      descKey: 'popups.meteorsDesc',
      name: i18n.t('popups.meteorsTitle'),
      description: i18n.t('popups.meteorsDesc'),
    })
    return
  }
  const isMeteorsModal =
    ui.modal.isShowingPopup('popups.meteorsTitle') ||
    ui.modal.titleElement?.textContent === i18n.t('popups.meteorsTitle')
  if (ui.modal.isOpen && isMeteorsModal) {
    ui.modal.hide()
  }
}

function toggleMeteorsShortcut(ui: ShortcutControllerUIContext): void {
  const sm = ui.sceneManager
  if (typeof ui.setMeteorsVisible === 'function') {
    ui.setMeteorsVisible(!sm?.showMeteors)
    ui.audioManager?.playTick?.()
    return
  }
  if (typeof sm?.toggleMeteors === 'function') {
    const next = !sm.showMeteors
    sm.toggleMeteors(next)
    syncMeteorsModal(ui, next)
  }
  syncAndTick(ui)
}

function toggleBloomShortcut(ui: ShortcutControllerUIContext): void {
  const sm = ui.sceneManager
  if (typeof sm?.toggleBloom === 'function') {
    sm.toggleBloom()
  } else if (sm?.bloomPass) {
    sm.bloomPass.enabled = !sm.bloomPass.enabled
    PreferencesManager.set('enableBloom', sm.bloomPass.enabled)
  } else {
    PreferencesManager.set('enableBloom', !PreferencesManager.get('enableBloom'))
  }
  syncAndTick(ui)
}

export const SHORTCUT_HANDLERS: ReadonlyMap<string, ShortcutHandler> = new Map<
  string,
  ShortcutHandler
>([
  ['0', selectBody('Sun')],
  ['1', selectBody('Mercury')],
  ['2', selectBody('Venus')],
  ['3', selectBody('Earth')],
  ['4', selectBody('Mars')],
  ['5', selectBody('Jupiter')],
  ['6', selectBody('Saturn')],
  ['7', selectBody('Uranus')],
  ['8', selectBody('Neptune')],
  ['9', selectBody('Pluto')],
  ['?', (ui) => ui.toggleShortcutsModal()],
  ['/', (ui) => ui.toggleShortcutsModal()],
  ['h', (ui) => ui.toggleShortcutsModal()],
  [
    'm',
    (ui, event) => {
      event.preventDefault()
      ui.toggleMinimap()
      ui.audioManager?.playTick?.()
    },
  ],
  ['s', toggleAudioShortcut],
  ['p', toggleTelemetryShortcut],
  ['f', toggleFullscreenShortcut],
  [
    'k',
    (ui) => {
      ui.audioManager?.playShutter?.()
      ui.sceneManager?.captureScreenshot?.(ui.cameraTarget)
    },
  ],
  [
    't',
    (ui) => {
      ui.setTourMode(!ui.sceneManager?.tourMode)
      ui.audioManager?.playTick?.()
    },
  ],
  ['a', focusCurrentTargetShortcut],
  [
    'v',
    (ui) => {
      if (ui.cameraTarget && typeof ui.sceneManager?.setSurfaceView === 'function') {
        ui.sceneManager.setSurfaceView(ui.cameraTarget)
        syncAndTick(ui)
      }
    },
  ],
  [
    'd',
    (ui) => {
      if (typeof ui.sceneManager?.detachCamera === 'function') {
        ui.sceneManager.detachCamera()
        syncAndTick(ui)
      }
    },
  ],
  ['c', toggleConstellationsShortcut],
  ['y', toggleMeteorsShortcut],
  [
    'r',
    (ui) => {
      ui.setRealisticDistances(!ui.sceneManager?.realisticDistances)
      ui.audioManager?.playTick?.()
    },
  ],
  ['b', toggleBloomShortcut],
  ['o', layerToggle((sm) => sm.toggleOrbits?.(!sm.showOrbits))],
  ['n', layerToggle((sm) => sm.toggleMoons?.(!sm.showMoons))],
  ['e', layerToggle((sm) => sm.toggleAsteroids?.(!sm.showAsteroids))],
  ['u', layerToggle((sm) => sm.toggleKuiperBelt?.(!sm.showKuiperBelt))],
  ['w', layerToggle((sm) => sm.toggleDwarfPlanets?.(!sm.showDwarfPlanets))],
  ['q', layerToggle((sm) => sm.toggleComets?.(!sm.showComets))],
  ['j', layerToggle((sm) => sm.toggleSpacecrafts?.(!sm.showSpacecrafts))],
  ['i', layerToggle((sm) => sm.toggleTrails?.(!sm.showTrails))],
  ['l', layerToggle((sm) => sm.toggleRealisticLighting?.(!sm.realisticLighting))],
  ['g', layerToggle((sm) => sm.toggleEclipticGrid?.(!sm.showEclipticGrid))],
  ['z', layerToggle((sm) => sm.toggleHabitableZone?.(!sm.showHabitableZone))],
  ['x', layerToggle((sm) => sm.toggleAxes?.(!sm.showAxes))],
])

export function isFormInputTarget(target: HTMLElement | null): boolean {
  if (!target) {
    return false
  }
  const tag = target.tagName?.toLowerCase()
  const inputType = (target as HTMLInputElement)?.type?.toLowerCase()
  return (
    tag === 'textarea' ||
    tag === 'select' ||
    (tag === 'input' &&
      inputType !== 'checkbox' &&
      inputType !== 'radio' &&
      inputType !== 'range') ||
    Boolean(target.isContentEditable)
  )
}

export function isInteractiveSpaceTarget(target: HTMLElement | null): boolean {
  if (!target) {
    return false
  }
  const role = target.getAttribute?.('role')
  return (
    INTERACTIVE_SPACE_TAGS.has(target.tagName?.toLowerCase()) ||
    Boolean(role && INTERACTIVE_SPACE_ROLES.has(role))
  )
}

export function dismissTopOverlay(ui: ShortcutControllerUIContext): boolean {
  if (ui.controlCenter?.tooltipElement?.classList.contains('visible')) {
    ui.controlCenter.hideOptionTooltip?.()
    return true
  }
  if (ui.performanceMonitor?.isTooltipVisible?.()) {
    ui.performanceMonitor.hideTelemetryTooltip?.()
    return true
  }
  if (ui.customDatePicker?.isYearModalActive?.()) {
    ui.customDatePicker.dismissYearModal?.()
    return true
  }
  if (ui.customDatePicker?.isOpen) {
    ui.customDatePicker.closePopup?.()
    return true
  }
  const hasOpenLang =
    typeof document !== 'undefined' &&
    Boolean(document.querySelector('.lang-switcher-container.open'))
  if (hasOpenLang && ui.closeLangDropdown) {
    ui.closeLangDropdown()
    return true
  }
  return false
}

export function dismissActiveModal(ui: ShortcutControllerUIContext): boolean {
  const overlays = ui.getActiveModalOverlays?.()
  const topOverlays = [overlays?.shortcutsModal, overlays?.headerSlotsModal, overlays?.eventModal]
  for (const overlay of topOverlays) {
    if (overlay?.isOpen) {
      overlay.hide()
      return true
    }
  }
  if (overlays?.primaryModal?.isOpen) {
    overlays.primaryModal.hide()
    ui.hideInfo()
    return true
  }
  if (ui.controlCenter?.isOpen) {
    ui.controlCenter.close?.()
    return true
  }
  return false
}
