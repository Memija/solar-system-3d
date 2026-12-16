import { i18n } from '../../i18n'
import type { HeaderSlotUIContext } from '../../types'
import type { ShortcutControllerUIContext } from '../../utils/ui'
import { isMobileViewport, ShortcutController } from '../../utils/ui'
import { ControlCenter } from '../ControlCenter'
import type { Minimap } from '../Minimap'
import type { Modal } from '../Modal'
import { isLazyModalOpen } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIHeaderElements } from './header/UIHeaderBuilder'
import { buildObservatoryHeader } from './header/UIHeaderBuilder'
import type { UISelectionControllerHost } from './header/UISelectionController'
import { UISelectionController } from './header/UISelectionController'
import { UIJourneyHud } from './hud/UIJourneyHud'
import { UIMeasureHud } from './hud/UIMeasureHud'
import type { UITransportDeckHost } from './transport/UITransportDeck'
import { UITransportDeck } from './transport/UITransportDeck'
import type { UIActionHost } from './UIActionHandlers'
import { dismissHeaderOverlays, refreshAllUILocalizations } from './UIActionHandlers'
import type { UIEventBindingsHost } from './UIEventBindings'
import { bindUIEvents } from './UIEventBindings'
import type { UIModalRegistry } from './UIModalFactory'

export interface UIOverlayHudHost {
  sceneManager: SceneManager
  uiContainer: HTMLElement
  _modal: Modal | null
  modal?: Modal
  syncSwitchesAndSlots: () => void
  updateMeasureHud: () => void
}

export type UIShellHost = Omit<UIActionHost, 'controlCenter'> &
  Omit<UISelectionControllerHost, 'controlCenter'> &
  Omit<UITransportDeckHost, 'controlCenter'> &
  Omit<UIEventBindingsHost, 'controlCenter'> &
  UIOverlayHudHost & {
    controlCenter: ControlCenter | null
    toggleHeaderSlotsCustomizer: () => void
    onPointerDown: (event: PointerEvent) => void
    onPointerUp: (event: PointerEvent) => void
  }

export interface UIShellMountOptions {
  host: UIShellHost
  controlCenterUi: ConstructorParameters<typeof ControlCenter>[0]
  headerSlotContext: HeaderSlotUIContext
  shortcutContext: ShortcutControllerUIContext
}

export interface UIShellHandles {
  transportDeck: UITransportDeck
  selectionController: UISelectionController
  controlCenter: ControlCenter
  headerElements: UIHeaderElements
  measureHud: UIMeasureHud
  journeyHud: UIJourneyHud
  shortcutController: ShortcutController
  eventBindings: { dispose: () => void }
  unbindCanvasPointer: () => void
  unsubscribeI18n: () => void
}

export interface UIDisposableResources {
  sceneManager: SceneManager
  shell: UIShellHandles | null
  modals: UIModalRegistry
  audioManager: { dispose: () => void } | null
  performanceMonitor: { dispose: () => void } | null
  minimap: Minimap | null
}

export function createOverlayHuds(host: UIOverlayHudHost): {
  measureHud: UIMeasureHud
  journeyHud: UIJourneyHud
} {
  const measureHud = new UIMeasureHud({
    sceneManager: host.sceneManager,
    uiContainer: host.uiContainer,
    onMeasureClosed: () => {
      host.syncSwitchesAndSlots()
      host.updateMeasureHud()
    },
  })
  measureHud.init()

  const journeyHud = new UIJourneyHud({
    sceneManager: host.sceneManager,
    uiContainer: host.uiContainer,
    isMeasureHudVisible: () => measureHud.isVisible(),
    onJourneyPlay: () => {
      if (
        isMobileViewport() &&
        isLazyModalOpen(host, '_modal', 'modal') &&
        host._modal?.currentData &&
        'launchDate' in host._modal.currentData
      ) {
        host._modal.hide()
      }
    },
  })
  journeyHud.init()

  return { measureHud, journeyHud }
}

export function bindCanvasPointerTap(
  canvas: HTMLElement | undefined,
  onPointerDown: (event: PointerEvent) => void,
  onPointerUp: (event: PointerEvent) => void,
): () => void {
  if (!canvas) {
    return () => {}
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointerup', onPointerUp)
  }
}

/**
 * Mounts the full observatory UI shell (transport deck, celestial selectors, control center,
 * header bar, HUDs, shortcuts, canvas pointer tap, and window/EventBus listeners).
 */
export function mountUIShell(options: UIShellMountOptions): UIShellHandles {
  const { host, controlCenterUi, headerSlotContext, shortcutContext } = options

  const transportDeck = new UITransportDeck(host)
  const selectionController = new UISelectionController(host)
  const controlCenter = new ControlCenter(controlCenterUi, host.sceneManager, host.uiContainer, {
    lazyPanels: true,
  })
  controlCenter.updateActiveTargetChips(host.cameraTarget)

  const headerElements = buildObservatoryHeader({
    initialTargetName: host.cameraTarget,
    typeSelect: selectionController.typeSelect,
    bodySelect: selectionController.bodySelect,
    datePanel: transportDeck.panel,
    headerSlotContext,
    onBrandClick: () => {
      if (host.sceneManager?.tourMode) {
        host.setTourMode(false, false)
      }
      if (typeof host.sceneManager?.detachCamera === 'function') {
        host.sceneManager.detachCamera()
      }
      host.syncSwitchesAndSlots()
    },
    onSlotAddClick: () => host.toggleHeaderSlotsCustomizer(),
    onControlsClick: () => controlCenter.toggle(),
    onLanguageOpen: () => dismissHeaderOverlays(host, 'language'),
  })
  host.uiContainer.appendChild(headerElements.menuContainer)

  host.sceneManager.onTimeScaleChange = () => {
    controlCenter.syncTimePanel()
    transportDeck.resetSyncState()
    host.syncTransportState()
  }

  const unbindCanvasPointer = bindCanvasPointerTap(
    host.sceneManager.renderer?.domElement,
    (event) => host.onPointerDown(event),
    (event) => host.onPointerUp(event),
  )
  const shortcutController = new ShortcutController(shortcutContext)
  const { measureHud, journeyHud } = createOverlayHuds(host)

  const unsubscribeI18n = i18n.onLanguageChange(() =>
    refreshAllUILocalizations(host, {
      headerElements,
      selectionController,
      transportDeckController: transportDeck,
      journeyHud,
    }),
  )
  const eventBindings = bindUIEvents(host)

  return {
    transportDeck,
    selectionController,
    controlCenter,
    headerElements,
    measureHud,
    journeyHud,
    shortcutController,
    eventBindings,
    unbindCanvasPointer,
    unsubscribeI18n,
  }
}

export function teardownUIResources(resources: UIDisposableResources): void {
  const { shell } = resources
  shell?.unsubscribeI18n()
  shell?.eventBindings.dispose()
  shell?.shortcutController.dispose()
  shell?.unbindCanvasPointer()
  shell?.headerElements.languageSwitcher.dispose()

  if (resources.sceneManager) {
    resources.sceneManager.onTimeScaleChange = undefined
    resources.sceneManager.setViewportFramingOffset?.(0, 0, true)
  }

  shell?.controlCenter.dispose()
  resources.modals.dispose()
  resources.audioManager?.dispose()
  resources.performanceMonitor?.dispose()
  shell?.transportDeck.dispose()

  if (resources.minimap && typeof resources.minimap.dispose === 'function') {
    resources.minimap.dispose()
  }
  shell?.measureHud.dispose()
  shell?.journeyHud.dispose()

  shell?.headerElements.menuContainer.remove()
  shell?.transportDeck.panel.remove()
}
