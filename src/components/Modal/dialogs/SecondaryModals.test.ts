import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { HeaderSlotsManager } from '../../Header/HeaderSlotsManager'
import type { UIManager } from '../../UIManager'
import { Modal } from '../Modal'
import { dismissCompetingOverlays, isLazyModalOpen, toggleShortcutsModal } from './SecondaryModals'

describe('SecondaryModals', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    container.remove()
    i18n.setLanguage('en')
  })

  it('checks lazy modal open state safely without triggering getters on private fields', () => {
    expect(isLazyModalOpen(null, '_modal', 'modal')).toBe(false)
    expect(isLazyModalOpen(undefined, '_modal', 'modal')).toBe(false)

    const getterSpy = vi.fn(() => ({ isOpen: true }))
    const objWithPrivate = {
      _shortcutsModal: null,
      get shortcutsModal() {
        return getterSpy()
      },
    }
    expect(isLazyModalOpen(objWithPrivate, '_shortcutsModal', 'shortcutsModal')).toBe(false)
    expect(getterSpy).not.toHaveBeenCalled()

    const objWithOpenPrivate = { _eventModal: { isOpen: true } }
    expect(isLazyModalOpen(objWithOpenPrivate, '_eventModal', 'eventModal')).toBe(true)

    const objWithPublicOnly = { modal: { isOpen: true } }
    expect(isLazyModalOpen(objWithPublicOnly, '_modal', 'modal')).toBe(true)
  })

  it('dismisses competing overlays except the excluded modal', () => {
    const closeLangDropdown = vi.fn()
    const closePopup = vi.fn()
    const hideHeaderSlots = vi.fn()
    const hideShortcuts = vi.fn()
    const hideEvent = vi.fn()
    const closeControlCenter = vi.fn()

    const ui = {
      closeLangDropdown,
      customDatePicker: { isOpen: true, closePopup },
      _headerSlotsModal: { isOpen: true },
      headerSlotsModal: { hide: hideHeaderSlots },
      _shortcutsModal: { isOpen: true },
      shortcutsModal: { hide: hideShortcuts },
      _eventModal: { isOpen: true },
      eventModal: { hide: hideEvent },
      controlCenter: { isOpen: true, close: closeControlCenter },
    } as unknown as UIManager

    dismissCompetingOverlays(ui, 'shortcuts')
    expect(closeLangDropdown).toHaveBeenCalledTimes(1)
    expect(closePopup).toHaveBeenCalledTimes(1)
    expect(hideHeaderSlots).toHaveBeenCalledTimes(1)
    expect(hideShortcuts).not.toHaveBeenCalled()
    expect(hideEvent).toHaveBeenCalledTimes(1)
    expect(closeControlCenter).toHaveBeenCalledTimes(1)

    dismissCompetingOverlays(ui, 'headerSlots')
    expect(hideShortcuts).toHaveBeenCalledTimes(1)
    expect(hideHeaderSlots).toHaveBeenCalledTimes(1)
  })

  it('toggles shortcuts modal open and closed and updates header slot states', () => {
    const shortcutsModal = new Modal(container, { enableAudioGuide: false })
    const headerSlotsContainer = document.createElement('div')
    const updateStatesSpy = vi
      .spyOn(HeaderSlotsManager, 'updateSlotStates')
      .mockImplementation(() => {})

    const ui = {
      _shortcutsModal: shortcutsModal,
      shortcutsModal,
      _headerSlotsModal: null,
      _eventModal: null,
      headerSlotsContainer,
      closeLangDropdown: vi.fn(),
    } as unknown as UIManager

    toggleShortcutsModal(ui)
    expect(shortcutsModal.isOpen).toBe(true)
    expect(shortcutsModal.contentElement.querySelector('.shortcuts-guide-modal')).not.toBeNull()
    expect(updateStatesSpy).toHaveBeenCalledTimes(1)

    toggleShortcutsModal(ui)
    expect(shortcutsModal.isOpen).toBe(false)
    expect(updateStatesSpy).toHaveBeenCalledTimes(2)

    shortcutsModal.dispose()
  })
})
