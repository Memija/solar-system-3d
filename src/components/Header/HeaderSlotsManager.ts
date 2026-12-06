import { DEFAULT_HEADER_SLOTS, MAX_HEADER_SLOTS } from '../../config/app-config'
import { AVAILABLE_HEADER_SLOTS, stripShortcutFromLabel } from '../../data/header-slots-data'
import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotCategory, HeaderSlotDefinition, HeaderSlotUIContext } from '../../types'
import { isKeyboardShortcutsUiSupported } from '../../utils/ui/device-capabilities'
import { stripLeadingEmoji } from '../../utils/ui/svg-icons'

export { AVAILABLE_HEADER_SLOTS, MAX_HEADER_SLOTS, stripShortcutFromLabel }
export type { HeaderSlotCategory, HeaderSlotDefinition }

export class HeaderSlotsManagerClass {
  private readonly slotMap = new Map<string, HeaderSlotDefinition>()

  constructor() {
    AVAILABLE_HEADER_SLOTS.forEach((slot) => {
      this.slotMap.set(slot.id, slot)
    })
  }

  public getAvailableSlots(): HeaderSlotDefinition[] {
    return AVAILABLE_HEADER_SLOTS.filter((slot) => this.isSupportedSlot(slot))
  }

  private isSupportedSlot(slot: HeaderSlotDefinition): boolean {
    try {
      return slot.isSupported ? slot.isSupported() : true
    } catch {
      return false
    }
  }

  public getSlot(id: string): HeaderSlotDefinition | undefined {
    return this.slotMap.get(id)
  }

  public getMaxSlots(): number {
    return MAX_HEADER_SLOTS
  }

  public getActiveSlotIds(): string[] {
    const slots = PreferencesManager.get('headerSlots')
    let active: string[] =
      Array.isArray(slots) && slots.length > 0
        ? Array.from(new Set(slots))
        : [...DEFAULT_HEADER_SLOTS]

    active = active.filter((id) => {
      const def = this.slotMap.get(id)
      return def ? this.isSupportedSlot(def) : false
    })

    const lockedSlots = AVAILABLE_HEADER_SLOTS.filter((s) => s.locked).map((s) => s.id)
    for (const lockedId of lockedSlots) {
      if (!active.includes(lockedId)) {
        const defaultIndex = DEFAULT_HEADER_SLOTS.indexOf(lockedId)
        if (defaultIndex >= 0 && defaultIndex <= active.length) {
          active.splice(defaultIndex, 0, lockedId)
        } else {
          active.unshift(lockedId)
        }
      }
    }

    if (active.length > MAX_HEADER_SLOTS) {
      const lockedSet = new Set(lockedSlots)
      const clamped: string[] = []
      let remainingLocked = active.filter((id) => lockedSet.has(id)).length
      for (const id of active) {
        if (clamped.length >= MAX_HEADER_SLOTS) {
          break
        }
        if (lockedSet.has(id)) {
          clamped.push(id)
          remainingLocked--
        } else if (clamped.length + remainingLocked < MAX_HEADER_SLOTS) {
          clamped.push(id)
        }
      }
      active = clamped
    }
    return active
  }

  public isAtSlotLimit(): boolean {
    return this.getActiveSlotIds().length >= MAX_HEADER_SLOTS
  }

  public canAddSlot(id?: string): boolean {
    if (id && this.isSlotActive(id)) {
      return false
    }
    return !this.isAtSlotLimit()
  }

  public isSlotActive(id: string): boolean {
    return this.getActiveSlotIds().includes(id)
  }

  public isSlotLocked(id: string): boolean {
    const def = this.getSlot(id)
    return Boolean(def?.locked)
  }

  public isSlotRemovable(id: string): boolean {
    const def = this.getSlot(id)
    if (!def) {
      return true
    }
    return !def.locked
  }

  public addSlot(id: string): boolean {
    const current = this.getActiveSlotIds()
    if (current.includes(id) || current.length >= MAX_HEADER_SLOTS) {
      return false
    }
    const next = [...current, id]
    PreferencesManager.set('headerSlots', next)
    return true
  }

  public removeSlot(id: string): boolean {
    if (!this.isSlotRemovable(id)) {
      return false
    }
    const current = this.getActiveSlotIds()
    if (current.includes(id)) {
      const next = current.filter((s) => s !== id)
      PreferencesManager.set('headerSlots', next)
      return true
    }
    return false
  }

  public toggleSlot(id: string): boolean {
    if (this.isSlotActive(id)) {
      if (!this.isSlotRemovable(id)) {
        return true
      }
      this.removeSlot(id)
      return false
    }
    return this.addSlot(id)
  }

  public resetDefaults(): void {
    PreferencesManager.set('headerSlots', [...DEFAULT_HEADER_SLOTS])
  }

  public getSlotDisplayLabel(def: HeaderSlotDefinition): string {
    const rawLabel = i18n.t(def.labelKey) || def.id
    return stripLeadingEmoji(stripShortcutFromLabel(rawLabel))
  }

  public getSortedActiveSlots(): HeaderSlotDefinition[] {
    const lang = i18n.currentLanguage || 'en'
    return this.getActiveSlotIds()
      .map((id) => this.slotMap.get(id))
      .filter((def): def is HeaderSlotDefinition => Boolean(def) && this.isSupportedSlot(def!))
      .sort((a, b) => {
        const labelA = this.getSlotDisplayLabel(a)
        const labelB = this.getSlotDisplayLabel(b)
        const cmp = labelA.localeCompare(labelB, lang, { sensitivity: 'base' })
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
      })
  }

  public renderSlots(container: HTMLElement, ui: HeaderSlotUIContext): void {
    container.innerHTML = ''
    const sortedDefs = this.getSortedActiveSlots()

    sortedDefs.forEach((def) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'hud-icon-btn obs-header-slot-btn'
      btn.id = def.domId || `hudSlot_${def.id}`

      const cleanLabel = this.getSlotDisplayLabel(def)
      const showShortcut = Boolean(def.shortcut) && isKeyboardShortcutsUiSupported()
      const titleWithShortcut = showShortcut ? `${cleanLabel} (${def.shortcut})` : cleanLabel
      btn.title = titleWithShortcut
      btn.setAttribute('aria-label', titleWithShortcut)
      btn.dataset.slotId = def.id
      if (def.locked) {
        btn.dataset.locked = 'true'
      }

      btn.innerHTML = typeof def.icon === 'function' ? def.icon(ui) : def.icon

      if (def.getState) {
        const isActive = def.getState(ui)
        if (isActive) {
          btn.classList.add('active')
        }
        btn.setAttribute('aria-pressed', String(isActive))
      }

      btn.onclick = (e) => {
        e.stopPropagation()
        def.action(ui, btn)
        ui.controlCenter?.syncSwitches?.()
        if (ui.audioManager && !def.playsOwnSound) {
          ui.audioManager.playTick?.()
        }
        this.updateSlotStates(container, ui)
      }

      container.appendChild(btn)
    })
  }

  public updateSlotStates(container: HTMLElement, ui: HeaderSlotUIContext): void {
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.obs-header-slot-btn'),
    )
    const labeledButtons: Array<{ btn: HTMLButtonElement; label: string; id: string }> = []

    buttons.forEach((btn) => {
      const slotId = btn.dataset.slotId
      if (!slotId) {
        return
      }
      const def = this.slotMap.get(slotId)
      if (!def) {
        return
      }

      if (typeof def.icon === 'function') {
        btn.innerHTML = def.icon(ui)
      }

      if (def.getState) {
        const isActive = def.getState(ui)
        btn.classList.toggle('active', isActive)
        btn.setAttribute('aria-pressed', String(isActive))
      }

      const cleanLabel = this.getSlotDisplayLabel(def)
      const showShortcut = Boolean(def.shortcut) && isKeyboardShortcutsUiSupported()
      const titleWithShortcut = showShortcut ? `${cleanLabel} (${def.shortcut})` : cleanLabel
      btn.title = titleWithShortcut
      btn.setAttribute('aria-label', titleWithShortcut)
      labeledButtons.push({ btn, label: cleanLabel, id: def.id })
    })

    const lang = i18n.currentLanguage || 'en'
    const sorted = [...labeledButtons].sort((a, b) => {
      const cmp = a.label.localeCompare(b.label, lang, { sensitivity: 'base' })
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
    })

    const orderChanged = sorted.some((entry, idx) => entry.btn !== labeledButtons[idx]?.btn)
    if (orderChanged) {
      sorted.forEach((entry) => container.appendChild(entry.btn))
    }
  }
}

export const HeaderSlotsManager = new HeaderSlotsManagerClass()
