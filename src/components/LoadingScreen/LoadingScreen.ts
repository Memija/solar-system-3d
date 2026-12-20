import * as THREE from 'three'

import { i18n } from '../../i18n'
import type { LoadingScreenOptions } from '../../types'
import { createDefaultLoadingElement } from './LoadingScreenTemplate'

export type { LoadingScreenOptions }

const DEFAULT_MIN_DISPLAY_DURATION_MS = 650
const DEFAULT_SAFETY_TIMEOUT_MS = 10000
const INITIAL_TARGET_PROGRESS = 10
const HYDRATED_MIN_TARGET_PROGRESS = 20
const COMPLETE_SNAP_THRESHOLD = 99.5
const COMPLETE_FADE_DURATION_MS = 320

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

export class LoadingScreen {
  private readonly element: HTMLElement
  private readonly progressBar: HTMLElement | null = null
  private readonly percentageLabel: HTMLElement | null = null
  private readonly statusLabel: HTMLElement | null = null
  private readonly subsystemsLabel: HTMLElement | null = null
  private readonly badgeLabel: HTMLElement | null = null
  private readonly subtitleLabel: HTMLElement | null = null
  private hasCustomStatus: boolean = false
  private hasCustomSubsystems: boolean = false
  private unsubscribeI18n: (() => void) | null = null
  private restoreLoadingManager: (() => void) | null = null

  private currentProgress: number = 0
  private targetProgress: number = INITIAL_TARGET_PROGRESS
  private isCompleted: boolean = false
  private isDisposed: boolean = false
  private readonly minDisplayDuration: number
  private readonly startTime: number
  private rafId: number | null = null
  private completeRafId: number | null = null
  private safetyTimeoutId: ReturnType<typeof setTimeout> | null = null
  private pendingTimerId: ReturnType<typeof setTimeout> | null = null
  private pendingTimerResolve: (() => void) | null = null
  private pendingCompleteResolve: (() => void) | null = null

  private totalAssets: number = 0
  private loadedAssets: number = 0

  constructor(options: LoadingScreenOptions = {}) {
    this.minDisplayDuration = options.minDisplayDuration ?? DEFAULT_MIN_DISPLAY_DURATION_MS
    this.startTime = nowMs()

    let existing = document.getElementById('loading-screen')
    if (!existing) {
      existing = createDefaultLoadingElement()
      document.body.prepend(existing)
    }
    this.element = existing

    this.progressBar = this.element.querySelector('.loading-progress-bar')
    this.percentageLabel = this.element.querySelector('.loading-percentage')
    this.statusLabel = this.element.querySelector('.loading-status-text')
    this.subsystemsLabel = this.element.querySelector('.loading-subsystems')
    this.badgeLabel = this.element.querySelector('.loading-badge span:last-child')
    this.subtitleLabel = this.element.querySelector('.loading-subtitle')

    this.applyTranslations()

    this.unsubscribeI18n = i18n.onLanguageChange(() => {
      this.applyTranslations()
    })

    window.loadingScreenInitialized = true

    if (this.progressBar && this.progressBar.style.width) {
      const parsed = parseFloat(this.progressBar.style.width)
      if (Number.isFinite(parsed) && parsed > 0) {
        const clamped = Math.min(100, parsed)
        this.currentProgress = clamped
        this.targetProgress = Math.min(100, Math.max(clamped, HYDRATED_MIN_TARGET_PROGRESS))
      }
    }

    this.updateUI(this.currentProgress)
    this.setupThreeLoadingManager()
    this.startInterpolationLoop()

    const safetyTimeout = options.safetyTimeoutDuration ?? DEFAULT_SAFETY_TIMEOUT_MS
    this.safetyTimeoutId = setTimeout(() => {
      if (!this.isCompleted && !this.isDisposed) {
        console.warn('[LoadingScreen] Safety timeout reached, forcing completion.')
        void this.complete()
      }
    }, safetyTimeout)
  }

  public applyTranslations(): void {
    if (this.isDisposed) {
      return
    }
    if (this.badgeLabel) {
      this.badgeLabel.textContent = i18n.t('loading.boot')
    }
    if (this.subtitleLabel) {
      this.subtitleLabel.textContent = i18n.t('loading.subtitle')
    }
    if (this.isCompleted) {
      if (this.statusLabel) {
        this.statusLabel.textContent = i18n.t('loading.ready')
      }
      if (this.subsystemsLabel) {
        this.subsystemsLabel.textContent = i18n.t('loading.online')
      }
    } else {
      if (!this.hasCustomStatus && this.statusLabel) {
        this.statusLabel.textContent = i18n.t('loading.core')
      }
      if (!this.hasCustomSubsystems && this.subsystemsLabel) {
        this.subsystemsLabel.textContent = i18n.t('loading.standby')
      }
    }
  }

  private setupThreeLoadingManager(): void {
    const manager = THREE.DefaultLoadingManager

    const originalOnStart = manager.onStart
    const originalOnProgress = manager.onProgress
    const originalOnLoad = manager.onLoad
    const originalOnError = manager.onError

    const wrappedOnStart: NonNullable<THREE.LoadingManager['onStart']> = (
      url,
      itemsLoaded,
      itemsTotal,
    ) => {
      originalOnStart?.(url, itemsLoaded, itemsTotal)
      if (this.isDisposed) {
        return
      }
      this.totalAssets = itemsTotal
      this.loadedAssets = itemsLoaded
      this.setProgress(
        Math.max(this.targetProgress, 35),
        i18n.t('loading.acquiring'),
        `${i18n.t('loading.assets')}: ${itemsLoaded}/${itemsTotal}`,
      )
    }

    const wrappedOnProgress: NonNullable<THREE.LoadingManager['onProgress']> = (
      url,
      itemsLoaded,
      itemsTotal,
    ) => {
      originalOnProgress?.(url, itemsLoaded, itemsTotal)
      if (this.isDisposed) {
        return
      }
      this.totalAssets = itemsTotal
      this.loadedAssets = itemsLoaded
      const assetRatio = itemsTotal > 0 ? itemsLoaded / itemsTotal : 1
      const computedProgress = 40 + assetRatio * 52
      this.setProgress(
        computedProgress,
        assetRatio >= 1 ? i18n.t('loading.calibrating') : i18n.t('loading.streaming'),
        `${i18n.t('loading.assets')}: ${itemsLoaded}/${itemsTotal}`,
      )
    }

    const wrappedOnLoad: NonNullable<THREE.LoadingManager['onLoad']> = () => {
      originalOnLoad?.()
      if (this.isDisposed) {
        return
      }
      this.setProgress(95, i18n.t('loading.synchronizing'), i18n.t('loading.loaded'))
    }

    const wrappedOnError: NonNullable<THREE.LoadingManager['onError']> = (url) => {
      originalOnError?.(url)
      if (this.isDisposed) {
        return
      }
      console.warn(`[LoadingScreen] Warning: Asset failed to load: ${url}`)
    }

    manager.onStart = wrappedOnStart
    manager.onProgress = wrappedOnProgress
    manager.onLoad = wrappedOnLoad
    manager.onError = wrappedOnError

    this.restoreLoadingManager = () => {
      if (manager.onStart === wrappedOnStart) {
        manager.onStart = originalOnStart
      }
      if (manager.onProgress === wrappedOnProgress) {
        manager.onProgress = originalOnProgress
      }
      if (manager.onLoad === wrappedOnLoad) {
        manager.onLoad = originalOnLoad
      }
      if (manager.onError === wrappedOnError) {
        manager.onError = originalOnError
      }
    }
  }

  private startInterpolationLoop(): void {
    const tick = () => {
      if (this.isDisposed) {
        this.rafId = null
        return
      }

      if (this.currentProgress < this.targetProgress) {
        const diff = this.targetProgress - this.currentProgress
        const step =
          this.targetProgress >= 100 ? Math.max(diff * 0.35, 3.0) : Math.max(diff * 0.14, 0.5)
        this.currentProgress = Math.min(this.currentProgress + step, this.targetProgress)
        this.updateUI(this.currentProgress)
      }

      if (this.isCompleted && this.currentProgress >= 100) {
        this.rafId = null
        return
      }

      this.rafId = requestAnimationFrame(tick)
    }

    this.rafId = requestAnimationFrame(tick)
  }

  private updateUI(progress: number): void {
    const rounded = Math.round(progress)
    if (this.progressBar) {
      this.progressBar.style.width = `${progress}%`
    }
    if (this.percentageLabel) {
      this.percentageLabel.textContent = `${rounded}%`
    }
  }

  private waitCancellable(delayMs: number): Promise<void> {
    return new Promise<void>((resolve) => {
      this.pendingTimerResolve = resolve
      this.pendingTimerId = setTimeout(() => {
        this.pendingTimerId = null
        this.pendingTimerResolve = null
        resolve()
      }, delayMs)
    })
  }

  public setProgress(target: number, statusText?: string, subsystemsText?: string): void {
    if (this.isDisposed || !Number.isFinite(target)) {
      return
    }
    this.targetProgress = Math.min(100, Math.max(this.targetProgress, target))

    if (statusText && this.statusLabel) {
      this.hasCustomStatus = true
      this.statusLabel.textContent = statusText
    }

    if (subsystemsText && this.subsystemsLabel) {
      this.hasCustomSubsystems = true
      this.subsystemsLabel.textContent = subsystemsText
    }
  }

  public setStatus(statusText: string, isComplete: boolean = false): void {
    if (this.isDisposed) {
      return
    }
    this.hasCustomStatus = true
    if (this.statusLabel) {
      this.statusLabel.textContent = statusText
      this.statusLabel.classList.toggle('status-complete', isComplete)
    }
  }

  public async complete(): Promise<void> {
    if (this.isCompleted || this.isDisposed) {
      return
    }
    this.isCompleted = true

    if (this.safetyTimeoutId) {
      clearTimeout(this.safetyTimeoutId)
      this.safetyTimeoutId = null
    }

    this.targetProgress = 100
    if (nowMs() - this.startTime >= this.minDisplayDuration) {
      this.currentProgress = 100
      this.updateUI(100)
    } else {
      await new Promise<void>((resolve) => {
        this.pendingCompleteResolve = resolve
        const check = () => {
          if (this.currentProgress >= COMPLETE_SNAP_THRESHOLD || this.isDisposed) {
            this.completeRafId = null
            this.pendingCompleteResolve = null
            if (!this.isDisposed) {
              this.currentProgress = 100
              this.updateUI(100)
            }
            resolve()
          } else {
            this.completeRafId = requestAnimationFrame(check)
          }
        }
        check()
      })
    }

    if (this.isDisposed) {
      return
    }

    this.setStatus(i18n.t('loading.ready'), true)
    if (this.subsystemsLabel) {
      this.subsystemsLabel.textContent = i18n.t('loading.online')
    }

    const remainingWait = Math.max(0, this.minDisplayDuration - (nowMs() - this.startTime))
    if (remainingWait > 0) {
      await this.waitCancellable(remainingWait)
    }
    if (this.isDisposed) {
      return
    }

    this.element.classList.add('is-complete')
    await this.waitCancellable(COMPLETE_FADE_DURATION_MS)
    if (this.isDisposed) {
      return
    }

    this.element.classList.add('is-hidden')
    this.dispose()
  }

  public getElement(): HTMLElement {
    return this.element
  }

  public getProgress(): number {
    return this.currentProgress
  }

  public isFinished(): boolean {
    return this.isCompleted
  }

  public getAssetProgress(): { loaded: number; total: number } {
    return { loaded: this.loadedAssets, total: this.totalAssets }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true

    if (this.restoreLoadingManager) {
      this.restoreLoadingManager()
      this.restoreLoadingManager = null
    }

    if (this.unsubscribeI18n) {
      this.unsubscribeI18n()
      this.unsubscribeI18n = null
    }

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }

    if (this.completeRafId !== null) {
      cancelAnimationFrame(this.completeRafId)
      this.completeRafId = null
    }

    if (this.pendingCompleteResolve) {
      const resolve = this.pendingCompleteResolve
      this.pendingCompleteResolve = null
      resolve()
    }

    if (this.pendingTimerId !== null) {
      clearTimeout(this.pendingTimerId)
      this.pendingTimerId = null
    }

    if (this.pendingTimerResolve) {
      const resolve = this.pendingTimerResolve
      this.pendingTimerResolve = null
      resolve()
    }

    if (this.safetyTimeoutId) {
      clearTimeout(this.safetyTimeoutId)
      this.safetyTimeoutId = null
    }

    if (this.element.parentNode) {
      this.element.parentNode.removeChild(this.element)
    }
  }
}
