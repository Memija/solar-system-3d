import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import type {
  CelestialModalData,
  CustomModalData as BaseCustomModalData,
  ModalOptions,
} from '../../types'
import { AudioNarrator } from '../../utils/audio/audio-narrator'
import { svgIcon } from '../../utils/ui/svg-icons'
import {
  buildExtraInfoHtml,
  buildGalleryHtml,
  buildLinksHtml,
  resolveModalDisplayText,
} from './ModalContentBuilder'
import {
  formatLaunchDateLabel,
  getMissionStatusNotice,
  shouldShowLaunchDateButton,
} from './ModalFormatters'
import {
  attachSheetDragHandlers,
  setupModalGallery,
  setupModalInfoButtons,
} from './ModalInteractions'

export type CustomModalData = BaseCustomModalData<Modal>
export type { ModalOptions }

type ModalData = CelestialModalData

export class Modal {
  private static nextModalId = 0

  container: HTMLElement
  modalElement: HTMLElement
  contentElement!: HTMLElement
  tooltipElement: HTMLElement
  public headerElement: HTMLElement | null = null
  public titleElement: HTMLElement | null = null
  private _audioNarrator: AudioNarrator | null = null
  private audioGuideBtn: HTMLButtonElement | null = null
  private closeBtn: HTMLButtonElement | null = null
  private readonly enableAudioGuide: boolean = true
  private readonly autoReRenderOnLanguageChange: boolean = true
  private readonly onShowCallback: (() => void) | null = null
  private readonly onHideCallback: (() => void) | null = null
  private readonly onSheetStateChangeCallback: (() => void) | null = null
  private readonly customContentId?: string
  private readonly getSimDate?: () => Date | null | undefined
  public isOpen: boolean = false
  public currentData: ModalData | CustomModalData | null = null
  private unregisterI18n: (() => void) | null = null
  private readonly hideTooltipHandler: (e: Event) => void
  private previousFocusedElement: HTMLElement | null = null

  public get audioNarrator(): AudioNarrator {
    if (!this._audioNarrator) {
      this._audioNarrator = new AudioNarrator()
    }
    return this._audioNarrator
  }

  public set audioNarrator(val: AudioNarrator) {
    this._audioNarrator = val
  }

  constructor(container: HTMLElement, options?: ModalOptions) {
    this.container = container
    this.enableAudioGuide = options?.enableAudioGuide ?? true
    this.autoReRenderOnLanguageChange = options?.autoReRenderOnLanguageChange ?? true
    this.onShowCallback = options?.onShow ?? null
    this.onHideCallback = options?.onHide ?? null
    this.onSheetStateChangeCallback = options?.onSheetStateChange ?? null
    this.customContentId = options?.contentId
    this.getSimDate = options?.getSimDate
    this.modalElement = this.createModal()
    this.tooltipElement = this.createTooltipModal()

    this.unregisterI18n = i18n.onLanguageChange(() => {
      if (this.closeBtn) {
        this.closeBtn.setAttribute('aria-label', i18n.t('ui.close'))
        this.closeBtn.title = i18n.t('ui.close')
      }
      const wasSpeaking = this._audioNarrator ? this._audioNarrator.isSpeaking() : false
      if (this.isOpen && this.currentData && this.autoReRenderOnLanguageChange) {
        this.show(this.currentData, wasSpeaking)
      } else {
        this.updateAudioGuideButtonLabel(wasSpeaking)
      }
    })

    this.hideTooltipHandler = (e: Event) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('.info-btn') || target?.closest('.modal-tooltip')) {
        return
      }
      if (this.tooltipElement.style.display === 'block') {
        this.tooltipElement.style.display = 'none'
      }
    }
    document.addEventListener('click', this.hideTooltipHandler)
    document.addEventListener('touchstart', this.hideTooltipHandler, { passive: true })
  }

  private createTooltipModal(): HTMLElement {
    const tooltip = document.createElement('div')
    tooltip.className = 'modal-tooltip'
    tooltip.setAttribute('role', 'tooltip')
    this.container.appendChild(tooltip)
    return tooltip
  }

  private createModal(): HTMLElement {
    const modalId = ++Modal.nextModalId
    const titleId = `dossier-modal-title-${modalId}`

    const modal = document.createElement('div')
    modal.className = 'dossier-modal'
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('aria-modal', 'false')
    modal.setAttribute('aria-labelledby', titleId)
    modal.style.display = 'none'

    const dragHandle = document.createElement('div')
    dragHandle.className = 'sheet-drag-handle modal-drag-handle'
    dragHandle.setAttribute('aria-hidden', 'true')
    modal.appendChild(dragHandle)
    attachSheetDragHandlers(
      dragHandle,
      modal,
      () => this.hide(),
      () => this.onSheetStateChangeCallback?.(),
    )
    modal.addEventListener('transitionend', (e: TransitionEvent) => {
      if (e.target === modal && e.propertyName === 'max-height' && this.isOpen) {
        this.onSheetStateChangeCallback?.()
      }
    })

    const header = document.createElement('div')
    header.className = 'modal-header'
    this.headerElement = header

    const title = document.createElement('h2')
    title.className = 'modal-title'
    title.id = titleId
    this.titleElement = title
    header.appendChild(title)

    const actions = document.createElement('div')
    actions.className = 'modal-header-actions'

    if (this.enableAudioGuide) {
      const audioGuideBtn = document.createElement('button')
      audioGuideBtn.type = 'button'
      audioGuideBtn.className = 'modal-audio-guide-btn'
      this.audioGuideBtn = audioGuideBtn
      this.updateAudioGuideButtonLabel(false)
      audioGuideBtn.onclick = () => {
        if (this.currentData) {
          const desc =
            this.contentElement.querySelector('.description')?.textContent ||
            this.currentData.description ||
            ''
          const titleText =
            this.titleElement?.textContent ||
            this.modalElement.querySelector('h2')?.textContent ||
            this.currentData.name ||
            ''
          const fullText = `${titleText}. ${desc}`
          const activeLang = i18n.currentLanguage || 'en'
          const isSpeaking = this.audioNarrator.toggle(fullText, activeLang, () => {
            this.updateAudioGuideButtonLabel(false)
          })
          this.updateAudioGuideButtonLabel(isSpeaking)
        }
      }
      actions.appendChild(audioGuideBtn)
    }

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'modal-close-btn'
    closeBtn.innerHTML = svgIcon('close')
    closeBtn.setAttribute('aria-label', i18n.t('ui.close'))
    closeBtn.title = i18n.t('ui.close')
    closeBtn.onclick = () => this.hide()
    actions.appendChild(closeBtn)
    this.closeBtn = closeBtn

    header.appendChild(actions)
    modal.appendChild(header)

    const content = document.createElement('div')
    content.className = 'modal-content'
    content.id =
      this.customContentId ??
      (this.container.querySelector('#modal-content')
        ? `modal-content-${modalId}`
        : 'modal-content')
    this.contentElement = content
    modal.appendChild(content)

    this.container.appendChild(modal)
    return modal
  }

  private bindJumpToDateButton(btn: HTMLElement): void {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      const dateStr = btn.getAttribute('data-date')
      if (dateStr) {
        EventBus.emit('jump-to-date', dateStr)
      }
    })
  }

  private setupJumpToDateButtons(): void {
    this.contentElement
      .querySelectorAll<HTMLElement>('.jump-to-date-btn')
      .forEach((btn) => this.bindJumpToDateButton(btn))
  }

  /**
   * Dynamically shows or hides the spacecraft Launch Date button when the active simulation date
   * changes, without interrupting audio narration or resetting gallery state.
   */
  public syncSimDate(simDate?: Date | null): void {
    if (!this.isOpen || !this.currentData || !this.contentElement) {
      return
    }
    if (!('launchDate' in this.currentData) || !this.currentData.launchDate) {
      return
    }

    const activeDate = simDate !== undefined ? simDate : this.getSimDate?.()
    const shouldShow = shouldShowLaunchDateButton(this.currentData, activeDate)
    const existingBtn = this.contentElement.querySelector<HTMLElement>('.jump-to-date-btn')
    const statusNotice = getMissionStatusNotice(this.currentData, activeDate)
    const existingBanner = this.contentElement.querySelector<HTMLElement>('.mission-status-banner')

    if (!statusNotice && existingBanner) {
      existingBanner.remove()
    } else if (statusNotice) {
      const banner = existingBanner || document.createElement('div')
      banner.className = `mission-status-banner is-${statusNotice.kind}`
      banner.textContent = statusNotice.text
      if (!existingBanner) {
        const anchor = existingBtn || this.contentElement.querySelector('.modal-links-section')
        if (anchor) {
          this.contentElement.insertBefore(banner, anchor)
        } else {
          this.contentElement.appendChild(banner)
        }
      }
    }

    if (!shouldShow && existingBtn) {
      existingBtn.remove()
    } else if (shouldShow && !existingBtn) {
      const launchDate = this.currentData.launchDate
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'jump-to-date-btn'
      btn.setAttribute('data-date', launchDate)
      btn.textContent = i18n.t('ui.jumpToDate', { date: formatLaunchDateLabel(launchDate) })
      this.bindJumpToDateButton(btn)

      const linksSection = this.contentElement.querySelector('.modal-links-section')
      if (linksSection) {
        this.contentElement.insertBefore(btn, linksSection)
      } else {
        this.contentElement.appendChild(btn)
      }
    }
  }

  public isShowingPopup(key?: string): boolean {
    if (!this.isOpen || !this.currentData) {
      return false
    }
    const custom = this.currentData as CustomModalData
    if (key) {
      return custom.titleKey === key
    }
    return Boolean(custom.titleKey)
  }

  public show(data: ModalData | CustomModalData, preserveAudio: boolean = false): void {
    if (!this.contentElement) {
      return
    }

    if (
      !this.isOpen &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      this.previousFocusedElement = document.activeElement
    }

    this.isOpen = true
    const prevData = this.currentData
    this.currentData = data
    if (prevData !== data) {
      this.modalElement.classList.remove('sheet-expanded')
    }

    const custom = data as CustomModalData
    const { displayName, displayDesc } = resolveModalDisplayText(data)

    if (this.titleElement) {
      if (custom.titleIcon) {
        this.titleElement.innerHTML = `${svgIcon(custom.titleIcon, 'obs-svg-icon modal-title-icon')}<span></span>`
        const span = this.titleElement.querySelector('span')
        if (span) {
          span.textContent = displayName
        }
      } else {
        this.titleElement.textContent = displayName
      }
    }

    const galleryHtml = buildGalleryHtml(data, displayName)
    const linksHtml = buildLinksHtml(data)
    const extraInfo = buildExtraInfoHtml(data, this.getSimDate?.())

    this.contentElement.innerHTML = `
      ${galleryHtml}
      <p class="description">${displayDesc || i18n.t('modal.noDescription')}</p>
      ${extraInfo}
      ${linksHtml}
    `

    setupModalGallery(this.contentElement, data)
    setupModalInfoButtons(this.contentElement, this.tooltipElement)
    this.setupJumpToDateButtons()

    const hideAudio = !this.enableAudioGuide || Boolean(custom.hideAudioGuide)
    if (this.audioGuideBtn) {
      this.audioGuideBtn.style.display = hideAudio ? 'none' : ''
      this.audioGuideBtn.hidden = hideAudio
    }
    if (hideAudio || !preserveAudio) {
      this._audioNarrator?.stop()
      this.updateAudioGuideButtonLabel(false)
    } else {
      this.updateAudioGuideButtonLabel(
        this._audioNarrator ? this._audioNarrator.isSpeaking() : false,
      )
    }

    this.modalElement.style.display = 'block'
    custom.onAfterShow?.(this)
    this.onShowCallback?.()
  }

  public hide(): void {
    const wasOpen = this.isOpen
    this.isOpen = false
    this.currentData = null
    this.modalElement.classList.remove('sheet-expanded')
    if (this.titleElement) {
      this.titleElement.textContent = ''
    }
    this._audioNarrator?.stop()
    this.updateAudioGuideButtonLabel(false)
    this.modalElement.style.display = 'none'
    this.tooltipElement.style.display = 'none'

    if (wasOpen) {
      this.onHideCallback?.()
    }

    if (wasOpen && this.previousFocusedElement && this.previousFocusedElement.isConnected) {
      try {
        this.previousFocusedElement.focus({ preventScroll: true })
      } catch {
        // Ignore focus restoration errors in non-DOM test environments
      }
    }
    this.previousFocusedElement = null
  }

  private updateAudioGuideButtonLabel(isSpeaking: boolean): void {
    if (!this.audioGuideBtn) {
      return
    }
    const listenLabel = i18n.t('modal.audioGuide') || 'Listen'
    const playingLabel = i18n.t('modal.audioPlaying') || 'Playing...'
    const guideTitle = isSpeaking
      ? i18n.t('modal.audioGuideStop') || 'Stop Narration'
      : i18n.t('modal.audioGuideTitle') || 'Audio Guide Narration'
    const guideAria = isSpeaking
      ? i18n.t('modal.audioGuidePlayingAria') || 'Stop celestial audio guide narration'
      : i18n.t('modal.audioGuideAria') || 'Listen to celestial audio guide'

    this.audioGuideBtn.classList.toggle('speaking', isSpeaking)
    this.audioGuideBtn.title = guideTitle
    this.audioGuideBtn.setAttribute('aria-label', guideAria)
    this.audioGuideBtn.innerHTML = isSpeaking
      ? `${svgIcon('audio-on')} <span class="audio-guide-label">${playingLabel}</span>`
      : `${svgIcon('headphones')} <span class="audio-guide-label">${listenLabel}</span>`
  }

  public dispose(): void {
    this.hide()
    this._audioNarrator?.dispose()
    if (this.unregisterI18n) {
      this.unregisterI18n()
      this.unregisterI18n = null
    }
    document.removeEventListener('click', this.hideTooltipHandler)
    document.removeEventListener('touchstart', this.hideTooltipHandler)
    if (this.modalElement.parentElement) {
      this.modalElement.parentElement.removeChild(this.modalElement)
    }
    if (this.tooltipElement.parentElement) {
      this.tooltipElement.parentElement.removeChild(this.tooltipElement)
    }
  }
}
