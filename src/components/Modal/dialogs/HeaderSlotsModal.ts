import { i18n } from '../../../i18n'
import type { HeaderSlotCategory, HeaderSlotUIContext, SvgIconName } from '../../../types'
import { stripLeadingEmoji, svgIcon } from '../../../utils/ui/svg-icons'
import { HeaderSlotsManager, stripShortcutFromLabel } from '../../Header/HeaderSlotsManager'
import type { UIManager } from '../../UIManager'
import { escapeAttr } from '../content/ModalFormatters'
import { dismissCompetingOverlays, isLazyModalOpen } from './SecondaryModals'

const SLOT_CATEGORIES: ReadonlyArray<{
  id: HeaderSlotCategory
  icon: SvgIconName
  titleKey: string
  defaultTitle: string
}> = [
  { id: 'camera', icon: 'camera', titleKey: 'ui.cameraCategory', defaultTitle: 'Camera Controls' },
  { id: 'optics', icon: 'optics', titleKey: 'ui.opticsCategory', defaultTitle: 'Optics & Scale' },
  { id: 'layers', icon: 'layers', titleKey: 'ui.layersCategory', defaultTitle: 'Celestial Layers' },
  {
    id: 'tools',
    icon: 'system',
    titleKey: 'ui.toolsCategory',
    defaultTitle: 'Observatory Instruments',
  },
]

function asSlotContext(ui: UIManager): HeaderSlotUIContext {
  return ui as unknown as HeaderSlotUIContext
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

  const activeText = escapeAttr(formatSlotsActiveText(currentActive.length, maxSlots))
  const limitReachedText = escapeAttr(formatSlotsLimitText(maxSlots))
  const descText = escapeAttr(
    i18n.t('ui.slotsDescription') ||
      'Pin and organize your favorite tools, optics settings, and celestial layers directly to the observatory header bar for instant 1-click access.',
  )

  let html = `
    <div class="header-slots-customizer-modal">
      <div class="slots-modal-header-desc">
        <p class="slots-desc-text">${descText}</p>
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

  SLOT_CATEGORIES.forEach((cat) => {
    const slotsInCat = availableSlots.filter((slot) => slot.category === cat.id)
    if (slotsInCat.length === 0) {
      return
    }

    const activeInCat = slotsInCat.filter((slot) => currentActive.includes(slot.id)).length
    const catTitle = escapeAttr(stripLeadingEmoji(i18n.t(cat.titleKey) || cat.defaultTitle))
    html += `
      <div class="slots-category-section" data-cat-id="${escapeAttr(cat.id)}">
        <div class="slots-category-header">
          <h3 class="slots-category-title">${svgIcon(cat.icon)} <span>${catTitle}</span></h3>
          <span class="category-pinned-pill" data-cat-counter="${escapeAttr(cat.id)}">${activeInCat} / ${slotsInCat.length}</span>
        </div>
        <div class="slots-grid">
    `

    slotsInCat.forEach((slot) => {
      const isActive = currentActive.includes(slot.id)
      const rawLabel = i18n.t(slot.labelKey) || slot.id
      const safeLabel = escapeAttr(stripLeadingEmoji(stripShortcutFromLabel(rawLabel)))
      const safeSlotId = escapeAttr(slot.id)
      const icon = typeof slot.icon === 'function' ? slot.icon(slotContext) : slot.icon
      const isLocked = !HeaderSlotsManager.isSlotRemovable(slot.id)
      const isLimitBlocked = !isLocked && !isActive && isAtLimit
      const isDisabled = isLocked || isLimitBlocked
      const safeSwitchTitle = escapeAttr(
        getSlotSwitchTitle(isLocked, isActive, isLimitBlocked, maxSlots),
      )

      html += `
        <div class="slot-config-card ${isActive ? 'is-active' : ''} ${isLocked ? 'is-locked' : ''} ${isLimitBlocked ? 'is-limit-disabled' : ''}" data-slot-id="${safeSlotId}" ${isLocked ? 'data-locked="true"' : ''} ${isLimitBlocked ? `title="${safeSwitchTitle}"` : ''}>
          <div class="slot-card-left">
            <span class="slot-card-icon">${icon}</span>
            <div class="slot-card-details">
              <span class="slot-card-name" title="${safeLabel}">${safeLabel}</span>
              ${slot.shortcut ? `<kbd class="ctrl-kbd-badge">${escapeAttr(slot.shortcut)}</kbd>` : ''}
              ${isLocked ? `<span class="slot-locked-badge" title="${safeSwitchTitle}">${svgIcon('lock')}</span>` : ''}
            </div>
          </div>
          <label class="sci-switch ${isDisabled ? 'is-disabled' : ''}" title="${safeSwitchTitle}">
            <input type="checkbox" class="slot-toggle-input" data-slot-id="${safeSlotId}" aria-label="${safeLabel}" ${isActive ? 'checked' : ''} ${isDisabled ? 'disabled aria-disabled="true"' : ''} />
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

  const resetLabel = escapeAttr(i18n.t('ui.resetSlots') || 'Reset to Defaults')
  const doneLabel = escapeAttr(i18n.t('ui.close') || 'Done')
  html += `
      <div class="slots-modal-footer">
        <button type="button" class="slot-footer-btn reset-btn" id="slotsResetBtn">
          ${svgIcon('reset')} <span>${resetLabel}</span>
        </button>
        <button type="button" class="slot-footer-btn done-btn" id="slotsDoneBtn">
          ${svgIcon('check')} <span>${doneLabel}</span>
        </button>
      </div>
    </div>
  `

  return html
}

export function openHeaderSlotsCustomizer(ui: UIManager): void {
  dismissCompetingOverlays(ui, 'headerSlots')

  let didWire = false
  const wireEvents = () => {
    didWire = true
    wireHeaderSlotsModalEvents(ui)
  }

  ui.headerSlotsModal.show({
    name: stripLeadingEmoji(i18n.t('ui.headerSlots') || 'Header Quick Access'),
    titleIcon: 'system',
    hideAudioGuide: true,
    description: buildHeaderSlotsHtml(ui),
    onAfterShow: wireEvents,
  })

  if (!didWire) {
    wireHeaderSlotsModalEvents(ui)
  }

  ui.syncHeaderSlotsTriggerState?.()
}

function syncSlotsModalState(modalContent: HTMLElement): void {
  const currentActive = HeaderSlotsManager.getActiveSlotIds()
  const maxSlots = HeaderSlotsManager.getMaxSlots()
  const isAtLimit = currentActive.length >= maxSlots

  const counterBadge = modalContent.querySelector<HTMLElement>('#slotsCounterBadge')
  if (counterBadge) {
    counterBadge.classList.toggle('is-at-limit', isAtLimit)
    const counterTextEl = counterBadge.querySelector<HTMLElement>('.counter-text')
    if (counterTextEl) {
      counterTextEl.textContent = formatSlotsActiveText(currentActive.length, maxSlots)
    }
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
        input.dispatchEvent(new Event('change'))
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
      syncSlotsModalState(modalContent)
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
