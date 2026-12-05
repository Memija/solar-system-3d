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
    onAfterShow: (modal) => {
      const box = modal.contentElement.querySelector<HTMLElement>('.event-impact-callout')
      if (box) {
        box.style.padding = '10px'
        box.style.backgroundColor = 'rgba(255, 215, 0, 0.2)'
        box.style.marginBottom = '10px'
        box.style.color = 'white'
      }
    },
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
  modal.modalElement.classList.add('obs-dialog-modal')
  modal.modalElement.style.top = '50%'
  modal.modalElement.style.left = '50%'
  modal.modalElement.style.right = 'auto'
  modal.modalElement.style.transform = 'translate(-50%, -50%)'
  modal.modalElement.style.borderTop = '4px solid gold'
  return modal
}

export function createShortcutsModal(uiContainer: HTMLElement, onHide: () => void): Modal {
  const modal = new Modal(uiContainer, {
    autoReRenderOnLanguageChange: false,
    contentId: 'shortcuts-modal-content',
    onHide,
  })
  modal.modalElement.classList.add('obs-dialog-modal')
  modal.modalElement.style.top = '50%'
  modal.modalElement.style.left = '50%'
  modal.modalElement.style.right = 'auto'
  modal.modalElement.style.transform = 'translate(-50%, -50%)'
  modal.modalElement.style.maxWidth = '580px'
  modal.modalElement.style.width = '92vw'
  modal.modalElement.style.borderTop = '3px solid #38bdf8'
  return modal
}

export function createHeaderSlotsModal(uiContainer: HTMLElement, onHide: () => void): Modal {
  const modal = new Modal(uiContainer, {
    enableAudioGuide: false,
    autoReRenderOnLanguageChange: false,
    contentId: 'header-slots-modal-content',
    onHide,
  })
  modal.modalElement.classList.add('obs-dialog-modal')
  modal.modalElement.style.top = '50%'
  modal.modalElement.style.left = '50%'
  modal.modalElement.style.right = 'auto'
  modal.modalElement.style.transform = 'translate(-50%, -50%)'
  modal.modalElement.style.maxWidth = '760px'
  modal.modalElement.style.width = '94vw'
  modal.modalElement.style.maxHeight = '85vh'
  modal.modalElement.style.overflowY = 'auto'
  modal.modalElement.style.borderTop = '3px solid #38bdf8'
  modal.modalElement.style.boxShadow =
    '0 20px 50px rgba(0, 0, 0, 0.7), 0 0 30px rgba(56, 189, 248, 0.2)'
  return modal
}
