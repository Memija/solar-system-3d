export type { UIHeaderBuildOptions, UIHeaderElements } from './header/UIHeaderBuilder'
export {
  buildObservatoryHeader,
  getTargetIcon,
  updateTargetPillDisplay,
} from './header/UIHeaderBuilder'
export type { UILanguageSwitcherHandle } from './header/UILanguageSwitcher'
export { createLanguageSwitcher } from './header/UILanguageSwitcher'
export type { UISelectionControllerHost } from './header/UISelectionController'
export { UISelectionController } from './header/UISelectionController'
export type { CelestialSelectOption } from './header/UISelectionOptions'
export {
  CELESTIAL_CATEGORY_KEYS,
  collectBodyOptions,
  resolveTargetType,
  toModalData,
} from './header/UISelectionOptions'
export type { UIJourneyHudHost } from './hud/UIJourneyHud'
export { UIJourneyHud } from './hud/UIJourneyHud'
export type { UIMeasureHudHost } from './hud/UIMeasureHud'
export { UIMeasureHud } from './hud/UIMeasureHud'
export { getOrbitalVelocity, UITelemetryTicker } from './transport/UITelemetryTicker'
export type { UITransportDeckHost } from './transport/UITransportDeck'
export { UI_SPEED_TIERS, UITransportDeck } from './transport/UITransportDeck'
export type {
  TransportDeckDomOptions,
  TransportDeckElements,
} from './transport/UITransportDeckBuilder'
export { buildTransportDeckDom } from './transport/UITransportDeckBuilder'
export type { UIActionHost, UILanguageSyncDeps } from './UIActionHandlers'
export {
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
export type { UIEventBindingsHost } from './UIEventBindings'
export { bindUIEvents } from './UIEventBindings'
export type {
  UIDisposableResources,
  UIOverlayHudHost,
  UIShellHandles,
  UIShellHost,
  UIShellMountOptions,
} from './UILifecycle'
export {
  bindCanvasPointerTap,
  createOverlayHuds,
  mountUIShell,
  teardownUIResources,
} from './UILifecycle'
export { UIManager } from './UIManager'
export type { UIModalRegistryHost } from './UIModalFactory'
export {
  computeMobileCardCameraOffset,
  createEventModal,
  createHeaderSlotsModal,
  createPrimaryModal,
  createShortcutsModal,
  escapeHtml,
  findCelestialDataByName,
  getFocusedBodyName,
  isFastOrbiterData,
  showEventImpactModal,
  UIModalRegistry,
} from './UIModalFactory'
