import { i18n } from '../../../i18n'
import type { HeaderSlotUIContext } from '../../../types'
import { svgIcon } from '../../../utils/ui'
import { HeaderSlotsManager } from '../../Header'
import type { UILanguageSwitcherHandle } from './UILanguageSwitcher'
import { createLanguageSwitcher } from './UILanguageSwitcher'

export interface UIHeaderBuildOptions {
  initialTargetName: string
  typeSelect: HTMLSelectElement
  bodySelect: HTMLSelectElement
  datePanel: HTMLElement | null
  headerSlotContext: HeaderSlotUIContext
  onBrandClick: () => void
  onSlotAddClick: () => void
  onControlsClick: () => void
  onLanguageOpen?: () => void
}

export interface UIHeaderElements {
  menuContainer: HTMLElement
  targetPill: HTMLElement
  headerSlotsContainer: HTMLElement
  slotAddBtn: HTMLButtonElement
  controlsBtn: HTMLButtonElement
  languageSwitcher: UILanguageSwitcherHandle
  updateTranslations: (currentTarget: string) => void
}

export function getTargetIcon(name: string, type?: string): string {
  if (name === 'Sun' || type === 'Star') {
    return svgIcon('sun')
  }
  if (type === 'Moon' || name.includes('Moon')) {
    return svgIcon('moons')
  }
  if (type === 'Constellation') {
    return svgIcon('constellations')
  }
  if (type === 'Comet') {
    return svgIcon('comets')
  }
  if (
    type === 'Spacecraft' ||
    name.includes('ISS') ||
    name.includes('Voyager') ||
    name.includes('Hubble') ||
    name.includes('Webb') ||
    name.includes('Cassini') ||
    name === 'JWST' ||
    name === 'Sputnik 1' ||
    name === 'Apollo 11'
  ) {
    return svgIcon('spacecraft')
  }
  if (name === 'Earth') {
    return svgIcon('earth')
  }
  return svgIcon('planet')
}

function getLocalizedTargetLabel(targetName: string, targetType?: string): string {
  return i18n.getLocalizedName(targetName, targetType)
}

export function updateTargetPillDisplay(
  targetPill: HTMLElement | null,
  targetName: string,
  targetType?: string,
): void {
  if (!targetPill) {
    return
  }
  const icon = getTargetIcon(targetName, targetType)
  const localizedName = getLocalizedTargetLabel(targetName, targetType)
  const iconEl = targetPill.querySelector('.target-icon')
  if (iconEl) {
    iconEl.innerHTML = icon
  }
  const nameEl = targetPill.querySelector('.target-name')
  if (nameEl) {
    nameEl.textContent = localizedName
  }
}

function createSelectWrap(selectEl: HTMLSelectElement, wrapClass: string): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = `obs-header-select-wrap ${wrapClass}`
  const chevron = document.createElement('span')
  chevron.className = 'obs-select-chevron'
  chevron.innerHTML = svgIcon('chevron-down')
  wrap.appendChild(selectEl)
  wrap.appendChild(chevron)
  return wrap
}

/**
 * Constructs the Observatory Header Bar DOM structure: brand button, center target
 * navigator + mission clock island, quick-access slots, controls trigger, and language switcher.
 */
export function buildObservatoryHeader(options: UIHeaderBuildOptions): UIHeaderElements {
  const menuContainer = document.createElement('div')
  menuContainer.className = 'selection-menu-container observatory-header-bar'
  menuContainer.style.zIndex = '1600'

  const formatBrandTitle = (): string => `Solar System — ${i18n.t('loading.subtitle')}`

  const brand = document.createElement('button')
  brand.type = 'button'
  brand.className = 'obs-brand'
  brand.title = formatBrandTitle()
  brand.innerHTML =
    '<span class="brand-sparkle" aria-hidden="true">✦</span><span>Solar System</span><span class="brand-live-dot" aria-hidden="true"></span>'
  brand.onclick = () => {
    options.onBrandClick()
  }
  menuContainer.appendChild(brand)

  const centerIsland = document.createElement('div')
  centerIsland.className = 'obs-header-center'

  const targetPill = document.createElement('div')
  targetPill.className = 'obs-target-pill obs-header-target-nav'
  targetPill.id = 'obsTargetPill'
  const initialTargetName = options.initialTargetName || 'Earth'
  targetPill.title = i18n.t('ui.targetPillTitle') || 'Focused Celestial Object'

  const iconSpan = document.createElement('span')
  iconSpan.className = 'target-icon'
  iconSpan.innerHTML = getTargetIcon(initialTargetName)
  targetPill.appendChild(iconSpan)

  const srNameSpan = document.createElement('span')
  srNameSpan.className = 'target-name'
  srNameSpan.style.display = 'none'
  srNameSpan.textContent = getLocalizedTargetLabel(initialTargetName)
  targetPill.appendChild(srNameSpan)

  targetPill.appendChild(createSelectWrap(options.typeSelect, 'obs-type-select-wrap'))

  const targetSep = document.createElement('span')
  targetSep.className = 'obs-target-sep'
  targetSep.setAttribute('aria-hidden', 'true')
  targetSep.textContent = '/'
  targetPill.appendChild(targetSep)

  targetPill.appendChild(createSelectWrap(options.bodySelect, 'obs-body-select-wrap'))

  centerIsland.appendChild(targetPill)

  const divider = document.createElement('div')
  divider.className = 'obs-header-divider'
  centerIsland.appendChild(divider)

  if (options.datePanel) {
    centerIsland.appendChild(options.datePanel)
  }
  menuContainer.appendChild(centerIsland)

  const actionsContainer = document.createElement('div')
  actionsContainer.className = 'top-actions-container obs-header-actions'

  const headerSlotsContainer = document.createElement('div')
  headerSlotsContainer.className = 'obs-header-slots'
  HeaderSlotsManager.renderSlots(headerSlotsContainer, options.headerSlotContext)
  actionsContainer.appendChild(headerSlotsContainer)

  const slotAddBtn = document.createElement('button')
  slotAddBtn.type = 'button'
  slotAddBtn.className = 'hud-icon-btn obs-slot-add-btn'
  slotAddBtn.id = 'hudSlotAddBtn'
  slotAddBtn.title = i18n.t('ui.customizeSlots') || 'Customize Quick Access Slots'
  slotAddBtn.setAttribute('aria-label', slotAddBtn.title)
  slotAddBtn.setAttribute('aria-expanded', 'false')
  slotAddBtn.innerHTML = `<span class="slot-add-glyph">${svgIcon('plus')}</span>`
  slotAddBtn.onclick = (event: MouseEvent) => {
    event.stopPropagation()
    options.onSlotAddClick()
  }
  actionsContainer.appendChild(slotAddBtn)

  const controlsBtn = document.createElement('button')
  controlsBtn.type = 'button'
  controlsBtn.className = 'hud-icon-btn obs-controls-btn'
  controlsBtn.id = 'hudControlsBtn'
  controlsBtn.title = i18n.t('ui.controlsToggle')
  controlsBtn.setAttribute('aria-label', i18n.t('ui.controlsToggle'))
  controlsBtn.setAttribute('aria-expanded', 'false')
  controlsBtn.setAttribute('aria-controls', 'unifiedControlCenter')
  controlsBtn.innerHTML = `<span class="ctrl-icon">${svgIcon('controls-sliders')}</span> <span class="ctrl-label">${i18n.t('ui.controls') || 'Controls'}</span>`
  controlsBtn.onclick = (event: MouseEvent) => {
    event.stopPropagation()
    options.onControlsClick()
  }

  const languageSwitcher = createLanguageSwitcher(menuContainer, options.onLanguageOpen)

  actionsContainer.appendChild(controlsBtn)
  actionsContainer.appendChild(languageSwitcher.container)
  menuContainer.appendChild(actionsContainer)

  return {
    menuContainer,
    targetPill,
    headerSlotsContainer,
    slotAddBtn,
    controlsBtn,
    languageSwitcher,
    updateTranslations: (currentTarget: string): void => {
      brand.title = formatBrandTitle()
      languageSwitcher.updateTranslations()
      HeaderSlotsManager.updateSlotStates(headerSlotsContainer, options.headerSlotContext)

      slotAddBtn.title = i18n.t('ui.customizeSlots') || 'Customize Quick Access Slots'
      slotAddBtn.setAttribute('aria-label', slotAddBtn.title)

      controlsBtn.title = i18n.t('ui.controlsToggle')
      controlsBtn.setAttribute('aria-label', i18n.t('ui.controlsToggle'))
      const ctrlLabel = controlsBtn.querySelector('.ctrl-label')
      if (ctrlLabel) {
        ctrlLabel.textContent = i18n.t('ui.controls') || 'Controls'
      }

      targetPill.title = i18n.t('ui.targetPillTitle') || 'Focused Celestial Object'
      updateTargetPillDisplay(targetPill, currentTarget || 'Earth')
    },
  }
}
