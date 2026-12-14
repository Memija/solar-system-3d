import { COMET_ALIASES, CONSTELLATION_ALIASES, SPACECRAFT_ALIASES } from './locale-meta'
import { LocaleStore } from './locale-store'
import { en } from './locales/en'
import { resolveCatalogField, resolveLocalizedName, resolvePopupKeys } from './translation-resolver'
import type { CatalogSection, ItemTranslation } from './types'

export class I18nManager extends LocaleStore {
  private lookupCatalogField(
    section: CatalogSection,
    canonicalName: string,
    field: keyof ItemTranslation,
    aliases?: Record<string, string[]>,
  ): string | undefined {
    return resolveCatalogField({
      current: this.getLoadedTranslations(this.currentLang),
      fallback: this.getLoadedTranslations('en'),
      section,
      canonicalName,
      field,
      aliases,
    })
  }

  public getBodyName(canonicalName: string): string {
    return this.lookupCatalogField('bodies', canonicalName, 'name') || canonicalName
  }

  public getBodyDescription(canonicalName: string, fallbackDesc?: string): string {
    return this.lookupCatalogField('bodies', canonicalName, 'description') || fallbackDesc || ''
  }

  public getSpacecraftName(canonicalName: string): string {
    return (
      this.lookupCatalogField('spacecraft', canonicalName, 'name', SPACECRAFT_ALIASES) ||
      canonicalName
    )
  }

  public getSpacecraftDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.lookupCatalogField('spacecraft', canonicalName, 'description', SPACECRAFT_ALIASES) ||
      fallbackDesc ||
      ''
    )
  }

  public getCometName(canonicalName: string): string {
    return this.lookupCatalogField('comets', canonicalName, 'name', COMET_ALIASES) || canonicalName
  }

  public getCometDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.lookupCatalogField('comets', canonicalName, 'description', COMET_ALIASES) ||
      fallbackDesc ||
      ''
    )
  }

  public getConstellationName(canonicalName: string): string {
    return (
      this.lookupCatalogField('constellations', canonicalName, 'name', CONSTELLATION_ALIASES) ||
      canonicalName
    )
  }

  public getConstellationDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.lookupCatalogField(
        'constellations',
        canonicalName,
        'description',
        CONSTELLATION_ALIASES,
      ) ||
      fallbackDesc ||
      ''
    )
  }

  public getConstellationFamily(canonicalName: string, fallbackFamily?: string): string {
    return (
      this.lookupCatalogField('constellations', canonicalName, 'family', CONSTELLATION_ALIASES) ||
      fallbackFamily ||
      ''
    )
  }

  public getStarName(canonicalName: string): string {
    return this.lookupCatalogField('stars', canonicalName, 'name') || canonicalName
  }

  public getStarDescription(canonicalName: string, fallbackDesc?: string): string {
    return this.lookupCatalogField('stars', canonicalName, 'description') || fallbackDesc || ''
  }

  public getLocalizedName(canonicalName: string, categoryHint?: string): string {
    return resolveLocalizedName(
      this.getLoadedTranslations(this.currentLang),
      this.getLoadedTranslations('en'),
      canonicalName,
      categoryHint,
    )
  }

  public getMonths(): string[] {
    const entry = this.getLoadedTranslations(this.currentLang)?.datepicker?.months
    if (Array.isArray(entry) && entry.length === 12) {
      return [...entry]
    }
    return [...(this.locales.get('en')?.translations.datepicker.months ?? en.datepicker.months)]
  }

  public getWeekdays(): string[] {
    const entry = this.getLoadedTranslations(this.currentLang)?.datepicker?.weekdays
    if (Array.isArray(entry) && entry.length === 7) {
      return [...entry]
    }
    return [...(this.locales.get('en')?.translations.datepicker.weekdays ?? en.datepicker.weekdays)]
  }

  public resolvePopup(identifier: string): { titleKey: string; descKey: string } | undefined {
    return resolvePopupKeys(this.getAllLoadedTranslations(), identifier)
  }

  public getPopupTitle(keyOrName: string): string {
    const resolved = this.resolvePopup(keyOrName)
    return resolved ? this.t(resolved.titleKey) : this.t(keyOrName)
  }

  public getPopupDescription(keyOrName: string, fallbackDesc?: string): string {
    const resolved = this.resolvePopup(keyOrName)
    if (resolved) {
      return this.t(resolved.descKey)
    }
    return fallbackDesc ? this.t(fallbackDesc) : ''
  }
}
