/**
 * Normalizes a configured base URL into a safe root-relative path with single leading
 * and trailing slashes (never protocol-relative `//`), defaulting empty or `.` values to `/`.
 */
export function normalizeBaseUrl(baseUrl?: string): string {
  const trimmed = (baseUrl ?? '').trim()
  if (!trimmed || trimmed === '.' || trimmed === './') {
    return '/'
  }
  const withoutDotPrefix = trimmed.startsWith('./') ? trimmed.slice(1) : trimmed
  const collapsed = withoutDotPrefix.replace(/\/{2,}/g, '/')
  const withLeading = collapsed.startsWith('/') ? collapsed : `/${collapsed}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

/**
 * Determines whether the given pathname corresponds to a valid entry URL
 * of the Solar System Observatory (root or index.html under the configured base).
 */
export function isKnownAppRoute(pathname: string, baseUrl: string = '/'): boolean {
  const base = normalizeBaseUrl(baseUrl)
  const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/'
  const trimmed = (pathname || '').trim()
  const pathOnly = trimmed.split(/[?#]/, 1)[0] || '/'
  const cleanPath = pathOnly.replace(/\/{2,}/g, '/')

  if (
    cleanPath === base ||
    cleanPath === baseNoSlash ||
    cleanPath === `${base}index.html` ||
    cleanPath === '/'
  ) {
    return true
  }

  if (base !== '/' && !cleanPath.startsWith(base)) {
    return true
  }

  return false
}
