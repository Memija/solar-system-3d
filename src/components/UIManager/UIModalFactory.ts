import type { CelestialModalData } from '../../types'
import { isMobileViewport } from '../../utils/ui/device-capabilities'
import type { CustomModalData } from '../Modal'
import { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'

interface CelestialHierarchyNode {
  data?: CelestialModalData
  moons?: CelestialHierarchyNode[]
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function findInHierarchy(
  nodes: CelestialHierarchyNode[],
  targetName: string,
): CelestialModalData | null {
  for (const node of nodes) {
    if (node.data?.name === targetName) {
      return node.data
    }
    if (node.moons && node.moons.length > 0) {
      const moonMatch = findInHierarchy(node.moons, targetName)
      if (moonMatch) {
        return moonMatch
      }
    }
  }
  return null
}

/**
 * Looks up celestial body, moon, comet, or spacecraft metadata by canonical name.
 */
export function findCelestialDataByName(
  sceneManager: SceneManager,
  targetName: string,
): CelestialModalData | null {
  const fromPlanets = findInHierarchy(
    sceneManager.planets as unknown as CelestialHierarchyNode[],
    targetName,
  )
  if (fromPlanets) {
    return fromPlanets
  }

  const comet = sceneManager.comets.find((c) => c.data.name === targetName)
  if (comet) {
    return comet.data
  }

  const spacecraft = sceneManager.spacecrafts.find((s) => s.data.name === targetName)
  if (spacecraft) {
    return spacecraft.data
  }

  return null
}

export function getFocusedBodyName(sceneManager: SceneManager): string | undefined {
  const focused = sceneManager.focusedBody
  if (focused && 'data' in focused && focused.data?.name) {
    return focused.data.name
  }
  return undefined
}

export function isFastOrbiterData(data: CelestialModalData | CustomModalData): boolean {
  if (!('targetBody' in data) || !data.targetBody || data.escaping) {
    return false
  }
  const isCloseEarthOrbiter =
    data.targetBody === 'Earth' && 'distance' in data && data.distance < 10
  const isShortPeriodOrbiter =
    'period' in data && typeof data.period === 'number' && data.period > 0 && data.period <= 0.15
  return isCloseEarthOrbiter || isShortPeriodOrbiter
}

export function showEventImpactModal(
  eventModal: Modal,
  name: string,
  impact: string,
  isJourneyToast?: boolean,
): void {
  if (isJourneyToast !== undefined) {
    eventModal.modalElement.classList.toggle('journey-event-toast', isJourneyToast)
  }
  eventModal.show({
    name,
    description: `<div class="event-impact-callout">${escapeHtml(impact)}</div>`,
  })
}

export interface PrimaryModalCallbacks {
  onShow?: () => void
  onHide?: () => void
  onSheetStateChange?: () => void
}

/**
 * Computes the Three.js camera `setViewOffset` pixel shift needed so a focused 3D object
 * remains centered inside the unobstructed viewport area on mobile (above a portrait
 * bottom sheet or to the left of a landscape side sheet).
 *
 * Returns `{ x: 0, y: 0 }` on desktop viewports or when the dossier card is not visible.
 */
export function computeMobileCardCameraOffset(
  uiContainer: HTMLElement,
  modalElement: HTMLElement | null,
): { x: number; y: number } {
  if (!modalElement || !isMobileViewport()) {
    return { x: 0, y: 0 }
  }
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 0
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 0
  if (viewportW <= 0 || viewportH <= 0) {
    return { x: 0, y: 0 }
  }

  const cardRect = modalElement.getBoundingClientRect()
  if (cardRect.width <= 0 || cardRect.height <= 0) {
    return { x: 0, y: 0 }
  }

  const headerRect = uiContainer
    .querySelector<HTMLElement>('.observatory-header-bar')
    ?.getBoundingClientRect()
  const tickerEl = uiContainer.querySelector<HTMLElement>('.sim-telemetry-ticker')
  const tickerRect =
    tickerEl && tickerEl.style.display !== 'none' ? tickerEl.getBoundingClientRect() : null
  const topInset = Math.max(headerRect?.bottom ?? 0, tickerRect?.bottom ?? 0)

  const isSideDocked =
    viewportH <= 500 && viewportW > viewportH && cardRect.width < viewportW * 0.75
  if (isSideDocked) {
    const offsetX = Math.min(cardRect.width / 2, viewportW * 0.25)
    const offsetY = -Math.min(topInset / 2, viewportH * 0.1)
    return { x: offsetX, y: offsetY }
  }

  const rawOffsetY = (cardRect.height - topInset) / 2
  const maxOffsetY = viewportH * 0.34
  return {
    x: 0,
    y: Math.max(0, Math.min(rawOffsetY, maxOffsetY)),
  }
}

export function createPrimaryModal(
  uiContainer: HTMLElement,
  getSimDate: () => Date | null | undefined,
  callbacks?: PrimaryModalCallbacks,
): Modal {
  return new Modal(uiContainer, {
    contentId: 'modal-content',
    getSimDate,
    onShow: callbacks?.onShow,
    onHide: callbacks?.onHide,
    onSheetStateChange: callbacks?.onSheetStateChange,
  })
}

export function createEventModal(uiContainer: HTMLElement): Modal {
  const modal = new Modal(uiContainer, { contentId: 'event-modal-content' })
  modal.modalElement.classList.add('obs-dialog-modal', 'obs-event-modal')
  return modal
}

export function createShortcutsModal(uiContainer: HTMLElement, onHide: () => void): Modal {
  const modal = new Modal(uiContainer, {
    enableAudioGuide: false,
    autoReRenderOnLanguageChange: false,
    contentId: 'shortcuts-modal-content',
    onHide,
  })
  modal.modalElement.classList.add('obs-dialog-modal', 'obs-shortcuts-modal')
  return modal
}

export function createHeaderSlotsModal(uiContainer: HTMLElement, onHide: () => void): Modal {
  const modal = new Modal(uiContainer, {
    enableAudioGuide: false,
    autoReRenderOnLanguageChange: false,
    contentId: 'header-slots-modal-content',
    onHide,
  })
  modal.modalElement.classList.add('obs-dialog-modal', 'obs-header-slots-modal')
  return modal
}

export interface UIModalRegistryHost {
  uiContainer: HTMLElement
  sceneManager: SceneManager
  onShortcutsHide: () => void
  getSlotAddButton: () => HTMLButtonElement | null
}

/**
 * Owns lazy instantiation, mobile viewport framing sync, header trigger state sync,
 * and disposal for the four observatory modals (primary dossier, event, shortcuts, header slots).
 */
export class UIModalRegistry {
  private readonly host: UIModalRegistryHost
  private _primary: Modal | null = null
  private _event: Modal | null = null
  private _shortcuts: Modal | null = null
  private _headerSlots: Modal | null = null

  constructor(host: UIModalRegistryHost) {
    this.host = host
  }

  public get primary(): Modal | null {
    return this._primary
  }

  public get event(): Modal | null {
    return this._event
  }

  public get shortcuts(): Modal | null {
    return this._shortcuts
  }

  public get headerSlots(): Modal | null {
    return this._headerSlots
  }

  public getPrimary(): Modal {
    if (!this._primary) {
      this._primary = createPrimaryModal(
        this.host.uiContainer,
        () => this.host.sceneManager?.simDate,
        {
          onShow: () => this.syncMobileFraming(),
          onHide: () => this.syncMobileFraming(),
          onSheetStateChange: () => this.syncMobileFraming(),
        },
      )
    }
    return this._primary
  }

  public getEvent(): Modal {
    if (!this._event) {
      this._event = createEventModal(this.host.uiContainer)
    }
    return this._event
  }

  public getShortcuts(): Modal {
    if (!this._shortcuts) {
      this._shortcuts = createShortcutsModal(this.host.uiContainer, () =>
        this.host.onShortcutsHide(),
      )
    }
    return this._shortcuts
  }

  public getHeaderSlots(): Modal {
    if (!this._headerSlots) {
      this._headerSlots = createHeaderSlotsModal(this.host.uiContainer, () =>
        this.syncHeaderSlotsTriggerState(),
      )
    }
    return this._headerSlots
  }

  public getActiveOverlays(): {
    shortcutsModal: Modal | null
    headerSlotsModal: Modal | null
    eventModal: Modal | null
    primaryModal: Modal | null
  } {
    return {
      shortcutsModal: this._shortcuts,
      headerSlotsModal: this._headerSlots,
      eventModal: this._event,
      primaryModal: this._primary,
    }
  }

  public showPrimary(data: CelestialModalData | CustomModalData): void {
    this._event?.hide()
    this.getPrimary().show(data)
    this.syncMobileFraming()
  }

  public syncMobileFraming(): void {
    const isCardOpen = Boolean(this._primary?.isOpen)
    const offset = isCardOpen
      ? computeMobileCardCameraOffset(this.host.uiContainer, this._primary?.modalElement ?? null)
      : { x: 0, y: 0 }
    this.host.sceneManager?.setViewportFramingOffset?.(offset.x, offset.y)
  }

  public syncHeaderSlotsTriggerState(): void {
    const isOpen = Boolean(this._headerSlots?.isOpen)
    const btn =
      this.host.getSlotAddButton() ||
      this.host.uiContainer?.querySelector<HTMLButtonElement>('#hudSlotAddBtn')
    if (btn) {
      btn.classList.toggle('active', isOpen)
      btn.setAttribute('aria-expanded', String(isOpen))
    }
  }

  public dispose(): void {
    this._shortcuts?.dispose()
    this._headerSlots?.dispose()
    this._primary?.dispose()
    this._event?.dispose()
    this._shortcuts = null
    this._headerSlots = null
    this._primary = null
    this._event = null
  }
}
