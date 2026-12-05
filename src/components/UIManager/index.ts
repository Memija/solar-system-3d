export type { UIActionHost, UILanguageSyncDeps } from './UIActionHandlers'
export {
  applyRealisticDistances,
  applySimDateChange,
  applyTourMode,
  pauseSimulationPreservingSpeed,
  refreshAllUILocalizations,
  restoreSavedTimeScale,
  syncModalTimeScale,
  toggleMinimapVisibility,
} from './UIActionHandlers'
export type { UIEventBindingsHost } from './UIEventBindings'
export { bindUIEvents } from './UIEventBindings'
export type { UIHeaderBuildOptions, UIHeaderElements } from './UIHeaderBuilder'
export { buildObservatoryHeader, getTargetIcon, updateTargetPillDisplay } from './UIHeaderBuilder'
export type { UIJourneyHudHost } from './UIJourneyHud'
export { UIJourneyHud } from './UIJourneyHud'
export type { UILanguageSwitcherHandle } from './UILanguageSwitcher'
export { createLanguageSwitcher } from './UILanguageSwitcher'
export { UIManager } from './UIManager'
export type { UIMeasureHudHost } from './UIMeasureHud'
export { UIMeasureHud } from './UIMeasureHud'
export {
  createEventModal,
  createHeaderSlotsModal,
  createPrimaryModal,
  createShortcutsModal,
  escapeHtml,
  findCelestialDataByName,
  getFocusedBodyName,
  isFastOrbiterData,
  showEventImpactModal,
} from './UIModalFactory'
export type { UISelectionControllerHost } from './UISelectionController'
export { UISelectionController } from './UISelectionController'
export { getOrbitalVelocity, UITelemetryTicker } from './UITelemetryTicker'
export type { UITransportDeckHost } from './UITransportDeck'
export { UI_SPEED_TIERS, UITransportDeck } from './UITransportDeck'
