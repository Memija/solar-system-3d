import * as THREE from 'three'

import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store'
import type { CelestialModalData, HeaderSlotUIContext } from '../../types'
import { AudioManager } from '../../utils/audio'
import type { ScenePickerUIContext } from '../../utils/rendering/scene-picker'
import { ScenePicker } from '../../utils/rendering/scene-picker'
import type { ShortcutControllerUIContext } from '../../utils/ui'
import { isMobileViewport, PerformanceMonitor, ShortcutController } from '../../utils/ui'
import { ControlCenter } from '../ControlCenter'
import type { CustomDatePicker, HistoricalSpaceEvent } from '../DatePicker'
import { HeaderSlotsManager } from '../Header'
import { Minimap } from '../Minimap'
import type { CustomModalData, Modal } from '../Modal'
import {
  isLazyModalOpen,
  openHeaderSlotsCustomizer,
  toggleHeaderSlotsCustomizer,
  toggleShortcutsModal,
} from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import {
  applyMeteorsVisible,
  applyRealisticDistances,
  applySimDateChange,
  applyTourMode,
  dismissHeaderOverlays,
  focusCurrentCameraTarget,
  pauseSimulationPreservingSpeed,
  refreshAllUILocalizations,
  restoreSavedTimeScale,
  syncModalTimeScale,
  toggleMinimapVisibility,
} from './UIActionHandlers'
import { bindUIEvents } from './UIEventBindings'
import type { UIHeaderElements } from './UIHeaderBuilder'
import { buildObservatoryHeader, getTargetIcon } from './UIHeaderBuilder'
import { UIJourneyHud } from './UIJourneyHud'
import { UIMeasureHud } from './UIMeasureHud'
import {
  computeMobileCardCameraOffset,
  createEventModal,
  createHeaderSlotsModal,
  createPrimaryModal,
  createShortcutsModal,
} from './UIModalFactory'
import { UISelectionController } from './UISelectionController'
import { UI_SPEED_TIERS, UITransportDeck } from './UITransportDeck'

export class UIManager {
  public static readonly SPEED_TIERS: readonly number[] = UI_SPEED_TIERS

  sceneManager: SceneManager
  scenePicker: ScenePicker
  shortcutController: ShortcutController
  raycaster: THREE.Raycaster
  mouse: THREE.Vector2
  selectedBody: CelestialModalData | null
  uiContainer: HTMLElement
  infoPanel: HTMLElement
  _modal: Modal | null = null
  _eventModal: Modal | null = null
  _shortcutsModal: Modal | null = null
  _headerSlotsModal: Modal | null = null
  headerSlotsContainer: HTMLElement | null = null
  slotAddBtn: HTMLButtonElement | null = null
  audioManager: AudioManager
  performanceMonitor: PerformanceMonitor
  menuContainer: HTMLElement | null = null
  controlCenter: ControlCenter | null = null
  targetPill: HTMLElement | null = null
  headerTypeSelect: HTMLSelectElement | null = null
  headerBodySelect: HTMLSelectElement | null = null
  mouseDownPos: THREE.Vector2
  mouseUpPos: THREE.Vector2
  datePanel: HTMLElement
  customDatePicker: CustomDatePicker | null = null
  minimap: Minimap
  previousTimeSpeed: number | null = null
  fastOrbiterSavedTimeScale: number | null = null
  cameraTarget: string = 'Earth'
  ignoreNextBodyChange: boolean = false
  dateLabel: HTMLElement | null = null
  speedBadge: HTMLElement | null = null
  slowDownBtn: HTMLButtonElement | null = null
  speedUpBtn: HTMLButtonElement | null = null
  transportDeck: HTMLElement | null = null
  timeBadge: HTMLElement | null = null
  liveIndicator: HTMLElement | null = null
  telemetryTicker: HTMLElement | null = null
  closeLangDropdown: (() => void) | null = null
  activeHistoricalEventId: HistoricalSpaceEvent['id'] | null = null

  private transportDeckController: UITransportDeck | null = null
  private selectionController: UISelectionController | null = null
  private headerElements: UIHeaderElements | null = null
  private readonly measureHud: UIMeasureHud
  private readonly journeyHud: UIJourneyHud
  private eventBindings: { dispose: () => void } | null = null
  private onPointerDownBound: ((event: PointerEvent) => void) | null = null
  private onPointerUpBound: ((event: PointerEvent) => void) | null = null
  private unsubscribeI18n: (() => void) | null = null

  constructor(sceneManager: SceneManager) {
    this.sceneManager = sceneManager
    if (this.sceneManager && this.sceneManager.measureMode === undefined) {
      this.sceneManager.measureMode = PreferencesManager.get('measureMode')
    }

    this.scenePicker = new ScenePicker(this.asScenePickerContext())
    this.raycaster = this.scenePicker.raycaster
    this.mouse = this.scenePicker.mouse
    this.selectedBody = null
    this.mouseDownPos = new THREE.Vector2()
    this.mouseUpPos = new THREE.Vector2()

    const container = document.getElementById('ui-container')
    if (!container) {
      throw new Error('UI Container not found')
    }
    this.uiContainer = container

    this.infoPanel = this.createInfoPanel()
    this.audioManager = new AudioManager()
    this.performanceMonitor = new PerformanceMonitor(this.sceneManager.renderer, this.uiContainer)

    this.datePanel = this.createDatePanel()
    this.minimap = new Minimap(sceneManager, this.uiContainer)

    this.createSelectionMenu()
    this.sceneManager.onTimeScaleChange = () => {
      this.controlCenter?.syncTimePanel()
      this.transportDeckController?.resetSyncState()
      this.syncTransportState()
    }

    this.initInteraction()
    this.shortcutController = new ShortcutController(this.asShortcutContext())

    this.measureHud = new UIMeasureHud({
      sceneManager: this.sceneManager,
      uiContainer: this.uiContainer,
      onMeasureClosed: () => {
        this.syncSwitchesAndSlots()
        this.updateMeasureHud()
      },
    })
    this.measureHud.init()

    this.journeyHud = new UIJourneyHud({
      sceneManager: this.sceneManager,
      uiContainer: this.uiContainer,
      isMeasureHudVisible: () => this.measureHud.isVisible(),
      onJourneyPlay: () => {
        if (
          isMobileViewport() &&
          isLazyModalOpen(this, '_modal', 'modal') &&
          this._modal?.currentData &&
          'launchDate' in this._modal.currentData
        ) {
          this._modal.hide()
        }
      },
    })
    this.journeyHud.init()

    this.eventBindings = bindUIEvents(this)
  }

  private asHeaderSlotContext(): HeaderSlotUIContext {
    return this as unknown as HeaderSlotUIContext
  }

  private asScenePickerContext(): ScenePickerUIContext {
    return this as unknown as ScenePickerUIContext
  }

  private asShortcutContext(): ShortcutControllerUIContext {
    return this as unknown as ShortcutControllerUIContext
  }

  syncSwitchesAndSlots(): void {
    this.controlCenter?.syncSwitches()
    if (this.headerSlotsContainer) {
      HeaderSlotsManager.updateSlotStates(this.headerSlotsContainer, this.asHeaderSlotContext())
    }
  }

  syncSimDateAfterFocus(nextSimDate: Date): void {
    this.customDatePicker?.setDate(nextSimDate)
    this.transportDeckController?.markSimDateSynced(nextSimDate)
    this.minimap?.invalidate?.()
    this._modal?.syncSimDate?.(nextSimDate)
  }

  public getActiveModalOverlays(): {
    shortcutsModal: Modal | null
    headerSlotsModal: Modal | null
    eventModal: Modal | null
    primaryModal: Modal | null
  } {
    return {
      shortcutsModal: this._shortcutsModal,
      headerSlotsModal: this._headerSlotsModal,
      eventModal: this._eventModal,
      primaryModal: this._modal,
    }
  }

  public setTourMode(enabled: boolean, detachOnExit: boolean = true): void {
    applyTourMode(this, enabled, detachOnExit)
  }

  public setRealisticDistances(enabled: boolean): void {
    applyRealisticDistances(this, enabled)
  }

  public setMeteorsVisible(enabled: boolean): void {
    applyMeteorsVisible(this, enabled)
  }

  public focusCurrentTarget(targetName: string = this.cameraTarget): void {
    focusCurrentCameraTarget(this.sceneManager, targetName)
    this.syncSwitchesAndSlots()
  }

  public dismissOverlaysForDatePicker(): void {
    dismissHeaderOverlays(this, 'datePicker')
  }

  createInfoPanel(): HTMLElement {
    const panel = document.createElement('div')
    panel.className = 'hud-info-panel'
    this.uiContainer.appendChild(panel)
    return panel
  }

  createDatePanel(): HTMLElement {
    const deck = new UITransportDeck(this)
    this.transportDeckController = deck
    this.dateLabel = deck.dateLabel
    this.customDatePicker = deck.customDatePicker
    this.timeBadge = deck.timeBadge
    this.transportDeck = deck.transportDeck
    this.slowDownBtn = deck.slowDownBtn
    this.speedBadge = deck.speedBadge
    this.speedUpBtn = deck.speedUpBtn
    this.liveIndicator = deck.liveIndicator
    this.telemetryTicker = deck.telemetryTicker.element
    return deck.panel
  }

  pauseSimulationPreservingSpeed(): void {
    pauseSimulationPreservingSpeed(this)
  }

  applySimDateChange(newDate: Date, syncDatePickerDisplay: boolean = false): void {
    applySimDateChange(this, this.transportDeckController, newDate, syncDatePickerDisplay)
  }

  update(timestamp: number = performance.now()): void {
    this.transportDeckController?.updateFrame(timestamp)
    this.minimap?.update()
    this.performanceMonitor?.update(timestamp)

    if (this.controlCenter?.isOpen) {
      this.controlCenter.syncTimePanel()
    }
    if (
      this.sceneManager.measureMode &&
      this.sceneManager.measureTargetA &&
      this.sceneManager.measureTargetB
    ) {
      this.updateMeasureHud()
    }
    if (this.sceneManager.getSpacecraftJourneyState?.()) {
      this.updateJourneyHud()
    }
  }

  public syncTransportState(): void {
    this.transportDeckController?.syncTransportState()
  }

  public slowDown(): void {
    this.transportDeckController?.slowDown()
  }

  public speedUp(): void {
    this.transportDeckController?.speedUp()
  }

  public togglePause(): void {
    this.transportDeckController?.togglePause()
  }

  public applyTimeSpeed(nextSpeed: number): void {
    this.transportDeckController?.applyTimeSpeed(nextSpeed)
  }

  public toggleMinimap(): boolean {
    return toggleMinimapVisibility(this)
  }

  createSelectionMenu(): void {
    const selectionController = new UISelectionController(this)
    this.selectionController = selectionController
    this.headerTypeSelect = selectionController.typeSelect
    this.headerBodySelect = selectionController.bodySelect

    this.controlCenter = new ControlCenter(this, this.sceneManager, this.uiContainer, {
      lazyPanels: true,
    })
    this.controlCenter.updateActiveTargetChips(this.cameraTarget)

    const header = buildObservatoryHeader({
      initialTargetName: this.cameraTarget,
      typeSelect: selectionController.typeSelect,
      bodySelect: selectionController.bodySelect,
      datePanel: this.datePanel,
      headerSlotContext: this.asHeaderSlotContext(),
      onBrandClick: () => {
        if (this.sceneManager?.tourMode) {
          this.setTourMode(false, false)
        }
        if (typeof this.sceneManager?.detachCamera === 'function') {
          this.sceneManager.detachCamera()
        }
        this.syncSwitchesAndSlots()
      },
      onSlotAddClick: () => this.toggleHeaderSlotsCustomizer(),
      onControlsClick: () => this.controlCenter?.toggle(),
      onLanguageOpen: () => dismissHeaderOverlays(this, 'language'),
    })

    this.headerElements = header
    this.menuContainer = header.menuContainer
    this.targetPill = header.targetPill
    this.headerSlotsContainer = header.headerSlotsContainer
    this.slotAddBtn = header.slotAddBtn
    this.closeLangDropdown = header.languageSwitcher.close

    this.unsubscribeI18n = i18n.onLanguageChange(() =>
      refreshAllUILocalizations(this, {
        headerElements: this.headerElements,
        selectionController: this.selectionController,
        transportDeckController: this.transportDeckController,
        journeyHud: this.journeyHud,
      }),
    )
    this.uiContainer.appendChild(header.menuContainer)
  }

  public updateJourneyHud(): void {
    this.journeyHud.update()
  }

  public updateMeasureHud(): void {
    this.measureHud.update()
  }

  public getTargetIcon(name: string, type?: string): string {
    return getTargetIcon(name, type)
  }

  syncDropdownSelection(targetName: string, targetType?: string): void {
    this.selectionController?.syncDropdownSelection(targetName, targetType)
  }

  public selectInitialBody(targetName: string = 'Earth', openModal: boolean = false): boolean {
    return this.selectionController?.selectInitialBody(targetName, openModal) ?? false
  }

  focusOrSurfaceTarget(targetName: string): void {
    this.selectionController?.focusOrSurfaceTarget(targetName)
  }

  initInteraction(): void {
    const canvas = this.sceneManager.renderer.domElement
    this.onPointerDownBound = (event: PointerEvent) => this.onPointerDown(event)
    this.onPointerUpBound = (event: PointerEvent) => this.onPointerUp(event)
    canvas.addEventListener('pointerdown', this.onPointerDownBound)
    canvas.addEventListener('pointerup', this.onPointerUpBound)
  }

  onPointerDown(event: PointerEvent): void {
    if (event.isPrimary === false) {
      return
    }
    this.mouseDownPos.set(event.clientX, event.clientY)
  }

  onPointerUp(event: PointerEvent): void {
    if (event.isPrimary === false) {
      return
    }
    this.mouseUpPos.set(event.clientX, event.clientY)
    const threshold = event.pointerType === 'touch' ? 22 : 10
    if (this.mouseDownPos.distanceTo(this.mouseUpPos) < threshold) {
      this.onClick(event.clientX, event.clientY)
    }
  }

  onClick(clientX: number, clientY: number): void {
    this.scenePicker.pick(clientX, clientY)
  }

  public get modal(): Modal {
    if (!this._modal) {
      this._modal = createPrimaryModal(this.uiContainer, () => this.sceneManager?.simDate, {
        onShow: () => this.syncMobileCardCameraFraming(),
        onHide: () => this.syncMobileCardCameraFraming(),
        onSheetStateChange: () => this.syncMobileCardCameraFraming(),
      })
    }
    return this._modal
  }

  public set modal(val: Modal) {
    this._modal = val
  }

  public get eventModal(): Modal {
    if (!this._eventModal) {
      this._eventModal = createEventModal(this.uiContainer)
    }
    return this._eventModal
  }

  public set eventModal(val: Modal) {
    this._eventModal = val
  }

  public get shortcutsModal(): Modal {
    if (!this._shortcutsModal) {
      this._shortcutsModal = createShortcutsModal(this.uiContainer, () => {
        if (this.headerSlotsContainer) {
          HeaderSlotsManager.updateSlotStates(this.headerSlotsContainer, this.asHeaderSlotContext())
        }
      })
    }
    return this._shortcutsModal
  }

  public set shortcutsModal(val: Modal) {
    this._shortcutsModal = val
  }

  public get headerSlotsModal(): Modal {
    if (!this._headerSlotsModal) {
      this._headerSlotsModal = createHeaderSlotsModal(this.uiContainer, () =>
        this.syncHeaderSlotsTriggerState(),
      )
    }
    return this._headerSlotsModal
  }

  public set headerSlotsModal(val: Modal) {
    this._headerSlotsModal = val
  }

  showModal(data: CelestialModalData | CustomModalData): void {
    if (this._eventModal) {
      this._eventModal.hide()
    }
    this.modal.show(data)
    this.syncMobileCardCameraFraming()
    this.infoPanel.style.display = 'none'
    syncModalTimeScale(this, data)
  }

  syncMobileCardCameraFraming(): void {
    const isCardOpen = Boolean(this._modal?.isOpen)
    const offset = isCardOpen
      ? computeMobileCardCameraOffset(this.uiContainer, this._modal?.modalElement ?? null)
      : { x: 0, y: 0 }
    this.sceneManager?.setViewportFramingOffset?.(offset.x, offset.y)
  }

  hideInfo(): void {
    this.selectedBody = null
    this.infoPanel.style.display = 'none'
    restoreSavedTimeScale(this)
  }

  toggleShortcutsModal(): void {
    toggleShortcutsModal(this)
  }

  openHeaderSlotsCustomizer(): void {
    openHeaderSlotsCustomizer(this)
  }

  toggleHeaderSlotsCustomizer(): void {
    toggleHeaderSlotsCustomizer(this)
  }

  syncHeaderSlotsTriggerState(): void {
    const isOpen = isLazyModalOpen(this, '_headerSlotsModal', 'headerSlotsModal')
    const btn =
      this.slotAddBtn || this.uiContainer?.querySelector<HTMLButtonElement>('#hudSlotAddBtn')
    if (btn) {
      btn.classList.toggle('active', isOpen)
      btn.setAttribute('aria-expanded', String(isOpen))
    }
  }

  dispose(): void {
    this.unsubscribeI18n?.()
    this.unsubscribeI18n = null
    this.eventBindings?.dispose()
    this.eventBindings = null
    this.shortcutController?.dispose()
    this.headerElements?.languageSwitcher.dispose()
    this.headerElements = null
    this.closeLangDropdown = null

    const canvas = this.sceneManager?.renderer?.domElement
    if (canvas) {
      if (this.onPointerDownBound) {
        canvas.removeEventListener('pointerdown', this.onPointerDownBound)
      }
      if (this.onPointerUpBound) {
        canvas.removeEventListener('pointerup', this.onPointerUpBound)
      }
    }

    this.controlCenter?.dispose()
    this.controlCenter = null
    this._shortcutsModal?.dispose()
    this._headerSlotsModal?.dispose()
    this.audioManager?.dispose()
    this.performanceMonitor?.dispose()
    this._modal?.dispose()
    this._eventModal?.dispose()
    this.sceneManager?.setViewportFramingOffset?.(0, 0, true)

    this.transportDeckController?.dispose()
    this.transportDeckController = null
    this.customDatePicker = null

    if (this.minimap && typeof this.minimap.dispose === 'function') {
      this.minimap.dispose()
    }
    this.measureHud.dispose()
    this.journeyHud.dispose()

    this.menuContainer?.parentElement?.removeChild(this.menuContainer)
    this.menuContainer = null
    this.slotAddBtn = null
    this.infoPanel?.parentElement?.removeChild(this.infoPanel)
    this.datePanel?.parentElement?.removeChild(this.datePanel)
  }
}
