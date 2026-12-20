import { i18n } from '../../i18n'
import type { ControlCenterTab, SvgIconName } from '../../types'
import { svgIcon } from '../../utils/ui/svg-icons'
import { isLazyModalOpen } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIManager } from '../UIManager'
import { createCameraPanel, createOpticsPanel } from './panels/ControlCenterCameraOpticsPanels'
import {
  createLayersPanel,
  createTargetPanel,
  createTimePanel,
} from './panels/ControlCenterNavPanels'
import type { ControlCenterPanelContext } from './panels/ControlCenterPanelHelpers'
import { CONTROL_CENTER_DEFAULT_TIME_SCALE } from './panels/ControlCenterPanelHelpers'
import { createSystemPanel } from './panels/ControlCenterSystemPanel'
import type { ControlCenterSyncState } from './sync/ControlCenterSync'
import {
  getControlCenterTabLabel,
  syncControlCenterSwitches,
  syncControlCenterTimePanel,
  updateControlCenterTranslations,
} from './sync/ControlCenterSync'
import { ControlCenterTooltipController } from './sync/ControlCenterTooltip'

export type { ControlCenterTab }

export interface ControlCenterOptions {
  lazyPanels?: boolean
}

const TAB_CONFIGS: ReadonlyArray<{ id: ControlCenterTab; icon: SvgIconName }> = [
  { id: 'target', icon: 'target' },
  { id: 'time', icon: 'time' },
  { id: 'layers', icon: 'layers' },
  { id: 'camera', icon: 'camera' },
  { id: 'optics', icon: 'optics' },
  { id: 'system', icon: 'system' },
]

const TAB_ORDER: readonly ControlCenterTab[] = TAB_CONFIGS.map((cfg) => cfg.id)

export class ControlCenter {
  uiManager: UIManager
  sceneManager: SceneManager
  uiContainer: HTMLElement

  private readonly _drawerElement: HTMLElement
  private panelsBuilt: boolean = false
  private isDisposed: boolean = false
  backdropElement: HTMLElement
  activeTab: ControlCenterTab = 'target'
  isOpen: boolean = false
  public tooltipElement: HTMLElement | null = null
  public activeInfoModal: HTMLElement | null = null

  private readonly tooltipController: ControlCenterTooltipController
  private readonly tabButtons = new Map<ControlCenterTab, HTMLElement>()
  private readonly tabPanels = new Map<ControlCenterTab, HTMLElement>()
  private readonly switches = new Map<string, HTMLInputElement>()
  private readonly presetButtons = new Map<string, HTMLElement>()
  private readonly targetChipButtons = new Map<string, HTMLElement>()
  private readonly camModeButtons = new Map<string, HTMLElement>()
  private tourSpeedDisplay: HTMLElement | null = null
  private tourSliderEl: HTMLInputElement | null = null
  private mainTitleEl: HTMLElement | null = null
  private subTitleEl: HTMLElement | null = null
  private closeBtnEl: HTMLElement | null = null

  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null
  private onFullscreenChangeBound: (() => void) | null = null
  private unregisterI18n: (() => void) | null = null
  private lastSyncedTimeScale: number = NaN

  constructor(
    uiManager: UIManager,
    sceneManager: SceneManager,
    uiContainer: HTMLElement,
    options?: ControlCenterOptions,
  ) {
    this.uiManager = uiManager
    this.sceneManager = sceneManager
    this.uiContainer = uiContainer
    this.tooltipController = new ControlCenterTooltipController(uiContainer)

    this.backdropElement = this.createBackdrop()
    this._drawerElement = this.createDrawerShell()

    this.uiContainer.append(this.backdropElement, this._drawerElement)

    if (!options?.lazyPanels) {
      this.ensurePanelsBuilt()
    }
    this.initEventListeners()
  }

  public get drawerElement(): HTMLElement {
    this.ensurePanelsBuilt()
    return this._drawerElement
  }

  private getSyncState(): ControlCenterSyncState {
    return {
      uiManager: this.uiManager,
      sceneManager: this.sceneManager,
      drawerElement: this._drawerElement,
      mainTitleEl: this.mainTitleEl,
      subTitleEl: this.subTitleEl,
      closeBtnEl: this.closeBtnEl,
      tourSpeedDisplay: this.tourSpeedDisplay,
      tourSliderEl: this.tourSliderEl,
      tabButtons: this.tabButtons,
      switches: this.switches,
      presetButtons: this.presetButtons,
      targetChipButtons: this.targetChipButtons,
      camModeButtons: this.camModeButtons,
    }
  }

  private createBackdrop(): HTMLElement {
    const backdrop = document.createElement('div')
    backdrop.className = 'drawer-backdrop'
    backdrop.onclick = () => this.close()
    return backdrop
  }

  private createDrawerShell(): HTMLElement {
    const drawer = document.createElement('aside')
    drawer.id = 'unifiedControlCenter'
    drawer.className = 'unified-control-drawer closed'
    drawer.setAttribute('aria-label', i18n.t('controls.drawerTitle') || 'Observatory Command')
    return drawer
  }

  private ensurePanelsBuilt(): void {
    if (this.panelsBuilt || this.isDisposed) {
      return
    }
    this.panelsBuilt = true
    const drawer = this._drawerElement

    const header = document.createElement('div')
    header.className = 'drawer-header'

    const titleGroup = document.createElement('div')
    titleGroup.className = 'drawer-title-group'

    const mainTitle = document.createElement('h2')
    mainTitle.className = 'drawer-main-title'
    mainTitle.textContent = i18n.t('controls.drawerTitle') || 'Observatory Command'
    this.mainTitleEl = mainTitle

    const subTitle = document.createElement('span')
    subTitle.className = 'drawer-sub-title'
    subTitle.textContent =
      i18n.t('controls.drawerSubtitle') || 'Unified Celestial Simulation Controls'
    this.subTitleEl = subTitle

    titleGroup.append(mainTitle, subTitle)

    const closeBtn = document.createElement('button')
    closeBtn.className = 'drawer-close-btn'
    closeBtn.type = 'button'
    closeBtn.setAttribute('aria-label', i18n.t('ui.close') || 'Close Menu')
    closeBtn.innerHTML = svgIcon('close')
    closeBtn.onclick = () => this.close()
    this.closeBtnEl = closeBtn

    header.append(titleGroup, closeBtn)

    const body = document.createElement('div')
    body.className = 'drawer-body'

    const panelCtx: ControlCenterPanelContext = {
      uiManager: this.uiManager,
      sceneManager: this.sceneManager,
      switches: this.switches,
      presetButtons: this.presetButtons,
      targetChipButtons: this.targetChipButtons,
      camModeButtons: this.camModeButtons,
      configureTabPanel: (panel, tab) => this.configureTabPanel(panel, tab),
      createInfoButton: (optionId, label) => this.createInfoButton(optionId, label),
      syncSwitches: () => this.syncSwitches(),
      syncTimePanel: () => this.syncTimePanel(),
      updateActiveTargetChips: (targetName) => this.updateActiveTargetChips(targetName),
      closeDrawer: () => this.close(),
      setTourSpeedDisplay: (el) => {
        this.tourSpeedDisplay = el
      },
      setTourSlider: (el) => {
        this.tourSliderEl = el
      },
    }

    body.append(
      createTargetPanel(panelCtx),
      createTimePanel(panelCtx),
      createLayersPanel(panelCtx),
      createCameraPanel(panelCtx),
      createOpticsPanel(panelCtx),
      createSystemPanel(panelCtx),
    )

    drawer.addEventListener('scroll', () => this.hideOptionTooltip(), { passive: true })
    body.addEventListener('scroll', () => this.hideOptionTooltip(), { passive: true })
    drawer.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement | null)?.closest('.ctrl-info-btn')) {
        this.hideOptionTooltip()
      }
    })

    drawer.append(header, this.createTabsStrip(), body)
    this.syncTimePanel()
    this.syncSwitches()
    if (this.uiManager?.cameraTarget) {
      this.updateActiveTargetChips(this.uiManager.cameraTarget)
    }
  }

  private createTabsStrip(): HTMLElement {
    const tabsStrip = document.createElement('div')
    tabsStrip.className = 'drawer-tabs-strip'
    tabsStrip.setAttribute('role', 'tablist')

    for (const cfg of TAB_CONFIGS) {
      const btn = document.createElement('button')
      btn.type = 'button'
      const isSelected = cfg.id === this.activeTab
      btn.className = `drawer-tab ${isSelected ? 'active' : ''}`
      btn.dataset.tab = cfg.id
      btn.id = `ctrl-tab-${cfg.id}`
      btn.setAttribute('role', 'tab')
      btn.setAttribute('aria-selected', String(isSelected))
      btn.setAttribute('aria-controls', `ctrl-panel-${cfg.id}`)
      btn.tabIndex = isSelected ? 0 : -1

      const iconSpan = document.createElement('span')
      iconSpan.className = 'tab-icon'
      iconSpan.setAttribute('aria-hidden', 'true')
      iconSpan.innerHTML = svgIcon(cfg.icon)

      const labelSpan = document.createElement('span')
      labelSpan.className = 'tab-label'
      const label = getControlCenterTabLabel(cfg.id)
      labelSpan.textContent = label

      btn.append(iconSpan, labelSpan)
      btn.title = label
      btn.setAttribute('aria-label', label)
      btn.onclick = () => this.switchTab(cfg.id)
      tabsStrip.appendChild(btn)
      this.tabButtons.set(cfg.id, btn)
    }

    tabsStrip.addEventListener('keydown', (e: KeyboardEvent) => {
      const currIdx = TAB_ORDER.indexOf(this.activeTab)
      if (currIdx === -1) {
        return
      }
      let nextIdx = -1
      if (e.key === 'ArrowRight') {
        nextIdx = (currIdx + 1) % TAB_ORDER.length
      } else if (e.key === 'ArrowLeft') {
        nextIdx = (currIdx - 1 + TAB_ORDER.length) % TAB_ORDER.length
      } else if (e.key === 'Home') {
        nextIdx = 0
      } else if (e.key === 'End') {
        nextIdx = TAB_ORDER.length - 1
      }

      if (nextIdx !== -1) {
        e.preventDefault()
        const nextTab = TAB_ORDER[nextIdx]
        this.switchTab(nextTab)
        this.tabButtons.get(nextTab)?.focus()
      }
    })

    return tabsStrip
  }

  private configureTabPanel(panel: HTMLElement, tab: ControlCenterTab): void {
    panel.className = `drawer-panel ${this.activeTab === tab ? 'active' : ''}`
    panel.dataset.panel = tab
    panel.id = `ctrl-panel-${tab}`
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-labelledby', `ctrl-tab-${tab}`)
    this.tabPanels.set(tab, panel)
  }

  public createInfoButton(optionId: string, label: string): HTMLButtonElement {
    const btn = this.tooltipController.createInfoButton(optionId, label)
    const syncRef = () => {
      this.tooltipElement = this.tooltipController.tooltipElement
      this.activeInfoModal = this.tooltipController.tooltipElement
    }
    btn.addEventListener('mouseenter', syncRef)
    btn.addEventListener('focus', syncRef)
    btn.addEventListener('click', syncRef)
    return btn
  }

  public showOptionTooltip(optionId: string, targetEl: HTMLElement): void {
    this.tooltipController.show(optionId, targetEl)
    this.tooltipElement = this.tooltipController.tooltipElement
    this.activeInfoModal = this.tooltipController.tooltipElement
  }

  public hideOptionTooltip(): void {
    this.tooltipController.hide()
  }

  public openOptionInfoModal(optionId: string): void {
    const btn = this.drawerElement.querySelector<HTMLElement>(
      `.ctrl-info-btn[data-option-id="${optionId}"]`,
    )
    this.showOptionTooltip(optionId, btn || this.drawerElement)
  }

  public closeOptionInfoModal(): void {
    this.tooltipController.destroy()
    this.tooltipElement = null
    this.activeInfoModal = null
  }

  public toggle(forceOpen?: boolean): void {
    if (this.isDisposed) {
      return
    }
    this.isOpen = forceOpen !== undefined ? forceOpen : !this.isOpen

    if (this.isOpen) {
      this.uiManager?.closeLangDropdown?.()
      if (this.uiManager?.customDatePicker?.isOpen) {
        this.uiManager.customDatePicker.closePopup()
      }
      if (isLazyModalOpen(this.uiManager, '_headerSlotsModal', 'headerSlotsModal')) {
        this.uiManager.headerSlotsModal.hide()
        this.uiManager?.syncHeaderSlotsTriggerState?.()
      }
      if (isLazyModalOpen(this.uiManager, '_shortcutsModal', 'shortcutsModal')) {
        this.uiManager.shortcutsModal.hide()
      }
      if (isLazyModalOpen(this.uiManager, '_eventModal', 'eventModal')) {
        this.uiManager.eventModal.hide()
      }
      this.ensurePanelsBuilt()
      this._drawerElement.classList.remove('closed')
      this.backdropElement.classList.add('open')
      this.syncTimePanel()
      this.syncSwitches()
    } else {
      this._drawerElement.classList.add('closed')
      this.backdropElement.classList.remove('open')
    }

    const controlsBtn = document.getElementById('hudControlsBtn')
    if (controlsBtn) {
      controlsBtn.classList.toggle('active', this.isOpen)
      controlsBtn.setAttribute('aria-expanded', String(this.isOpen))
    }
  }

  public open(tab?: ControlCenterTab): void {
    if (this.isDisposed) {
      return
    }
    if (tab) {
      this.switchTab(tab)
    }
    this.toggle(true)
  }

  public close(): void {
    this.hideOptionTooltip()
    this.toggle(false)
  }

  public switchTab(tab: ControlCenterTab): void {
    this.activeTab = tab

    this.tabButtons.forEach((btn, id) => {
      const isSelected = id === tab
      btn.classList.toggle('active', isSelected)
      btn.setAttribute('aria-selected', String(isSelected))
      btn.tabIndex = isSelected ? 0 : -1
    })

    this.tabPanels.forEach((panel, id) => {
      panel.classList.toggle('active', id === tab)
    })
  }

  public updateActiveTargetChips(targetName: string): void {
    if (!this.panelsBuilt) {
      return
    }
    this.targetChipButtons.forEach((btn, name) => {
      btn.classList.toggle('active', name === targetName)
    })
  }

  public syncTimePanel(): void {
    if (!this.panelsBuilt) {
      return
    }
    const currentSpeed = this.sceneManager?.timeScale ?? CONTROL_CENTER_DEFAULT_TIME_SCALE
    if (currentSpeed === this.lastSyncedTimeScale) {
      return
    }
    this.lastSyncedTimeScale = syncControlCenterTimePanel(this.sceneManager, this.presetButtons)
  }

  public syncSwitches(): void {
    if (!this.panelsBuilt) {
      return
    }
    syncControlCenterSwitches(this.getSyncState())
  }

  public updateTranslations(): void {
    if (!this.panelsBuilt) {
      return
    }
    updateControlCenterTranslations(this.getSyncState())
    this.hideOptionTooltip()
    this.syncTimePanel()
    this.syncSwitches()
  }

  private initEventListeners(): void {
    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        return
      }
      if (this.tooltipController.isVisible()) {
        this.hideOptionTooltip()
        e.stopImmediatePropagation()
        return
      }
      const ui = this.uiManager
      const hasHigherOverlay =
        ui?.customDatePicker?.isYearModalActive?.() ||
        ui?.customDatePicker?.isOpen ||
        Boolean(document.querySelector('.lang-switcher-container.open')) ||
        isLazyModalOpen(ui, '_shortcutsModal', 'shortcutsModal') ||
        isLazyModalOpen(ui, '_headerSlotsModal', 'headerSlotsModal') ||
        isLazyModalOpen(ui, '_eventModal', 'eventModal') ||
        isLazyModalOpen(ui, '_modal', 'modal')

      if (hasHigherOverlay) {
        return
      }
      if (this.isOpen) {
        this.close()
        e.stopImmediatePropagation()
      }
    }
    window.addEventListener('keydown', this.onKeyDownBound)

    this.onFullscreenChangeBound = () => this.syncSwitches()
    document.addEventListener('fullscreenchange', this.onFullscreenChangeBound)

    this.unregisterI18n = i18n.onLanguageChange(() => {
      this.updateTranslations()
    })
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.close()
    this.isDisposed = true
    this.closeOptionInfoModal()
    if (this.unregisterI18n) {
      this.unregisterI18n()
      this.unregisterI18n = null
    }
    if (this.onKeyDownBound) {
      window.removeEventListener('keydown', this.onKeyDownBound)
      this.onKeyDownBound = null
    }
    if (this.onFullscreenChangeBound) {
      document.removeEventListener('fullscreenchange', this.onFullscreenChangeBound)
      this.onFullscreenChangeBound = null
    }
    if (this._drawerElement.parentElement) {
      this._drawerElement.parentElement.removeChild(this._drawerElement)
    }
    if (this.backdropElement.parentElement) {
      this.backdropElement.parentElement.removeChild(this.backdropElement)
    }
  }
}
