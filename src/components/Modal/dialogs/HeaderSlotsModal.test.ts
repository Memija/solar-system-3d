import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { HeaderSlotsManager } from '../../Header/HeaderSlotsManager'
import type { UIManager } from '../../UIManager'
import { Modal } from '../Modal'
import { openHeaderSlotsCustomizer, toggleHeaderSlotsCustomizer } from './HeaderSlotsModal'

function createMockUi(container: HTMLElement): {
  ui: UIManager
  headerSlotsModal: Modal
  headerSlotsContainer: HTMLElement
  playTick: ReturnType<typeof vi.fn>
  syncTrigger: ReturnType<typeof vi.fn>
} {
  const headerSlotsModal = new Modal(container, {
    enableAudioGuide: false,
    autoReRenderOnLanguageChange: false,
  })
  const headerSlotsContainer = document.createElement('div')
  container.appendChild(headerSlotsContainer)
  const playTick = vi.fn()
  const syncTrigger = vi.fn()

  const ui = {
    _headerSlotsModal: headerSlotsModal,
    headerSlotsModal,
    _shortcutsModal: null,
    _eventModal: null,
    headerSlotsContainer,
    audioManager: { playTick },
    syncHeaderSlotsTriggerState: syncTrigger,
    closeLangDropdown: vi.fn(),
  } as unknown as UIManager

  return { ui, headerSlotsModal, headerSlotsContainer, playTick, syncTrigger }
}

describe('HeaderSlotsModal', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    window.localStorage.clear()
    i18n.setLanguage('en')
    HeaderSlotsManager.resetDefaults()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    HeaderSlotsManager.resetDefaults()
    window.localStorage.clear()
    container.remove()
    i18n.setLanguage('en')
  })

  it('toggles open/closed, wires checkboxes, cards, limit enforcement, reset, and done actions', () => {
    const { ui, headerSlotsModal, playTick, syncTrigger } = createMockUi(container)
    vi.spyOn(HeaderSlotsManager, 'renderSlots').mockImplementation(() => {})

    // Toggle opens customizer
    toggleHeaderSlotsCustomizer(ui)
    expect(headerSlotsModal.isOpen).toBe(true)
    expect(syncTrigger).toHaveBeenCalledTimes(1)

    const content = headerSlotsModal.contentElement
    expect(content.querySelector('#slotsCounterBadge')?.textContent).toContain(
      `${HeaderSlotsManager.getActiveSlotIds().length}`,
    )

    // Locked slot (cinematicTour) ignores card click and restores checked on direct change
    const tourCard = content.querySelector<HTMLElement>(
      '.slot-config-card[data-slot-id="cinematicTour"]',
    )!
    const tourInput = tourCard.querySelector<HTMLInputElement>('.slot-toggle-input')!
    expect(tourInput.disabled).toBe(true)
    tourCard.click()
    tourInput.checked = false
    tourInput.onchange?.(new Event('change'))
    expect(tourInput.checked).toBe(true)

    // Clicking a non-locked inactive card adds the slot and updates active state
    const orbitsCard = content.querySelector<HTMLElement>(
      '.slot-config-card[data-slot-id="showOrbits"]',
    )!
    const orbitsInput = orbitsCard.querySelector<HTMLInputElement>('.slot-toggle-input')!
    expect(orbitsInput.checked).toBe(false)
    orbitsCard.click()
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(true)
    expect(orbitsCard.classList.contains('is-active')).toBe(true)
    expect(playTick).toHaveBeenCalled()

    // Clicking inside .sci-switch on card does not double-toggle via card.onclick
    const switchEl = orbitsCard.querySelector<HTMLElement>('.sci-switch')!
    switchEl.click()
    // Direct uncheck via checkbox removes the slot
    orbitsInput.checked = false
    orbitsInput.dispatchEvent(new Event('change'))
    expect(HeaderSlotsManager.isSlotActive('showOrbits')).toBe(false)

    // Fill slots to max limit to verify limit banner and disabled styling
    const maxSlots = HeaderSlotsManager.getMaxSlots()
    for (const slot of HeaderSlotsManager.getAvailableSlots()) {
      if (HeaderSlotsManager.getActiveSlotIds().length >= maxSlots) {
        break
      }
      HeaderSlotsManager.addSlot(slot.id)
    }
    openHeaderSlotsCustomizer(ui)
    const banner = content.querySelector<HTMLElement>('#slotsLimitBanner')!
    expect(banner.style.display).toBe('flex')
    expect(content.querySelector('#slotsCounterBadge')?.classList.contains('is-at-limit')).toBe(
      true,
    )

    // Trying to force-add when HeaderSlotsManager.addSlot returns false resets checkbox cleanly
    const blockedInput = content.querySelector<HTMLInputElement>(
      '.slot-config-card.is-limit-disabled .slot-toggle-input',
    )
    if (blockedInput) {
      blockedInput.checked = true
      blockedInput.onchange?.(new Event('change'))
      expect(blockedInput.checked).toBe(false)
    }

    // Reset button restores defaults in place without rebuilding the modal
    const resetBtn = content.querySelector<HTMLButtonElement>('#slotsResetBtn')!
    resetBtn.click()
    expect(banner.style.display).toBe('none')
    expect(content.querySelector('#slotsResetBtn')).toBe(resetBtn)

    // Done button hides modal
    content.querySelector<HTMLButtonElement>('#slotsDoneBtn')!.click()
    expect(headerSlotsModal.isOpen).toBe(false)

    // Toggle when already open hides it cleanly
    openHeaderSlotsCustomizer(ui)
    expect(headerSlotsModal.isOpen).toBe(true)
    toggleHeaderSlotsCustomizer(ui)
    expect(headerSlotsModal.isOpen).toBe(false)

    headerSlotsModal.dispose()
  })

  it('handles unresolved translation fallbacks and stubbed Modal.show without onAfterShow gracefully', () => {
    const { ui, headerSlotsModal } = createMockUi(container)
    vi.spyOn(i18n, 't').mockImplementation((key) => key)

    openHeaderSlotsCustomizer(ui)
    expect(
      headerSlotsModal.contentElement.querySelector('#slotsCounterBadge .counter-text')
        ?.textContent,
    ).toBe(
      `${HeaderSlotsManager.getActiveSlotIds().length} / ${HeaderSlotsManager.getMaxSlots()} active slots`,
    )

    // When show() is stubbed without calling onAfterShow, fallback still wires controls once
    vi.spyOn(headerSlotsModal, 'show').mockImplementation((data) => {
      headerSlotsModal.isOpen = true
      headerSlotsModal.contentElement.innerHTML = data.description || ''
    })
    openHeaderSlotsCustomizer(ui)
    expect(
      headerSlotsModal.contentElement.querySelector<HTMLButtonElement>('#slotsDoneBtn')?.onclick,
    ).toBeTypeOf('function')

    headerSlotsModal.dispose()
  })
})
