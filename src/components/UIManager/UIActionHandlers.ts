import { i18n } from '../../i18n'
import { EventBus } from '../../store'
import type { CelestialModalData } from '../../types'
import type { CustomDatePicker, HistoricalSpaceEvent } from '../DatePicker'
import {
  getLocalizedEventImpact,
  getLocalizedEventName,
  HISTORICAL_SPACE_EVENTS,
} from '../DatePicker'
import type { Minimap } from '../Minimap'
import type { CustomModalData, Modal } from '../Modal'
import { isLazyModalOpen } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import type { UIHeaderElements } from './UIHeaderBuilder'
import type { UIJourneyHud } from './UIJourneyHud'
import { getFocusedBodyName, isFastOrbiterData, showEventImpactModal } from './UIModalFactory'
import type { UISelectionController } from './UISelectionController'
import type { UITransportDeck } from './UITransportDeck'

export interface UIActionHost {
  sceneManager: SceneManager
  cameraTarget: string
  previousTimeSpeed: number | null
  activeHistoricalEventId: HistoricalSpaceEvent['id'] | null
  _modal: Modal | null
  _eventModal: Modal | null
  _shortcutsModal: Modal | null
  _headerSlotsModal: Modal | null
  modal: Modal
  eventModal: Modal
  customDatePicker: CustomDatePicker | null
  minimap: Minimap
  controlCenter: { syncTimePanel: () => void; updateTranslations: () => void } | null
  syncSwitchesAndSlots: () => void
  syncDropdownSelection: (targetName: string, targetType?: string) => void
  syncTransportState: () => void
  updateMeasureHud: () => void
  updateJourneyHud: () => void
  openHeaderSlotsCustomizer: () => void
  toggleShortcutsModal: () => void
}

export interface UILanguageSyncDeps {
  headerElements: UIHeaderElements | null
  selectionController: UISelectionController | null
  transportDeckController: UITransportDeck | null
  journeyHud: UIJourneyHud
}

export function applyTourMode(
  host: UIActionHost,
  enabled: boolean,
  detachOnExit: boolean = true,
): void {
  const sm = host.sceneManager
  if (!sm) {
    return
  }
  sm.tourMode = enabled
  if (enabled) {
    sm.tourTimer = 0
    const targetName = sm.tourTargets ? sm.tourTargets[sm.tourIndex || 0] : 'Mercury'
    if (typeof sm.focusOnBody === 'function') {
      sm.focusOnBody(targetName)
    }
    EventBus.emit('tour-focus', targetName)
  } else if (detachOnExit && typeof sm.detachCamera === 'function') {
    sm.detachCamera()
  }
  host.syncSwitchesAndSlots()
}

export function applyRealisticDistances(host: UIActionHost, enabled: boolean): void {
  const sm = host.sceneManager
  if (!sm) {
    return
  }
  if (typeof sm.toggleRealisticDistances === 'function') {
    sm.toggleRealisticDistances(enabled)
  } else {
    sm.realisticDistances = enabled
  }
  if (enabled) {
    host.modal?.show({
      titleKey: 'popups.trueScaleTitle',
      descKey: 'popups.trueScaleDesc',
      name: i18n.t('popups.trueScaleTitle'),
      description: i18n.t('popups.trueScaleDesc'),
    })
  } else if (
    host.modal?.isOpen &&
    (host.modal.isShowingPopup('popups.trueScaleTitle') ||
      host.modal.titleElement?.textContent === i18n.t('popups.trueScaleTitle'))
  ) {
    host.modal.hide()
  }
  host.syncSwitchesAndSlots()
}

export function pauseSimulationPreservingSpeed(host: UIActionHost): void {
  const sm = host.sceneManager
  if ((sm.timeScale ?? 0) > 0) {
    host.previousTimeSpeed = sm.timeScale
  }
  sm.timeScale = 0
  sm.onTimeScaleChange?.(0)
  host.syncTransportState()
  host.controlCenter?.syncTimePanel()
}

export function applySimDateChange(
  host: UIActionHost,
  transportDeckController: UITransportDeck | null,
  newDate: Date,
  syncDatePickerDisplay: boolean = false,
): void {
  const sm = host.sceneManager
  const prevFocusName = getFocusedBodyName(sm)
  if (typeof sm.setSimDate === 'function') {
    sm.setSimDate(newDate)
    if ((sm.timeScale ?? 0) > 0) {
      host.previousTimeSpeed = sm.timeScale
    }
    sm.timeScale = 0
    sm.onTimeScaleChange?.(0)
  }
  if (syncDatePickerDisplay && host.customDatePicker) {
    host.customDatePicker.setDate(newDate)
  }
  const nextFocusName = getFocusedBodyName(sm)
  if (nextFocusName && nextFocusName !== prevFocusName) {
    host.cameraTarget = nextFocusName
    host.syncDropdownSelection(nextFocusName)
  }
  transportDeckController?.markSimDateSynced(newDate)
  host.minimap?.invalidate?.()
  host._modal?.syncSimDate?.(sm.simDate ?? newDate)
  host.syncTransportState()
  host.controlCenter?.syncTimePanel()
  if (sm.measureMode && sm.measureTargetA && sm.measureTargetB) {
    host.updateMeasureHud()
  }
  host.updateJourneyHud()
}

export function toggleMinimapVisibility(host: UIActionHost): boolean {
  if (!host.minimap) {
    return false
  }
  const next = !host.minimap.isVisible
  host.minimap.setVisible(next)
  const radarBtn = document.getElementById('hudRadarBtn')
  if (radarBtn) {
    radarBtn.classList.toggle('active', next)
    radarBtn.setAttribute('aria-pressed', String(next))
  }
  host.syncSwitchesAndSlots()
  return next
}

export function syncModalTimeScale(
  host: UIActionHost,
  data: CelestialModalData | CustomModalData,
): void {
  const sm = host.sceneManager
  if (isFastOrbiterData(data)) {
    if (host.previousTimeSpeed === null) {
      host.previousTimeSpeed = sm.timeScale
    }
    const slowSpeed = 0.01
    if (sm.timeScale > slowSpeed) {
      sm.timeScale = slowSpeed
      sm.onTimeScaleChange?.(slowSpeed)
    }
  } else {
    restoreSavedTimeScale(host)
  }
}

export function restoreSavedTimeScale(host: UIActionHost): void {
  if (host.previousTimeSpeed !== null) {
    host.sceneManager.timeScale = host.previousTimeSpeed
    host.sceneManager.onTimeScaleChange?.(host.previousTimeSpeed)
    host.previousTimeSpeed = null
  }
}

export function refreshAllUILocalizations(host: UIActionHost, deps: UILanguageSyncDeps): void {
  deps.headerElements?.updateTranslations(host.cameraTarget)
  deps.selectionController?.updateTranslations()

  if (isLazyModalOpen(host, '_headerSlotsModal', 'headerSlotsModal')) {
    host.openHeaderSlotsCustomizer()
  }

  deps.transportDeckController?.updateTranslations()

  if (isLazyModalOpen(host, '_eventModal', 'eventModal') && host.activeHistoricalEventId) {
    const evt = HISTORICAL_SPACE_EVENTS.find((e) => e.id === host.activeHistoricalEventId)
    if (evt) {
      showEventImpactModal(
        host.eventModal,
        getLocalizedEventName(evt),
        getLocalizedEventImpact(evt),
      )
    }
  }

  host.controlCenter?.updateTranslations()

  if (isLazyModalOpen(host, '_shortcutsModal', 'shortcutsModal')) {
    host.toggleShortcutsModal()
    host.toggleShortcutsModal()
  }

  host.updateMeasureHud()
  deps.journeyHud.invalidateTranslations()
  host.updateJourneyHud()
}
