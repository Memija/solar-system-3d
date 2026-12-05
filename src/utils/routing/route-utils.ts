export function normalizeBaseUrl(baseUrl?: string): string {
  const raw = (baseUrl && baseUrl.trim()) || '/'
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

/**
 * Determines whether the given pathname corresponds to a valid entry URL
 * of the Solar System Observatory (root or index.html under the configured base).
 */
export function isKnownAppRoute(pathname: string, baseUrl: string = '/'): boolean {
  const base = normalizeBaseUrl(baseUrl)
  const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/'
  const cleanPath = pathname || '/'

  if (
    cleanPath === base ||
    cleanPath === baseNoSlash ||
    cleanPath === `${base}index.html` ||
    cleanPath === '/' ||
    cleanPath.endsWith('/index.html')
  ) {
    return true
  }

  if (base !== '/' && !cleanPath.startsWith(base)) {
    return true
  }

  return false
}
