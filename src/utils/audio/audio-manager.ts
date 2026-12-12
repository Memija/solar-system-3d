/**
 * Procedural Cosmic Audio Engine using Web Audio API.
 * Synthesizes deep space ambient drones and interactive audio cues with zero external audio assets.
 */

import { PreferencesManager } from '../../store/preferences-manager'
import {
  type AmbientGraphHandle,
  buildAmbientGraph,
  disposeAmbientGraph,
  safeDisconnect,
} from './ambient-synth'
import { playSelectSfx, playShutterSfx, playTickSfx, playWarpSfx } from './sound-effects'

/** Window/EventBus event dispatched by AudioNarrator when speech starts/stops. */
export const NARRATION_STATE_EVENT = 'audio-narration-state' as const

const MIN_GAIN = 0.0001
const MASTER_VOLUME = 0.5
const SFX_LEVEL = 0.5
const FADE_IN_SEC = 0.35
const FADE_OUT_SEC = 0.25
const SUSPEND_BUFFER_MS = 50
const AMBIENT_LEVEL = 0.4
const AMBIENT_DUCKED_LEVEL = 0.12
const DUCK_IN_SEC = 0.4
const DUCK_OUT_SEC = 1.2

export class AudioManager {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private ambientGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private ambientGraph: AmbientGraphHandle | null = null

  private isEnabled: boolean = false
  private isInitialized: boolean = false
  private isDucked: boolean = false
  private suspendTimer: ReturnType<typeof setTimeout> | null = null
  private unlockHandler: (() => void) | null = null
  private narrationHandler: ((e: Event) => void) | null = null

  constructor() {
    this.isEnabled = PreferencesManager.get('audioEnabled')
    if (this.isEnabled) {
      this.bindUnlockGesture()
    }

    if (typeof window !== 'undefined') {
      this.narrationHandler = (e: Event) => {
        const detail = (e as CustomEvent<{ speaking?: boolean }>).detail
        this.setDucked(Boolean(detail?.speaking))
      }
      window.addEventListener(NARRATION_STATE_EVENT, this.narrationHandler)
    }
  }

  private bindUnlockGesture(): void {
    if (this.unlockHandler || typeof window === 'undefined') {
      return
    }
    this.unlockHandler = () => {
      this.unbindUnlockGesture()
      if (!this.isEnabled) {
        return
      }
      if (!this.initAudioContext()) {
        return
      }
      this.resumeContext()
    }
    window.addEventListener('pointerdown', this.unlockHandler, { passive: true })
    window.addEventListener('keydown', this.unlockHandler, { passive: true })
  }

  private unbindUnlockGesture(): void {
    if (!this.unlockHandler || typeof window === 'undefined') {
      return
    }
    window.removeEventListener('pointerdown', this.unlockHandler)
    window.removeEventListener('keydown', this.unlockHandler)
    this.unlockHandler = null
  }

  private initAudioContext(): boolean {
    if (this.isInitialized && this.ctx) {
      return true
    }

    try {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext
      if (!AudioCtxClass) {
        return false
      }

      const ctx = new AudioCtxClass()
      this.ctx = ctx
      const now = ctx.currentTime

      this.masterGain = ctx.createGain()
      this.masterGain.gain.setValueAtTime(MIN_GAIN, now)
      this.masterGain.connect(ctx.destination)

      this.ambientGain = ctx.createGain()
      this.ambientGain.gain.setValueAtTime(
        this.isDucked ? AMBIENT_DUCKED_LEVEL : AMBIENT_LEVEL,
        now,
      )
      this.ambientGain.connect(this.masterGain)

      this.sfxGain = ctx.createGain()
      this.sfxGain.gain.setValueAtTime(SFX_LEVEL, now)
      this.sfxGain.connect(this.masterGain)

      this.ambientGraph = buildAmbientGraph(ctx, this.ambientGain)
      this.isInitialized = true
      return true
    } catch (e) {
      this.cleanupAudioNodes()
      console.warn('Web Audio API not supported or blocked:', e)
      return false
    }
  }

  private cleanupAudioNodes(): void {
    disposeAmbientGraph(this.ambientGraph)
    this.ambientGraph = null
    safeDisconnect(this.ambientGain)
    safeDisconnect(this.sfxGain)
    safeDisconnect(this.masterGain)
    this.ambientGain = null
    this.sfxGain = null
    this.masterGain = null
    if (this.ctx && this.ctx.state !== 'closed') {
      try {
        this.ctx.close?.().catch(() => {})
      } catch (e) {
        console.warn('Error closing AudioContext:', e)
      }
    }
    this.ctx = null
    this.isInitialized = false
  }

  private rampParam(param: AudioParam, target: number, duration: number): void {
    if (!this.ctx) {
      return
    }
    const now = this.ctx.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(Math.max(param.value, MIN_GAIN), now)
    param.linearRampToValueAtTime(Math.max(target, MIN_GAIN), now + duration)
  }

  private clearSuspendTimer(): void {
    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }
  }

  private resumeContext(onRunning?: () => void): void {
    if (!this.ctx || !this.masterGain) {
      return
    }
    this.clearSuspendTimer()

    const fadeIn = () => {
      if (!this.ctx || !this.masterGain || !this.isEnabled) {
        return
      }
      this.rampParam(this.masterGain.gain, MASTER_VOLUME, FADE_IN_SEC)
      onRunning?.()
    }

    if (this.ctx.state === 'running') {
      fadeIn()
      return
    }

    try {
      const p = this.ctx.resume()
      if (p && typeof p.then === 'function') {
        p.then(fadeIn).catch(() => {})
      } else {
        fadeIn()
      }
    } catch {
      // Ignore resume failures (autoplay policies)
    }
  }

  public toggle(): boolean {
    return this.setEnabled(!this.isEnabled)
  }

  public setEnabled(enable: boolean): boolean {
    this.isEnabled = enable
    PreferencesManager.set('audioEnabled', enable)
    this.unbindUnlockGesture()

    if (enable) {
      if (this.initAudioContext()) {
        this.resumeContext(() => this.playSelect())
      }
    } else if (this.ctx && this.masterGain) {
      this.rampParam(this.masterGain.gain, MIN_GAIN, FADE_OUT_SEC)
      this.clearSuspendTimer()
      this.suspendTimer = setTimeout(
        () => {
          this.suspendTimer = null
          if (!this.isEnabled && this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend?.().catch(() => {})
          }
        },
        FADE_OUT_SEC * 1000 + SUSPEND_BUFFER_MS,
      )
    }

    return this.isEnabled
  }

  public getAudioEnabled(): boolean {
    return this.isEnabled
  }

  public setDucked(ducked: boolean): void {
    if (this.isDucked === ducked) {
      return
    }
    this.isDucked = ducked
    if (this.ctx && this.ambientGain) {
      this.rampParam(
        this.ambientGain.gain,
        ducked ? AMBIENT_DUCKED_LEVEL : AMBIENT_LEVEL,
        ducked ? DUCK_IN_SEC : DUCK_OUT_SEC,
      )
    }
  }

  public getDucked(): boolean {
    return this.isDucked
  }

  private runSfx(play: (ctx: AudioContext, destination: GainNode) => void): void {
    if (!this.isEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      return
    }
    play(this.ctx, this.sfxGain)
  }

  public playSelect(): void {
    this.runSfx(playSelectSfx)
  }

  public playTick(): void {
    this.runSfx(playTickSfx)
  }

  public playWarp(): void {
    this.runSfx(playWarpSfx)
  }

  public playShutter(): void {
    this.runSfx(playShutterSfx)
  }

  public dispose(): void {
    this.clearSuspendTimer()
    this.unbindUnlockGesture()
    if (this.narrationHandler && typeof window !== 'undefined') {
      window.removeEventListener(NARRATION_STATE_EVENT, this.narrationHandler)
      this.narrationHandler = null
    }
    this.cleanupAudioNodes()
  }
}
