import type { CelestialModalData } from '../../types'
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

export function createPrimaryModal(
  uiContainer: HTMLElement,
  getSimDate: () => Date | null | undefined,
): Modal {
  return new Modal(uiContainer, {
    contentId: 'modal-content',
    getSimDate,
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
