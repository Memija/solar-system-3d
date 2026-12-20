import { i18n } from '../../../i18n'
import type { HeaderSlotUIContext } from '../../../types'
import { stripLeadingEmoji } from '../../../utils/ui/svg-icons'
import { HeaderSlotsManager } from '../../Header/HeaderSlotsManager'
import type { UIManager } from '../../UIManager'
import { buildShortcutsContentHtml } from './ShortcutsModalContent'

interface ModalStateLike {
  isOpen?: boolean
}

interface InternalModalFields {
  _modal?: ModalStateLike | null
  _eventModal?: ModalStateLike | null
  _shortcutsModal?: ModalStateLike | null
  _headerSlotsModal?: ModalStateLike | null
  modal?: ModalStateLike | null
  eventModal?: ModalStateLike | null
  shortcutsModal?: ModalStateLike | null
  headerSlotsModal?: ModalStateLike | null
}

export type LazyModalPrivateKey = '_modal' | '_eventModal' | '_shortcutsModal' | '_headerSlotsModal'

export type LazyModalPublicKey = 'modal' | 'eventModal' | 'shortcutsModal' | 'headerSlotsModal'

/**
 * Checks whether a lazily-instantiated modal on UIManager is open without
 * triggering its getter if the backing private field is still null.
 */
export function isLazyModalOpen(
  ui: object | null | undefined,
  privateKey: LazyModalPrivateKey,
  publicKey: LazyModalPublicKey,
): boolean {
  if (!ui) {
    return false
  }
  const holder = ui as InternalModalFields
  if (privateKey in holder) {
    return Boolean(holder[privateKey]?.isOpen)
  }
  return Boolean(holder[publicKey]?.isOpen)
}

function asSlotContext(ui: UIManager): HeaderSlotUIContext {
  return ui as unknown as HeaderSlotUIContext
}

export function dismissCompetingOverlays(
  ui: UIManager,
  exclude: 'shortcuts' | 'headerSlots',
): void {
  ui.closeLangDropdown?.()
  if (ui.customDatePicker?.isOpen) {
    ui.customDatePicker.closePopup()
  }
  if (exclude !== 'headerSlots' && isLazyModalOpen(ui, '_headerSlotsModal', 'headerSlotsModal')) {
    ui.headerSlotsModal.hide()
  }
  if (exclude !== 'shortcuts' && isLazyModalOpen(ui, '_shortcutsModal', 'shortcutsModal')) {
    ui.shortcutsModal.hide()
  }
  if (isLazyModalOpen(ui, '_eventModal', 'eventModal')) {
    ui.eventModal.hide()
  }
  if (ui.controlCenter?.isOpen) {
    ui.controlCenter.close()
  }
}

/**
 * Renders and wires the Keyboard Shortcuts Cheatsheet modal.
 */
export function toggleShortcutsModal(ui: UIManager): void {
  const isCurrentlyOpen = isLazyModalOpen(ui, '_shortcutsModal', 'shortcutsModal')
  if (isCurrentlyOpen) {
    ui.shortcutsModal.hide()
    if (ui.headerSlotsContainer) {
      HeaderSlotsManager.updateSlotStates(ui.headerSlotsContainer, asSlotContext(ui))
    }
    return
  }

  dismissCompetingOverlays(ui, 'shortcuts')

  ui.shortcutsModal.show({
    name: stripLeadingEmoji(i18n.t('shortcuts.title')),
    titleIcon: 'shortcuts',
    description: buildShortcutsContentHtml(),
  })

  if (ui.headerSlotsContainer) {
    HeaderSlotsManager.updateSlotStates(ui.headerSlotsContainer, asSlotContext(ui))
  }
}
