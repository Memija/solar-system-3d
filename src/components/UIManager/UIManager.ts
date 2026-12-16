import { PreferencesManager } from '../../store'
import type { CelestialModalData, HeaderSlotUIContext } from '../../types'
import { AudioManager } from '../../utils/audio'
import type { ScenePickerUIContext } from '../../utils/rendering/scene-picker'
import { ScenePicker } from '../../utils/rendering/scene-picker'
import type { ShortcutControllerUIContext } from '../../utils/ui'
import { PerformanceMonitor } from '../../utils/ui'
import type { ControlCenter } from '../ControlCenter'
import type { CustomDatePicker, HistoricalSpaceEvent } from '../DatePicker'
import { HeaderSlotsManager } from '../Header'
import { Minimap } from '../Minimap'
import type { CustomModalData, Modal } from '../Modal'
import {
  openHeaderSlotsCustomizer,
  toggleHeaderSlotsCustomizer,
  toggleShortcutsModal,
} from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import { UI_SPEED_TIERS } from './transport/UITransportDeck'
import {
  applyMeteorsVisible,
  applyRealisticDistances,
  applySimDateChange,
  applyTourMode,
  dismissHeaderOverlays,
  focusCurrentCameraTarget,
  pauseSimulationPreservingSpeed,
  restoreSavedTimeScale,
  syncModalTimeScale,
  toggleMinimapVisibility,
} from './UIActionHandlers'
import type { UIShellHandles } from './UILifecycle'
import { mountUIShell, teardownUIResources } from './UILifecycle'
import { UIModalRegistry } from './UIModalFactory'

export class UIManager {
  public static readonly SPEED_TIERS: readonly number[] = UI_SPEED_TIERS

  sceneManager: SceneManager
  uiContainer: HTMLElement
  audioManager: AudioManager
  performanceMonitor: PerformanceMonitor
  minimap: Minimap
  selectedBody: CelestialModalData | null = null
  cameraTarget: string = 'Earth'
  previousTimeSpeed: number | null = null
  fastOrbiterSavedTimeScale: number | null = null
  activeHistoricalEventId: HistoricalSpaceEvent['id'] | null = null

  private readonly scenePicker: ScenePicker
  private readonly modals: UIModalRegistry
  private shell: UIShellHandles | null = null
  private pointerDownX: number = 0
  private pointerDownY: number = 0

  constructor(sceneManager: SceneManager) {
    this.sceneManager = sceneManager
    if (this.sceneManager && this.sceneManager.measureMode === undefined) {
      this.sceneManager.measureMode = PreferencesManager.get('measureMode')
    }

    const container = document.getElementById('ui-container')
    if (!container) {
      throw new Error('UI Container not found')
    }
    this.uiContainer = container

    this.scenePicker = new ScenePicker(this.asScenePickerContext())
    this.audioManager = new AudioManager()
    this.performanceMonitor = new PerformanceMonitor(this.sceneManager.renderer, this.uiContainer)
    this.minimap = new Minimap(sceneManager, this.uiContainer)
    this.modals = new UIModalRegistry({
      uiContainer: this.uiContainer,
      sceneManager: this.sceneManager,
      onShortcutsHide: () => {
        if (this.headerSlotsContainer) {
          HeaderSlotsManager.updateSlotStates(this.headerSlotsContainer, this.asHeaderSlotContext())
        }
      },
      getSlotAddButton: () => this.shell?.headerElements.slotAddBtn ?? null,
    })

    this.shell = mountUIShell({
      host: this,
      controlCenterUi: this,
      headerSlotContext: this.asHeaderSlotContext(),
      shortcutContext: this.asShortcutContext(),
    })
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

  public get controlCenter(): ControlCenter | null {
    return this.shell?.controlCenter ?? null
  }

  public get customDatePicker(): CustomDatePicker | null {
    return this.shell?.transportDeck.customDatePicker ?? null
  }

  public get headerSlotsContainer(): HTMLElement | null {
    return this.shell?.headerElements.headerSlotsContainer ?? null
  }

  public get targetPill(): HTMLElement | null {
    return this.shell?.headerElements.targetPill ?? null
  }

  public get closeLangDropdown(): (() => void) | null {
    return this.shell?.headerElements.languageSwitcher.close ?? null
  }

  public get _modal(): Modal | null {
    return this.modals.primary
  }

  public get _eventModal(): Modal | null {
    return this.modals.event
  }

  public get _shortcutsModal(): Modal | null {
    return this.modals.shortcuts
  }

  public get _headerSlotsModal(): Modal | null {
    return this.modals.headerSlots
  }

  public get modal(): Modal {
    return this.modals.getPrimary()
  }

  public get eventModal(): Modal {
    return this.modals.getEvent()
  }

  public get shortcutsModal(): Modal {
    return this.modals.getShortcuts()
  }

  public get headerSlotsModal(): Modal {
    return this.modals.getHeaderSlots()
  }

  syncSwitchesAndSlots(): void {
    this.controlCenter?.syncSwitches()
    if (this.headerSlotsContainer) {
      HeaderSlotsManager.updateSlotStates(this.headerSlotsContainer, this.asHeaderSlotContext())
    }
  }

  syncSimDateAfterFocus(nextSimDate: Date): void {
    this.customDatePicker?.setDate(nextSimDate)
    this.shell?.transportDeck.markSimDateSynced(nextSimDate)
    this.minimap?.invalidate?.()
    this._modal?.syncSimDate?.(nextSimDate)
  }

  public getActiveModalOverlays(): ReturnType<UIModalRegistry['getActiveOverlays']> {
    return this.modals.getActiveOverlays()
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

  pauseSimulationPreservingSpeed(): void {
    pauseSimulationPreservingSpeed(this)
  }

  applySimDateChange(newDate: Date, syncDatePickerDisplay: boolean = false): void {
    applySimDateChange(this, this.shell?.transportDeck ?? null, newDate, syncDatePickerDisplay)
  }

  update(timestamp: number = performance.now()): void {
    this.shell?.transportDeck.updateFrame(timestamp)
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
    this.shell?.transportDeck.syncTransportState()
  }

  public slowDown(): void {
    this.shell?.transportDeck.slowDown()
  }

  public speedUp(): void {
    this.shell?.transportDeck.speedUp()
  }

  public togglePause(): void {
    this.shell?.transportDeck.togglePause()
  }

  public applyTimeSpeed(nextSpeed: number): void {
    this.shell?.transportDeck.applyTimeSpeed(nextSpeed)
  }

  public toggleMinimap(): boolean {
    return toggleMinimapVisibility(this)
  }

  public updateJourneyHud(): void {
    this.shell?.journeyHud.update()
  }

  public updateMeasureHud(): void {
    this.shell?.measureHud.update()
  }

  syncDropdownSelection(targetName: string, targetType?: string): void {
    this.shell?.selectionController.syncDropdownSelection(targetName, targetType)
  }

  public selectInitialBody(targetName: string = 'Earth', openModal: boolean = false): boolean {
    return this.shell?.selectionController.selectInitialBody(targetName, openModal) ?? false
  }

  focusOrSurfaceTarget(targetName: string): void {
    this.shell?.selectionController.focusOrSurfaceTarget(targetName)
  }

  onPointerDown(event: PointerEvent): void {
    if (event.isPrimary === false) {
      return
    }
    this.pointerDownX = event.clientX
    this.pointerDownY = event.clientY
  }

  onPointerUp(event: PointerEvent): void {
    if (event.isPrimary === false) {
      return
    }
    const threshold = event.pointerType === 'touch' ? 22 : 10
    if (
      Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY) < threshold
    ) {
      this.onClick(event.clientX, event.clientY)
    }
  }

  onClick(clientX: number, clientY: number): void {
    this.scenePicker.pick(clientX, clientY)
  }

  showModal(data: CelestialModalData | CustomModalData): void {
    this.modals.showPrimary(data)
    syncModalTimeScale(this, data)
  }

  syncMobileCardCameraFraming(): void {
    this.modals.syncMobileFraming()
  }

  hideInfo(): void {
    this.selectedBody = null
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
    this.modals.syncHeaderSlotsTriggerState()
  }

  dispose(): void {
    teardownUIResources({
      sceneManager: this.sceneManager,
      shell: this.shell,
      modals: this.modals,
      audioManager: this.audioManager,
      performanceMonitor: this.performanceMonitor,
      minimap: this.minimap,
    })
    this.shell = null
  }
}
