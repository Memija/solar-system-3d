import { DEFAULT_HEADER_SLOTS, MAX_HEADER_SLOTS } from '../../config/app-config'
import { AVAILABLE_HEADER_SLOTS, stripShortcutFromLabel } from '../../data/header-slots-data'
import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import type { HeaderSlotCategory, HeaderSlotDefinition, HeaderSlotUIContext } from '../../types'
import { isKeyboardShortcutsUiSupported } from '../../utils/ui/device-capabilities'
import { stripLeadingEmoji } from '../../utils/ui/svg-icons'

export { AVAILABLE_HEADER_SLOTS, MAX_HEADER_SLOTS, stripShortcutFromLabel }
export type { HeaderSlotCategory, HeaderSlotDefinition }

function compareSlotEntries(
  a: { label: string; id: string },
  b: { label: string; id: string },
  lang: string,
): number {
  const cmp = a.label.localeCompare(b.label, lang, { sensitivity: 'base' })
  return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
}

export class HeaderSlotsManagerClass {
  private readonly slotMap = new Map<string, HeaderSlotDefinition>()
  private readonly lockedSlotIds: readonly string[]
  private readonly lockedSlotSet: ReadonlySet<string>

  constructor() {
    const locked: string[] = []
    for (const slot of AVAILABLE_HEADER_SLOTS) {
      this.slotMap.set(slot.id, slot)
      if (slot.locked) {
        locked.push(slot.id)
      }
    }
    this.lockedSlotIds = locked
    this.lockedSlotSet = new Set(locked)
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

    for (const lockedId of this.lockedSlotIds) {
      const lockedDef = this.slotMap.get(lockedId)
      if (!lockedDef || !this.isSupportedSlot(lockedDef) || active.includes(lockedId)) {
        continue
      }
      const defaultIndex = DEFAULT_HEADER_SLOTS.indexOf(lockedId)
      if (defaultIndex >= 0 && defaultIndex <= active.length) {
        active.splice(defaultIndex, 0, lockedId)
      } else {
        active.unshift(lockedId)
      }
    }

    if (active.length > MAX_HEADER_SLOTS) {
      const clamped: string[] = []
      let remainingLocked = active.filter((id) => this.lockedSlotSet.has(id)).length
      for (const id of active) {
        if (clamped.length >= MAX_HEADER_SLOTS) {
          break
        }
        if (this.lockedSlotSet.has(id)) {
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
    if (id !== undefined) {
      const def = this.slotMap.get(id)
      if (!def || !this.isSupportedSlot(def) || this.isSlotActive(id)) {
        return false
      }
    }
    return !this.isAtSlotLimit()
  }

  public isSlotActive(id: string): boolean {
    return this.getActiveSlotIds().includes(id)
  }

  public isSlotLocked(id: string): boolean {
    return this.lockedSlotSet.has(id)
  }

  public isSlotRemovable(id: string): boolean {
    return !this.lockedSlotSet.has(id)
  }

  public addSlot(id: string): boolean {
    const def = this.slotMap.get(id)
    if (!def || !this.isSupportedSlot(def)) {
      return false
    }
    const current = this.getActiveSlotIds()
    if (current.includes(id) || current.length >= MAX_HEADER_SLOTS) {
      return false
    }
    PreferencesManager.set('headerSlots', [...current, id])
    return true
  }

  public removeSlot(id: string): boolean {
    if (!this.isSlotRemovable(id)) {
      return false
    }
    const current = this.getActiveSlotIds()
    if (current.includes(id)) {
      PreferencesManager.set(
        'headerSlots',
        current.filter((s) => s !== id),
      )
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

  private applySlotLabel(btn: HTMLButtonElement, def: HeaderSlotDefinition): string {
    const cleanLabel = this.getSlotDisplayLabel(def)
    const showShortcut = Boolean(def.shortcut) && isKeyboardShortcutsUiSupported()
    const titleWithShortcut = showShortcut ? `${cleanLabel} (${def.shortcut})` : cleanLabel
    btn.title = titleWithShortcut
    btn.setAttribute('aria-label', titleWithShortcut)
    return cleanLabel
  }

  public getSortedActiveSlots(): HeaderSlotDefinition[] {
    const lang = i18n.currentLanguage || 'en'
    return this.getActiveSlotIds()
      .map((id) => this.slotMap.get(id))
      .filter((def): def is HeaderSlotDefinition => def !== undefined && this.isSupportedSlot(def))
      .map((def) => ({ def, label: this.getSlotDisplayLabel(def), id: def.id }))
      .sort((a, b) => compareSlotEntries(a, b, lang))
      .map((entry) => entry.def)
  }

  public renderSlots(container: HTMLElement, ui: HeaderSlotUIContext): void {
    const fragment = document.createDocumentFragment()
    const sortedDefs = this.getSortedActiveSlots()

    for (const def of sortedDefs) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'hud-icon-btn obs-header-slot-btn'
      btn.id = def.domId || `hudSlot_${def.id}`
      btn.dataset.slotId = def.id
      if (def.locked) {
        btn.dataset.locked = 'true'
      }

      this.applySlotLabel(btn, def)
      btn.innerHTML = typeof def.icon === 'function' ? def.icon(ui) : def.icon

      if (def.getState) {
        const isActive = def.getState(ui)
        btn.classList.toggle('active', isActive)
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

      fragment.appendChild(btn)
    }

    container.replaceChildren(fragment)
  }

  public updateSlotStates(container: HTMLElement, ui: HeaderSlotUIContext): void {
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.obs-header-slot-btn'),
    )
    const labeledButtons: Array<{ btn: HTMLButtonElement; label: string; id: string }> = []

    for (const btn of buttons) {
      const slotId = btn.dataset.slotId
      if (!slotId) {
        continue
      }
      const def = this.slotMap.get(slotId)
      if (!def) {
        continue
      }

      if (typeof def.icon === 'function') {
        btn.innerHTML = def.icon(ui)
      }

      if (def.getState) {
        const isActive = def.getState(ui)
        btn.classList.toggle('active', isActive)
        btn.setAttribute('aria-pressed', String(isActive))
      }

      const cleanLabel = this.applySlotLabel(btn, def)
      labeledButtons.push({ btn, label: cleanLabel, id: def.id })
    }

    const lang = i18n.currentLanguage || 'en'
    const sorted = [...labeledButtons].sort((a, b) => compareSlotEntries(a, b, lang))

    const orderChanged = sorted.some((entry, idx) => entry.btn !== labeledButtons[idx]?.btn)
    if (orderChanged) {
      sorted.forEach((entry) => container.appendChild(entry.btn))
    }
  }
}

export const HeaderSlotsManager = new HeaderSlotsManagerClass()
