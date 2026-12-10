import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isFullscreenSupported,
  isKeyboardShortcutsUiSupported,
  isMobileViewport,
  subscribeKeyboardShortcutsUiChange,
  subscribeViewportCapabilities,
} from './device-capabilities'

interface MockMatchMediaController {
  setMatches: (query: string, matches: boolean) => void
  restore: () => void
}

function mockMatchMedia(initialMatches: Record<string, boolean>): MockMatchMediaController {
  const original = window.matchMedia
  const state: Record<string, boolean> = { ...initialMatches }
  const listenersByQuery = new Map<string, Set<() => void>>()

  window.matchMedia = vi.fn((query: string) => {
    if (!listenersByQuery.has(query)) {
      listenersByQuery.set(query, new Set())
    }
    const listeners = listenersByQuery.get(query)!
    return {
      get matches() {
        return Boolean(state[query])
      },
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'change') {
          listeners.add(cb)
        }
      }),
      removeEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'change') {
          listeners.delete(cb)
        }
      }),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia

  return {
    setMatches: (query: string, matches: boolean) => {
      state[query] = matches
      listenersByQuery.get(query)?.forEach((cb) => cb())
    },
    restore: () => {
      window.matchMedia = original
    },
  }
}

function mockNavigatorProps(props: {
  userAgent?: string
  maxTouchPoints?: number
  userAgentData?: { mobile?: boolean }
}): () => void {
  const originals = new Map<string, PropertyDescriptor | undefined>()
  for (const [key, value] of Object.entries(props)) {
    originals.set(key, Object.getOwnPropertyDescriptor(navigator, key))
    Object.defineProperty(navigator, key, {
      configurable: true,
      value,
    })
  }
  return () => {
    originals.forEach((desc, key) => {
      if (desc) {
        Object.defineProperty(navigator, key, desc)
      } else {
        delete (navigator as unknown as Record<string, unknown>)[key]
      }
    })
  }
}

describe('device-capabilities', () => {
  let restoreMatchMedia: (() => void) | null = null
  let restoreNavigator: (() => void) | null = null

  afterEach(() => {
    restoreMatchMedia?.()
    restoreMatchMedia = null
    restoreNavigator?.()
    restoreNavigator = null
  })

  describe('isKeyboardShortcutsUiSupported', () => {
    it('returns true on desktop pointer environments', () => {
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': false,
        '(any-pointer: fine)': true,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(true)
    })

    it('returns true on Windows touchscreen laptops even if Chromium reports coarse pointer without fine pointer', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        maxTouchPoints: 10,
        userAgentData: { mobile: false },
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': false,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(true)
    })

    it('returns false on touch-only phones and tablets', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
        maxTouchPoints: 5,
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': false,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(false)
    })

    it('returns false on iPadOS desktop-class Safari (Macintosh UA with multi-touch) without a fine pointer', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15',
        maxTouchPoints: 5,
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': false,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(false)
    })

    it('returns false in DevTools Responsive mobile emulation (coarse pointer + <= 768px viewport)', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        userAgentData: { mobile: false },
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': true,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(false)
    })

    it('returns false when navigator.userAgentData.mobile is true on coarse-only devices', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent: 'Mozilla/5.0 (Linux) Chrome/130.0.0.0',
        userAgentData: { mobile: true },
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': false,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(false)
    })

    it('returns false in DevTools Responsive landscape phone emulation (coarse pointer + landscape phone viewport)', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        userAgentData: { mobile: false },
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': false,
        '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)': true,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(false)
    })

    it('returns true on touch devices that also have a fine pointer (e.g. tablet with trackpad/mouse)', () => {
      restoreNavigator = mockNavigatorProps({
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
      })
      restoreMatchMedia = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': true,
        '(max-width: 768px)': false,
      }).restore
      expect(isKeyboardShortcutsUiSupported()).toBe(true)
    })

    it('returns true when matchMedia is unavailable', () => {
      const original = window.matchMedia
      ;(window as unknown as { matchMedia?: typeof window.matchMedia }).matchMedia = undefined
      try {
        expect(isKeyboardShortcutsUiSupported()).toBe(true)
      } finally {
        window.matchMedia = original
      }
    })
  })

  describe('subscribeKeyboardShortcutsUiChange', () => {
    it('notifies subscribers when switching between mobile emulation and desktop without reload', () => {
      const ctrl = mockMatchMedia({
        '(hover: none) and (pointer: coarse)': true,
        '(any-pointer: fine)': false,
        '(max-width: 768px)': true,
      })
      restoreMatchMedia = ctrl.restore

      const onChange = vi.fn()
      const unsubscribe = subscribeKeyboardShortcutsUiChange(onChange)

      // Leaving DevTools mobile emulation restores desktop shortcuts UI
      ctrl.setMatches('(hover: none) and (pointer: coarse)', false)
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith(true)

      // No duplicate notification when capability does not change
      ctrl.setMatches('(max-width: 768px)', false)
      expect(onChange).toHaveBeenCalledTimes(1)

      // Returning to mobile emulation hides shortcuts UI again
      ctrl.setMatches('(max-width: 768px)', true)
      ctrl.setMatches('(hover: none) and (pointer: coarse)', true)
      expect(onChange).toHaveBeenCalledTimes(2)
      expect(onChange).toHaveBeenLastCalledWith(false)

      unsubscribe()
      ctrl.setMatches('(hover: none) and (pointer: coarse)', false)
      expect(onChange).toHaveBeenCalledTimes(2)
    })
  })

  describe('isMobileViewport', () => {
    it('returns true on portrait mobile viewports (<= 768px)', () => {
      restoreMatchMedia = mockMatchMedia({
        '(max-width: 768px)': true,
        '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)': false,
      }).restore
      expect(isMobileViewport()).toBe(true)
    })

    it('returns true on short landscape phone viewports (<= 500px tall and <= 960px wide)', () => {
      restoreMatchMedia = mockMatchMedia({
        '(max-width: 768px)': false,
        '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)': true,
      }).restore
      expect(isMobileViewport()).toBe(true)
    })

    it('returns false on desktop viewports and wide laptops with bottom-docked DevTools', () => {
      restoreMatchMedia = mockMatchMedia({
        '(max-width: 768px)': false,
        '(max-height: 500px) and (max-width: 960px) and (orientation: landscape)': false,
      }).restore
      expect(isMobileViewport()).toBe(false)
    })

    it('notifies subscribeViewportCapabilities when mobile viewport status flips', () => {
      const ctrl = mockMatchMedia({
        '(max-width: 768px)': false,
      })
      restoreMatchMedia = ctrl.restore

      const onChange = vi.fn()
      const unsubscribe = subscribeViewportCapabilities(onChange)
      ctrl.setMatches('(max-width: 768px)', true)
      expect(onChange).toHaveBeenCalledWith({
        shortcutsUiSupported: true,
        isMobileView: true,
      })

      ctrl.setMatches('(max-width: 768px)', false)
      expect(onChange).toHaveBeenLastCalledWith({
        shortcutsUiSupported: true,
        isMobileView: false,
      })
      unsubscribe()
    })

    it('returns a safe no-op unsubscribe when matchMedia is unavailable', () => {
      const original = window.matchMedia
      ;(window as unknown as { matchMedia?: typeof window.matchMedia }).matchMedia = undefined
      try {
        const unsubscribe = subscribeViewportCapabilities(vi.fn())
        expect(() => unsubscribe()).not.toThrow()
      } finally {
        window.matchMedia = original
      }
    })
  })

  describe('isFullscreenSupported', () => {
    it('returns false when documentElement lacks requestFullscreen', () => {
      const root = document.documentElement as unknown as {
        requestFullscreen?: () => Promise<void>
      }
      const original = root.requestFullscreen
      root.requestFullscreen = undefined
      try {
        expect(isFullscreenSupported()).toBe(false)
      } finally {
        root.requestFullscreen = original
      }
    })

    it('returns true when fullscreenEnabled is not false and requestFullscreen is a function', () => {
      const root = document.documentElement as unknown as {
        requestFullscreen?: () => Promise<void>
      }
      const original = root.requestFullscreen
      root.requestFullscreen = vi.fn().mockResolvedValue(undefined)
      try {
        expect(isFullscreenSupported()).toBe(true)
      } finally {
        root.requestFullscreen = original
      }
    })
  })
})
