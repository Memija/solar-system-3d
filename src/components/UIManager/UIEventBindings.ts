import { EventBus } from '../../store'
import type {
  CelestialModalData,
  HeaderSlotUIContext,
  SelectCelestialBodyPayload,
} from '../../types'
import {
  isKeyboardShortcutsUiSupported,
  isMobileViewport,
  subscribeViewportCapabilities,
} from '../../utils/ui/device-capabilities'
import type { HistoricalSpaceEvent } from '../DatePicker'
import {
  getLocalizedEventImpact,
  getLocalizedEventName,
  HISTORICAL_SPACE_EVENTS,
} from '../DatePicker'
import { HeaderSlotsManager } from '../Header'
import type { Modal } from '../Modal'
import { isLazyModalOpen } from '../Modal'
import { SceneManager } from '../Scene/SceneManager'
import { findCelestialDataByName, getFocusedBodyName, showEventImpactModal } from './UIModalFactory'

export interface UIEventBindingsHost {
  sceneManager: SceneManager
  uiContainer?: HTMLElement | null
  headerSlotsContainer?: HTMLElement | null
  controlCenter?: { syncSwitches: () => void } | null
  minimap?: { invalidate?: () => void } | null
  performanceMonitor?: { hideTelemetryTooltip?: () => void } | null
  cameraTarget: string
  previousTimeSpeed: number | null
  activeHistoricalEventId: HistoricalSpaceEvent['id'] | null
  _modal: Modal | null
  eventModal: Modal
  audioManager: { playWarp: () => void; playSelect: () => void }
  applySimDateChange: (newDate: Date, syncDatePickerDisplay?: boolean) => void
  focusOrSurfaceTarget: (targetName: string) => void
  syncDropdownSelection: (targetName: string, targetType?: string) => void
  showModal: (data: CelestialModalData) => void
  updateMeasureHud: () => void
  updateJourneyHud: () => void
  syncSwitchesAndSlots: () => void
  syncMobileCardCameraFraming?: () => void
}

function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    !Number.isNaN(a.getTime()) &&
    !Number.isNaN(b.getTime()) &&
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  )
}

function resolveHistoricalEventId(rawId: string | undefined): HistoricalSpaceEvent['id'] | null {
  if (!rawId) {
    return null
  }
  const match = HISTORICAL_SPACE_EVENTS.find((evt) => evt.id === rawId)
  return match ? match.id : null
}

/**
 * Wires EventBus and global window custom events (`tour-focus`, `jump-to-date`,
 * `select-celestial-body`) to UIManager orchestration and cleans them up on disposal.
 */
export function bindUIEvents(host: UIEventBindingsHost): { dispose: () => void } {
  const unsubscribeMeasureMode = EventBus.on('measure-mode-changed', () => {
    host.updateMeasureHud()
    host.updateJourneyHud()
    host.syncSwitchesAndSlots()
  })
  const unsubscribeMeasureTargets = EventBus.on('measure-targets-changed', () => {
    host.updateMeasureHud()
  })

  const onTourFocus = (event: Event): void => {
    const targetName = (event as CustomEvent<string>).detail
    if (!targetName) {
      return
    }
    const foundData = findCelestialDataByName(host.sceneManager, targetName)
    if (foundData) {
      host.syncDropdownSelection(targetName)
      host.audioManager.playWarp()
      host.showModal(foundData)
    }
  }

  const onJumpToDate = (event: Event): void => {
    const dateStr = (event as CustomEvent<string>).detail
    const sm = host.sceneManager
    if (!dateStr || typeof sm.setSimDate !== 'function') {
      return
    }

    const prevDate = sm.simDate ? new Date(sm.simDate.getTime()) : new Date()
    const prevSpeed =
      (sm.timeScale ?? 0) > 0
        ? sm.timeScale
        : host.previousTimeSpeed && host.previousTimeSpeed > 0
          ? host.previousTimeSpeed
          : SceneManager.DEFAULT_TIME_SCALE

    const newDate = new Date(dateStr)
    host.applySimDateChange(newDate, true)

    const openModalData = isLazyModalOpen(host, '_modal', 'modal')
      ? (host._modal?.currentData ?? null)
      : null
    const targetName =
      openModalData && 'launchDate' in openModalData && openModalData.name
        ? openModalData.name
        : null

    const focusedName = getFocusedBodyName(sm)
    if (targetName && (host.cameraTarget !== targetName || focusedName !== targetName)) {
      host.focusOrSurfaceTarget(targetName)
      host.syncDropdownSelection(targetName)
    }

    const modalLaunchDate =
      openModalData && 'launchDate' in openModalData && openModalData.launchDate
        ? new Date(openModalData.launchDate)
        : null
    const isJumpingToTargetLaunch = Boolean(
      modalLaunchDate && isSameUtcDay(newDate, modalLaunchDate),
    )

    if (isJumpingToTargetLaunch && targetName && typeof sm.startSpacecraftJourney === 'function') {
      const destDate = prevDate.getTime() > newDate.getTime() + 60_000 ? prevDate : new Date()
      const started = sm.startSpacecraftJourney(targetName, newDate, destDate, prevSpeed)
      host.updateJourneyHud()
      host.syncSwitchesAndSlots()
      if (started !== false && isMobileViewport() && isLazyModalOpen(host, '_modal', 'modal')) {
        host._modal?.hide()
      }
    }

    const matchedEvent = HISTORICAL_SPACE_EVENTS.find(
      (evt) =>
        (isJumpingToTargetLaunch && targetName && evt.target === targetName) ||
        isSameUtcDay(newDate, evt.date),
    )
    if (matchedEvent) {
      host.activeHistoricalEventId = matchedEvent.id
      showEventImpactModal(
        host.eventModal,
        getLocalizedEventName(matchedEvent),
        getLocalizedEventImpact(matchedEvent),
        isJumpingToTargetLaunch,
      )
    }
  }

  const onSelectCelestialBody = (event: Event): void => {
    host.audioManager.playSelect()
    const detail = (event as CustomEvent<SelectCelestialBodyPayload | string>).detail
    const targetName = typeof detail === 'string' ? detail : detail?.name
    if (!targetName) {
      return
    }
    const eventName = typeof detail === 'string' ? undefined : detail?.eventName
    const eventImpact = typeof detail === 'string' ? undefined : detail?.eventImpact
    const rawEventId = typeof detail === 'string' ? undefined : detail?.eventId

    const sm = host.sceneManager
    if (sm.measureMode && !eventName && !eventImpact && typeof sm.setMeasureTarget === 'function') {
      sm.setMeasureTarget(targetName)
      host.updateMeasureHud()
      return
    }

    if (sm.tourMode) {
      sm.tourMode = false
    }
    host.cameraTarget = targetName
    host.focusOrSurfaceTarget(targetName)
    host.syncDropdownSelection(targetName)

    const found = findCelestialDataByName(sm, targetName)
    if (!found) {
      return
    }

    host.showModal({ ...found })
    if (eventName && eventImpact) {
      host.activeHistoricalEventId = resolveHistoricalEventId(rawEventId)
      showEventImpactModal(host.eventModal, `${eventName}`, `${eventImpact}`, false)
    } else {
      host.activeHistoricalEventId = null
    }
  }

  const syncTouchOnlyState = (shortcutsSupported: boolean): void => {
    host.uiContainer?.classList.toggle('obs-touch-only', !shortcutsSupported)
  }

  syncTouchOnlyState(isKeyboardShortcutsUiSupported())
  const unsubscribeCapabilities = subscribeViewportCapabilities(
    ({ shortcutsUiSupported, isMobileView }) => {
      syncTouchOnlyState(shortcutsUiSupported)
      if (isMobileView) {
        host.performanceMonitor?.hideTelemetryTooltip?.()
      } else {
        host.minimap?.invalidate?.()
      }
      host.controlCenter?.syncSwitches()
      if (host.headerSlotsContainer) {
        HeaderSlotsManager.renderSlots(
          host.headerSlotsContainer,
          host as unknown as HeaderSlotUIContext,
        )
      }
      host.syncMobileCardCameraFraming?.()
    },
  )

  const onWindowResize = (): void => {
    host.syncMobileCardCameraFraming?.()
  }

  window.addEventListener('tour-focus', onTourFocus)
  window.addEventListener('jump-to-date', onJumpToDate)
  window.addEventListener('select-celestial-body', onSelectCelestialBody)
  window.addEventListener('resize', onWindowResize)

  return {
    dispose: (): void => {
      unsubscribeMeasureMode()
      unsubscribeMeasureTargets()
      unsubscribeCapabilities()
      if (typeof window !== 'undefined') {
        window.removeEventListener('tour-focus', onTourFocus)
        window.removeEventListener('jump-to-date', onJumpToDate)
        window.removeEventListener('select-celestial-body', onSelectCelestialBody)
        window.removeEventListener('resize', onWindowResize)
      }
    },
  }
}
