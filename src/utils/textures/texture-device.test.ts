import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isDataSaverEnabled,
  isLowPowerMobileDevice,
  isMobileTextureViewport,
} from './texture-device'

describe('texture-device', () => {
  const origInnerWidth = window.innerWidth
  const origMatchMedia = window.matchMedia
  const origUA = Object.getOwnPropertyDescriptor(navigator, 'userAgent')
  const origConn = Object.getOwnPropertyDescriptor(navigator, 'connection')
  const origMem = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory')
  const origCores = Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency')

  afterEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(window, 'innerWidth', { value: origInnerWidth, configurable: true })
    window.matchMedia = origMatchMedia
    if (origUA) {
      Object.defineProperty(navigator, 'userAgent', origUA)
    }
    if (origConn) {
      Object.defineProperty(navigator, 'connection', origConn)
    } else {
      delete (navigator as unknown as { connection?: unknown }).connection
    }
    if (origMem) {
      Object.defineProperty(navigator, 'deviceMemory', origMem)
    } else {
      delete (navigator as unknown as { deviceMemory?: unknown }).deviceMemory
    }
    if (origCores) {
      Object.defineProperty(navigator, 'hardwareConcurrency', origCores)
    } else {
      delete (navigator as unknown as { hardwareConcurrency?: unknown }).hardwareConcurrency
    }
  })

  it('detects mobile viewports, data-saver, and low-power mobile devices accurately', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true })
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      configurable: true,
    })
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia

    expect(isMobileTextureViewport()).toBe(false)
    expect(isDataSaverEnabled()).toBe(false)
    expect(isLowPowerMobileDevice()).toBe(false)

    // Tablet with coarse pointer at <= 1024px
    Object.defineProperty(window, 'innerWidth', { value: 900, configurable: true })
    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia
    expect(isMobileTextureViewport()).toBe(true)

    // High-spec mobile without data saver -> not low power
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true })
    Object.defineProperty(navigator, 'deviceMemory', { value: 8, configurable: true })
    expect(isLowPowerMobileDevice()).toBe(false)

    // Low core count triggers low-power mobile
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true })
    expect(isLowPowerMobileDevice()).toBe(true)

    // Data-saver mode triggers low-power mobile
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true })
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
      configurable: true,
    })
    expect(isDataSaverEnabled()).toBe(true)
    expect(isLowPowerMobileDevice()).toBe(true)

    // Mobile UA at wider viewport still classifies as mobile texture viewport
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true })
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
      configurable: true,
    })
    expect(isMobileTextureViewport()).toBe(true)
  })
})
