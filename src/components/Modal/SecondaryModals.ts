import { i18n } from '../../i18n'
import type { HeaderSlotCategory, HeaderSlotUIContext, SvgIconName } from '../../types'
import { stripLeadingEmoji, svgIcon } from '../../utils/ui/svg-icons'
import { HeaderSlotsManager, stripShortcutFromLabel } from '../Header/HeaderSlotsManager'
import type { UIManager } from '../UIManager'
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

function dismissCompetingOverlays(ui: UIManager, exclude: 'shortcuts' | 'headerSlots'): void {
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

function formatSlotsActiveText(count: number, max: number): string {
  const raw = i18n.t('ui.slotsActive', { count: String(count), max: String(max) })
  return raw && raw !== 'ui.slotsActive' ? raw : `${count} / ${max} active slots`
}

function formatSlotsLimitText(max: number): string {
  const raw = i18n.t('ui.slotsLimitReached', { max: String(max) })
  return raw && raw !== 'ui.slotsLimitReached'
    ? raw
    : `Maximum of ${max} quick-access slots reached — remove a slot first`
}

function getSlotSwitchTitle(
  isLocked: boolean,
  isActive: boolean,
  isLimitBlocked: boolean,
  maxSlots: number,
): string {
  if (isLocked) {
    const val = i18n.t('ui.permanentSlotDesc')
    return val && val !== 'ui.permanentSlotDesc'
      ? val
      : 'Permanently pinned to header (cannot be removed)'
  }
  if (isActive) {
    const val = i18n.t('ui.removeSlot')
    return val && val !== 'ui.removeSlot' ? val : 'Remove from header'
  }
  if (isLimitBlocked) {
    return formatSlotsLimitText(maxSlots)
  }
  const val = i18n.t('ui.addSlot')
  return val && val !== 'ui.addSlot' ? val : 'Add to header'
}

export function toggleHeaderSlotsCustomizer(ui: UIManager): void {
  const isCurrentlyOpen = isLazyModalOpen(ui, '_headerSlotsModal', 'headerSlotsModal')
  if (isCurrentlyOpen) {
    ui.headerSlotsModal.hide()
    ui.syncHeaderSlotsTriggerState?.()
    return
  }
  openHeaderSlotsCustomizer(ui)
}

function buildHeaderSlotsHtml(ui: UIManager): string {
  const availableSlots = HeaderSlotsManager.getAvailableSlots()
  const currentActive = HeaderSlotsManager.getActiveSlotIds()
  const maxSlots = HeaderSlotsManager.getMaxSlots()
  const isAtLimit = currentActive.length >= maxSlots
  const slotContext = asSlotContext(ui)

  const categories: Array<{
    id: HeaderSlotCategory
    icon: SvgIconName
    titleKey: string
    defaultTitle: string
  }> = [
    {
      id: 'camera',
      icon: 'camera',
      titleKey: 'ui.cameraCategory',
      defaultTitle: 'Camera Controls',
    },
    { id: 'optics', icon: 'optics', titleKey: 'ui.opticsCategory', defaultTitle: 'Optics & Scale' },
    {
      id: 'layers',
      icon: 'layers',
      titleKey: 'ui.layersCategory',
      defaultTitle: 'Celestial Layers',
    },
    {
      id: 'tools',
      icon: 'system',
      titleKey: 'ui.toolsCategory',
      defaultTitle: 'Observatory Instruments',
    },
  ]

  const activeText = formatSlotsActiveText(currentActive.length, maxSlots)
  const limitReachedText = formatSlotsLimitText(maxSlots)

  let html = `
    <div class="header-slots-customizer-modal">
      <div class="slots-modal-header-desc">
        <p class="slots-desc-text">${i18n.t('ui.slotsDescription') || 'Pin and organize your favorite tools, optics settings, and celestial layers directly to the observatory header bar for instant 1-click access.'}</p>
        <div class="slots-active-counter ${isAtLimit ? 'is-at-limit' : ''}" id="slotsCounterBadge">
          <span class="slots-live-dot">●</span>
          <span class="counter-text">${activeText}</span>
        </div>
      </div>
      <div class="slots-limit-banner" id="slotsLimitBanner" role="status" aria-live="polite">
        <span class="slots-limit-icon">${svgIcon('info')}</span>
        <span class="slots-limit-text">${limitReachedText}</span>
      </div>
  `

  categories.forEach((cat) => {
    const slotsInCat = availableSlots.filter((slot) => slot.category === cat.id)
    if (slotsInCat.length === 0) {
      return
    }

    const activeInCat = slotsInCat.filter((slot) => currentActive.includes(slot.id)).length
    const catTitle = stripLeadingEmoji(i18n.t(cat.titleKey) || cat.defaultTitle)
    html += `
      <div class="slots-category-section" data-cat-id="${cat.id}">
        <div class="slots-category-header">
          <h3 class="slots-category-title">${svgIcon(cat.icon)} <span>${catTitle}</span></h3>
          <span class="category-pinned-pill" data-cat-counter="${cat.id}">${activeInCat} / ${slotsInCat.length}</span>
        </div>
        <div class="slots-grid">
    `

    slotsInCat.forEach((slot) => {
      const isActive = currentActive.includes(slot.id)
      const rawLabel = i18n.t(slot.labelKey) || slot.id
      const label = stripLeadingEmoji(stripShortcutFromLabel(rawLabel))
      const icon = typeof slot.icon === 'function' ? slot.icon(slotContext) : slot.icon
      const isLocked = !HeaderSlotsManager.isSlotRemovable(slot.id)
      const isLimitBlocked = !isLocked && !isActive && isAtLimit
      const isDisabled = isLocked || isLimitBlocked
      const switchTitle = getSlotSwitchTitle(isLocked, isActive, isLimitBlocked, maxSlots)

      html += `
        <div class="slot-config-card ${isActive ? 'is-active' : ''} ${isLocked ? 'is-locked' : ''} ${isLimitBlocked ? 'is-limit-disabled' : ''}" data-slot-id="${slot.id}" ${isLocked ? 'data-locked="true"' : ''} ${isLimitBlocked ? `title="${switchTitle}"` : ''}>
          <div class="slot-card-left">
            <span class="slot-card-icon">${icon}</span>
            <div class="slot-card-details">
              <span class="slot-card-name" title="${label}">${label}</span>
              ${slot.shortcut ? `<kbd class="ctrl-kbd-badge">${slot.shortcut}</kbd>` : ''}
              ${isLocked ? `<span class="slot-locked-badge" title="${switchTitle}">${svgIcon('lock')}</span>` : ''}
            </div>
          </div>
          <label class="sci-switch ${isDisabled ? 'is-disabled' : ''}" title="${switchTitle}">
            <input type="checkbox" class="slot-toggle-input" data-slot-id="${slot.id}" aria-label="${label}" ${isActive ? 'checked' : ''} ${isDisabled ? 'disabled aria-disabled="true"' : ''} />
            <span class="sci-slider"></span>
          </label>
        </div>
      `
    })

    html += `
        </div>
      </div>
    `
  })

  html += `
      <div class="slots-modal-footer">
        <button type="button" class="slot-footer-btn reset-btn" id="slotsResetBtn">
          ${svgIcon('reset')} <span>${i18n.t('ui.resetSlots') || 'Reset to Defaults'}</span>
        </button>
        <button type="button" class="slot-footer-btn done-btn" id="slotsDoneBtn">
          ${svgIcon('check')} <span>${i18n.t('ui.close') || 'Done'}</span>
        </button>
      </div>
    </div>
  `

  return html
}

export function openHeaderSlotsCustomizer(ui: UIManager): void {
  dismissCompetingOverlays(ui, 'headerSlots')

  ui.headerSlotsModal.show({
    name: stripLeadingEmoji(i18n.t('ui.headerSlots') || 'Header Quick Access'),
    titleIcon: 'system',
    hideAudioGuide: true,
    description: buildHeaderSlotsHtml(ui),
    onAfterShow: () => wireHeaderSlotsModalEvents(ui),
  })

  wireHeaderSlotsModalEvents(ui)
  ui.syncHeaderSlotsTriggerState?.()
}

function syncSlotsModalState(modalContent: HTMLElement): void {
  const currentActive = HeaderSlotsManager.getActiveSlotIds()
  const maxSlots = HeaderSlotsManager.getMaxSlots()
  const isAtLimit = currentActive.length >= maxSlots

  const counterBadge = modalContent.querySelector<HTMLElement>('#slotsCounterBadge')
  if (counterBadge) {
    counterBadge.classList.toggle('is-at-limit', isAtLimit)
    const text = formatSlotsActiveText(currentActive.length, maxSlots)
    counterBadge.innerHTML = `<span class="slots-live-dot">●</span> <span class="counter-text">${text}</span>`
  }

  const limitBanner = modalContent.querySelector<HTMLElement>('#slotsLimitBanner')
  if (limitBanner) {
    limitBanner.style.display = isAtLimit ? 'flex' : 'none'
    const limitTextEl = limitBanner.querySelector<HTMLElement>('.slots-limit-text')
    if (limitTextEl) {
      limitTextEl.textContent = formatSlotsLimitText(maxSlots)
    }
  }

  const cards = modalContent.querySelectorAll<HTMLElement>('.slot-config-card')
  cards.forEach((card) => {
    const slotId = card.dataset.slotId
    if (!slotId) {
      return
    }
    const isLocked = !HeaderSlotsManager.isSlotRemovable(slotId)
    const isActive = currentActive.includes(slotId)
    const isLimitBlocked = !isLocked && !isActive && isAtLimit
    const isDisabled = isLocked || isLimitBlocked
    const switchTitle = getSlotSwitchTitle(isLocked, isActive, isLimitBlocked, maxSlots)

    card.classList.toggle('is-active', isActive)
    card.classList.toggle('is-limit-disabled', isLimitBlocked)
    if (isLimitBlocked) {
      card.title = switchTitle
    } else {
      card.removeAttribute('title')
    }

    const switchEl = card.querySelector<HTMLElement>('.sci-switch')
    if (switchEl) {
      switchEl.classList.toggle('is-disabled', isDisabled)
      switchEl.title = switchTitle
    }

    const input = card.querySelector<HTMLInputElement>('.slot-toggle-input')
    if (input) {
      input.checked = isActive
      input.disabled = isDisabled
      if (isDisabled) {
        input.setAttribute('aria-disabled', 'true')
      } else {
        input.removeAttribute('aria-disabled')
      }
    }
  })

  const catSections = modalContent.querySelectorAll<HTMLElement>('.slots-category-section')
  catSections.forEach((catSection) => {
    const catCounter = catSection.querySelector<HTMLElement>('.category-pinned-pill')
    if (catCounter) {
      const catActiveCount = catSection.querySelectorAll('.slot-config-card.is-active').length
      const catTotal = catSection.querySelectorAll('.slot-config-card').length
      catCounter.textContent = `${catActiveCount} / ${catTotal}`
    }
  })
}

function wireHeaderSlotsModalEvents(ui: UIManager): void {
  const modalContent = ui.headerSlotsModal.contentElement
  if (!modalContent) {
    return
  }

  syncSlotsModalState(modalContent)

  const checkboxes = modalContent.querySelectorAll<HTMLInputElement>('.slot-toggle-input')
  checkboxes.forEach((input) => {
    input.onchange = () => {
      const slotId = input.dataset.slotId
      if (!slotId) {
        return
      }

      if (!HeaderSlotsManager.isSlotRemovable(slotId)) {
        input.checked = true
        return
      }

      if (input.checked) {
        const added = HeaderSlotsManager.addSlot(slotId)
        if (!added) {
          input.checked = false
          syncSlotsModalState(modalContent)
          return
        }
      } else {
        HeaderSlotsManager.removeSlot(slotId)
      }

      syncSlotsModalState(modalContent)

      if (ui.headerSlotsContainer) {
        HeaderSlotsManager.renderSlots(ui.headerSlotsContainer, asSlotContext(ui))
      }

      ui.audioManager?.playTick?.()
    }
  })

  const cards = modalContent.querySelectorAll<HTMLElement>('.slot-config-card')
  cards.forEach((card) => {
    card.onclick = (e) => {
      if ((e.target as HTMLElement).closest('.sci-switch')) {
        return
      }
      const slotId = card.dataset.slotId
      if (slotId && !HeaderSlotsManager.isSlotRemovable(slotId)) {
        return
      }
      const input = card.querySelector<HTMLInputElement>('.slot-toggle-input')
      if (input && !input.disabled) {
        input.checked = !input.checked
        if (input.onchange) {
          input.onchange(new Event('change'))
        } else {
          input.dispatchEvent(new Event('change'))
        }
      }
    }
  })

  const resetBtn = modalContent.querySelector<HTMLButtonElement>('#slotsResetBtn')
  if (resetBtn) {
    resetBtn.onclick = () => {
      HeaderSlotsManager.resetDefaults()
      if (ui.headerSlotsContainer) {
        HeaderSlotsManager.renderSlots(ui.headerSlotsContainer, asSlotContext(ui))
      }
      ui.audioManager?.playTick?.()
      openHeaderSlotsCustomizer(ui)
    }
  }

  const doneBtn = modalContent.querySelector<HTMLButtonElement>('#slotsDoneBtn')
  if (doneBtn) {
    doneBtn.onclick = () => {
      ui.headerSlotsModal.hide()
      ui.syncHeaderSlotsTriggerState?.()
      ui.audioManager?.playTick?.()
    }
  }
}
