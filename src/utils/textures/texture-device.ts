/**
 * Device, viewport, and bandwidth capability probes used to size textures and scene quality.
 */

export function isMobileTextureViewport(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  if (window.innerWidth > 0 && window.innerWidth <= 768) {
    return true
  }
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  if (hasCoarsePointer && window.innerWidth <= 1024) {
    return true
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  return /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
}

export function isDataSaverEnabled(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData)
}

export function isLowPowerMobileDevice(): boolean {
  if (!isMobileTextureViewport()) {
    return false
  }
  if (isDataSaverEnabled()) {
    return true
  }
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 4
  const lowMemory =
    typeof navigator !== 'undefined' &&
    typeof navigator.deviceMemory === 'number' &&
    navigator.deviceMemory > 0 &&
    navigator.deviceMemory <= 4
  return lowCores || lowMemory
}
