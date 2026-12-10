/**
 * Shared client-side browser and input capability detection helpers.
 */

const MOBILE_OR_TABLET_UA_RE =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i

const COARSE_POINTER_QUERY = '(hover: none) and (pointer: coarse)'
const FINE_POINTER_QUERY = '(any-pointer: fine)'
const MOBILE_PORTRAIT_QUERY = '(max-width: 768px)'
const MOBILE_LANDSCAPE_QUERY =
  '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)'

const CAPABILITY_MEDIA_QUERIES = [
  COARSE_POINTER_QUERY,
  FINE_POINTER_QUERY,
  MOBILE_PORTRAIT_QUERY,
  MOBILE_LANDSCAPE_QUERY,
] as const

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    mobile?: boolean
  }
}

function isMobileOrTabletDevice(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }
  const nav = navigator as NavigatorWithUAData
  if (nav.userAgentData?.mobile === true) {
    return true
  }
  const ua = nav.userAgent || ''
  if (MOBILE_OR_TABLET_UA_RE.test(ua)) {
    return true
  }
  // iPadOS 13+ Safari reports "Macintosh" in UA while exposing multi-touch points
  if (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1) {
    return true
  }
  return false
}

/**
 * Returns true when the browser exposes the Fullscreen API and allows entering fullscreen.
 */
export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') {
    return false
  }
  const el: HTMLElement | null = document.documentElement
  return document.fullscreenEnabled !== false && typeof el?.requestFullscreen === 'function'
}

/**
 * Returns true when the active viewport is a mobile layout (narrow portrait/tablet
 * `<= 768px` or short phone landscape `<= 500px` high and `<= 960px` wide).
 *
 * Keeping the landscape check bounded to `max-width: 960px` ensures desktop/laptop
 * windows with bottom-docked DevTools keep desktop HUD widgets visible.
 */
export function isMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return (
    window.matchMedia(MOBILE_PORTRAIT_QUERY).matches ||
    window.matchMedia(MOBILE_LANDSCAPE_QUERY).matches
  )
}

/**
 * Returns true when keyboard-shortcut discovery UI (buttons, header quick-access slot,
 * and inline keycap hints) should be shown.
 *
 * Touch-only phones and tablets report `(hover: none) and (pointer: coarse)` with no
 * fine pointer (`(any-pointer: fine)` is false). Desktop/laptop OSes (including Windows
 * touchscreen laptops where Chromium may report a coarse primary pointer without an
 * external USB mouse) stay enabled at desktop viewport sizes, while mobile/tablet
 * devices and DevTools mobile emulation hide the visual triggers (keeping
 * `ShortcutController` active so Bluetooth/external keyboards still work).
 */
export function isKeyboardShortcutsUiSupported(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  const isCoarseOnly =
    window.matchMedia(COARSE_POINTER_QUERY).matches &&
    !window.matchMedia(FINE_POINTER_QUERY).matches
  if (!isCoarseOnly) {
    return true
  }
  if (isMobileOrTabletDevice()) {
    return false
  }
  return !isMobileViewport()
}

export interface ViewportCapabilitiesSnapshot {
  shortcutsUiSupported: boolean
  isMobileView: boolean
}

/**
 * Subscribes to pointer and mobile-viewport media query changes and invokes `onChange`
 * whenever either `shortcutsUiSupported` or `isMobileView` flips.
 */
export function subscribeViewportCapabilities(
  onChange: (snapshot: ViewportCapabilitiesSnapshot) => void,
): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }

  let lastShortcuts = isKeyboardShortcutsUiSupported()
  let lastMobile = isMobileViewport()

  const handleChange = (): void => {
    const nextShortcuts = isKeyboardShortcutsUiSupported()
    const nextMobile = isMobileViewport()
    if (nextShortcuts !== lastShortcuts || nextMobile !== lastMobile) {
      lastShortcuts = nextShortcuts
      lastMobile = nextMobile
      onChange({
        shortcutsUiSupported: nextShortcuts,
        isMobileView: nextMobile,
      })
    }
  }

  const lists: MediaQueryList[] = []
  for (const query of CAPABILITY_MEDIA_QUERIES) {
    const mql = window.matchMedia(query)
    if (typeof mql?.addEventListener === 'function') {
      mql.addEventListener('change', handleChange)
      lists.push(mql)
    }
  }

  return () => {
    for (const mql of lists) {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleChange)
      }
    }
  }
}

/**
 * Subscribes specifically to changes in `isKeyboardShortcutsUiSupported()`.
 */
export function subscribeKeyboardShortcutsUiChange(
  onChange: (supported: boolean) => void,
): () => void {
  let lastSupported = isKeyboardShortcutsUiSupported()
  return subscribeViewportCapabilities(({ shortcutsUiSupported }) => {
    if (shortcutsUiSupported !== lastSupported) {
      lastSupported = shortcutsUiSupported
      onChange(shortcutsUiSupported)
    }
  })
}
