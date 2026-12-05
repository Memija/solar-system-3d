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
  fastOrbiterSavedTimeScale: number | null
  activeHistoricalEventId: HistoricalSpaceEvent['id'] | null
  _modal: Modal | null
  _eventModal: Modal | null
  _shortcutsModal: Modal | null
  _headerSlotsModal: Modal | null
  modal: Modal
  eventModal: Modal
  customDatePicker: CustomDatePicker | null
  closeLangDropdown?: (() => void) | null
  minimap: Minimap
  controlCenter: {
    isOpen?: boolean
    close?: () => void
    syncTimePanel: () => void
    updateTranslations: () => void
  } | null
  syncSwitchesAndSlots: () => void
  syncDropdownSelection: (targetName: string, targetType?: string) => void
  syncTransportState: () => void
  syncHeaderSlotsTriggerState?: () => void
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

export function focusCurrentCameraTarget(
  sm:
    | {
        starMeshes?: Array<{ userData?: { name?: unknown } }>
        constellationManager?: {
          constellationMeshes?: Array<{ userData?: { name?: unknown } }>
        } | null
        focusOnStar?: (star: never) => void
        focusOnConstellation?: (name: string) => void
        focusOnBody?: (name: string) => void
      }
    | null
    | undefined,
  targetName: string | undefined,
): void {
  if (!sm || !targetName) {
    return
  }
  const star = sm.starMeshes?.find((m) => m.userData?.name === targetName)
  if (star && typeof sm.focusOnStar === 'function') {
    sm.focusOnStar(star as never)
    return
  }
  const constellation = sm.constellationManager?.constellationMeshes?.find(
    (g) => g.userData?.name === targetName,
  )
  if (constellation && typeof sm.focusOnConstellation === 'function') {
    sm.focusOnConstellation(targetName)
    return
  }
  sm.focusOnBody?.(targetName)
}

export function dismissHeaderOverlays(
  host: UIActionHost,
  exclude: 'datePicker' | 'language',
): void {
  if (exclude !== 'language') {
    host.closeLangDropdown?.()
  }
  if (exclude !== 'datePicker' && host.customDatePicker?.isOpen) {
    host.customDatePicker.closePopup()
  }
  if (host.controlCenter?.isOpen) {
    host.controlCenter.close?.()
  }
  if (isLazyModalOpen(host, '_headerSlotsModal', 'headerSlotsModal')) {
    host._headerSlotsModal?.hide()
    host.syncHeaderSlotsTriggerState?.()
  }
  if (isLazyModalOpen(host, '_shortcutsModal', 'shortcutsModal')) {
    host._shortcutsModal?.hide()
  }
}

export function applyMeteorsVisible(host: UIActionHost, enabled: boolean): void {
  const sm = host.sceneManager
  if (!sm) {
    return
  }
  if (typeof sm.toggleMeteors === 'function') {
    sm.toggleMeteors(enabled)
  } else {
    sm.showMeteors = enabled
  }
  if (enabled) {
    sm.focusOnBody?.('Earth')
    host.syncDropdownSelection('Earth', 'Planet')
    host.modal?.show({
      titleKey: 'popups.meteorsTitle',
      descKey: 'popups.meteorsDesc',
      name: i18n.t('popups.meteorsTitle'),
      description: i18n.t('popups.meteorsDesc'),
    })
  } else if (
    host.modal?.isOpen &&
    (host.modal.isShowingPopup('popups.meteorsTitle') ||
      host.modal.titleElement?.textContent === i18n.t('popups.meteorsTitle'))
  ) {
    host.modal.hide()
  }
  host.syncSwitchesAndSlots()
}

export function pauseSimulationPreservingSpeed(host: UIActionHost): void {
  const sm = host.sceneManager
  host.fastOrbiterSavedTimeScale = null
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
  host.fastOrbiterSavedTimeScale = null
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
    const slowSpeed = 0.01
    if (sm.timeScale > slowSpeed) {
      if (host.fastOrbiterSavedTimeScale === null) {
        host.fastOrbiterSavedTimeScale = sm.timeScale
      }
      sm.timeScale = slowSpeed
      sm.onTimeScaleChange?.(slowSpeed)
    }
  } else {
    restoreSavedTimeScale(host)
  }
}

export function restoreSavedTimeScale(host: UIActionHost): void {
  if (host.fastOrbiterSavedTimeScale !== null) {
    const saved = host.fastOrbiterSavedTimeScale
    host.fastOrbiterSavedTimeScale = null
    // Never unpause a simulation the user explicitly paused while inspecting a fast orbiter
    if (host.sceneManager.timeScale > 0) {
      host.sceneManager.timeScale = saved
      host.sceneManager.onTimeScaleChange?.(saved)
    }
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
