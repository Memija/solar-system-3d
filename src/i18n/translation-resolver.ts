import { COMET_ALIASES, CONSTELLATION_ALIASES, SPACECRAFT_ALIASES } from './locale-meta'
import type { CatalogSection, ItemTranslation, TranslationSchema } from './types'

export interface ResolvedPopupKeys {
  titleKey: string
  descKey: string
}

const TRUE_SCALE_KEYS: ResolvedPopupKeys = {
  titleKey: 'popups.trueScaleTitle',
  descKey: 'popups.trueScaleDesc',
}

const METEORS_KEYS: ResolvedPopupKeys = {
  titleKey: 'popups.meteorsTitle',
  descKey: 'popups.meteorsDesc',
}

const POPUP_KEY_ALIASES: Record<string, ResolvedPopupKeys> = {
  'popups.trueScaleTitle': TRUE_SCALE_KEYS,
  trueScaleTitle: TRUE_SCALE_KEYS,
  trueScale: TRUE_SCALE_KEYS,
  'popups.meteorsTitle': METEORS_KEYS,
  meteorsTitle: METEORS_KEYS,
  meteors: METEORS_KEYS,
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

/**
 * Safely resolves a dot-separated path on an object using own-property checks
 * so prototype chain keys (e.g. `toString`, `constructor`) are never returned.
 */
export function resolvePath(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object' || !path) {
    return undefined
  }
  let curr: unknown = obj
  for (const part of path.split('.')) {
    if (curr === undefined || curr === null || typeof curr !== 'object' || !hasOwn(curr, part)) {
      return undefined
    }
    curr = (curr as Record<string, unknown>)[part]
  }
  return curr
}

/**
 * Single-pass `{key}` interpolation that avoids regex construction and
 * `String.prototype.replace` special `$` replacement patterns.
 */
export function interpolateTemplate(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{([^}]+)\}/g, (match, key: string) =>
    hasOwn(params, key) ? String(params[key]) : match,
  )
}

export function resolveWithAliases<T>(
  map: Record<string, T> | undefined,
  canonicalName: string,
  aliases?: Record<string, string[]>,
): T | undefined {
  if (!map) {
    return undefined
  }
  if (hasOwn(map, canonicalName)) {
    return map[canonicalName]
  }
  const candidates = aliases && hasOwn(aliases, canonicalName) ? aliases[canonicalName] : undefined
  if (!candidates) {
    return undefined
  }
  for (const cand of candidates) {
    if (hasOwn(map, cand)) {
      return map[cand]
    }
  }
  return undefined
}

export function resolveCatalogField(options: {
  current: TranslationSchema | undefined
  fallback: TranslationSchema | undefined
  section: CatalogSection
  canonicalName: string
  field: keyof ItemTranslation
  aliases?: Record<string, string[]>
}): string | undefined {
  const { current, fallback, section, canonicalName, field, aliases } = options
  const currentVal = resolveWithAliases(current?.[section], canonicalName, aliases)?.[field]
  if (currentVal) {
    return currentVal
  }
  const fallbackVal = resolveWithAliases(fallback?.[section], canonicalName, aliases)?.[field]
  return fallbackVal || undefined
}

/**
 * Resolves a localized display name across all celestial catalogs without
 * masking misses behind truthy English fallbacks.
 */
export function resolveLocalizedName(
  current: TranslationSchema | undefined,
  fallback: TranslationSchema | undefined,
  canonicalName: string,
  categoryHint?: string,
): string {
  if (!canonicalName) {
    return ''
  }
  const lookupSection = (
    section: CatalogSection,
    aliases?: Record<string, string[]>,
  ): string | undefined =>
    resolveCatalogField({
      current,
      fallback,
      section,
      canonicalName,
      field: 'name',
      aliases,
    })

  if (categoryHint === 'Spacecraft') {
    return lookupSection('spacecraft', SPACECRAFT_ALIASES) || canonicalName
  }
  if (categoryHint === 'Comet') {
    return lookupSection('comets', COMET_ALIASES) || canonicalName
  }
  if (categoryHint === 'Constellation') {
    return lookupSection('constellations', CONSTELLATION_ALIASES) || canonicalName
  }
  if (categoryHint === 'Star' && canonicalName !== 'Sun') {
    return lookupSection('stars') || lookupSection('bodies') || canonicalName
  }

  return (
    lookupSection('bodies') ||
    lookupSection('stars') ||
    lookupSection('constellations', CONSTELLATION_ALIASES) ||
    lookupSection('comets', COMET_ALIASES) ||
    lookupSection('spacecraft', SPACECRAFT_ALIASES) ||
    canonicalName
  )
}

export function resolvePopupKeys(
  loadedTranslations: Iterable<TranslationSchema>,
  identifier: string,
): ResolvedPopupKeys | undefined {
  if (!identifier) {
    return undefined
  }
  const clean = identifier.trim()
  if (hasOwn(POPUP_KEY_ALIASES, clean)) {
    return POPUP_KEY_ALIASES[clean]
  }

  const lowerClean = clean.toLowerCase()
  for (const translations of loadedTranslations) {
    const popups = translations.popups
    if (!popups) {
      continue
    }
    if (
      popups.trueScaleTitle.toLowerCase() === lowerClean ||
      popups.trueScaleDesc.toLowerCase() === lowerClean
    ) {
      return TRUE_SCALE_KEYS
    }
    if (
      popups.meteorsTitle.toLowerCase() === lowerClean ||
      popups.meteorsDesc.toLowerCase() === lowerClean
    ) {
      return METEORS_KEYS
    }
  }
  return undefined
}
