/**
 * Procedural Cosmic Audio Engine using Web Audio API.
 * Synthesizes deep space ambient drones and interactive audio cues with zero external audio assets.
 */

import { PreferencesManager } from '../../store/preferences-manager'
import { buildAmbientGraph } from './ambient-synth'

/** Window event dispatched by AudioNarrator when speech starts/stops. */
export const NARRATION_STATE_EVENT = 'audio-narration-state'

const FADE_IN_SEC = 0.35
const FADE_OUT_SEC = 0.25
const AMBIENT_LEVEL = 0.4
const AMBIENT_DUCKED_LEVEL = 0.12

export class AudioManager {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private ambientGain: GainNode | null = null
  private sfxGain: GainNode | null = null

  private oscillators: OscillatorNode[] = []
  private ambientFilter: BiquadFilterNode | null = null
  private noiseNode: AudioBufferSourceNode | null = null
  private noiseFilter: BiquadFilterNode | null = null
  private noiseGain: GainNode | null = null

  private isEnabled: boolean = false
  private isInitialized: boolean = false
  private isDucked: boolean = false
  private volume: number = 0.5
  private suspendTimer: ReturnType<typeof setTimeout> | null = null
  private unlockHandler: (() => void) | null = null
  private narrationHandler: ((e: Event) => void) | null = null

  constructor() {
    this.isEnabled = PreferencesManager.get('audioEnabled')
    this.bindUnlockGesture()

    if (typeof window !== 'undefined') {
      this.narrationHandler = (e: Event) => {
        const detail = (e as CustomEvent<{ speaking?: boolean }>).detail
        this.setDucked(Boolean(detail?.speaking))
      }
      window.addEventListener(NARRATION_STATE_EVENT, this.narrationHandler)
    }
  }

  private bindUnlockGesture(): void {
    if (typeof window === 'undefined') {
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

      this.ctx = new AudioCtxClass()
      const now = this.ctx.currentTime

      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.setValueAtTime(0.0001, now)
      this.masterGain.connect(this.ctx.destination)

      this.ambientGain = this.ctx.createGain()
      this.ambientGain.gain.setValueAtTime(
        this.isDucked ? AMBIENT_DUCKED_LEVEL : AMBIENT_LEVEL,
        now,
      )
      this.ambientGain.connect(this.masterGain)

      this.sfxGain = this.ctx.createGain()
      this.sfxGain.gain.setValueAtTime(0.5, now)
      this.sfxGain.connect(this.masterGain)

      const graph = buildAmbientGraph(this.ctx, this.ambientGain)
      this.oscillators = graph.oscillators
      this.ambientFilter = graph.ambientFilter
      this.noiseNode = graph.noiseNode
      this.noiseFilter = graph.noiseFilter
      this.noiseGain = graph.noiseGain
      this.isInitialized = true
      return true
    } catch (e) {
      console.warn('Web Audio API not supported or blocked:', e)
      return false
    }
  }

  private rampParam(param: AudioParam, target: number, duration: number): void {
    if (!this.ctx) {
      return
    }
    const now = this.ctx.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(Math.max(param.value, 0.0001), now)
    param.linearRampToValueAtTime(Math.max(target, 0.0001), now + duration)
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
      this.rampParam(this.masterGain.gain, this.volume, FADE_IN_SEC)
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

    if (enable) {
      this.unbindUnlockGesture()
      if (this.initAudioContext()) {
        this.resumeContext(() => this.playSelect())
      }
    } else if (this.ctx && this.masterGain) {
      this.rampParam(this.masterGain.gain, 0.0001, FADE_OUT_SEC)
      this.clearSuspendTimer()
      this.suspendTimer = setTimeout(
        () => {
          this.suspendTimer = null
          if (!this.isEnabled && this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend?.().catch(() => {})
          }
        },
        FADE_OUT_SEC * 1000 + 50,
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
        ducked ? 0.4 : 1.2,
      )
    }
  }

  public getDucked(): boolean {
    return this.isDucked
  }

  private canPlaySfx(): boolean {
    return this.isEnabled && Boolean(this.ctx && this.sfxGain) && this.ctx?.state === 'running'
  }

  public playSelect(): void {
    if (!this.canPlaySfx()) {
      return
    }
    const ctx = this.ctx!
    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now)
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.25)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.2, now + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
      osc.connect(gain)
      gain.connect(this.sfxGain!)
      osc.start(now)
      osc.stop(now + 0.26)
    } catch {
      // Ignore audio interruption
    }
  }

  public playTick(): void {
    if (!this.canPlaySfx()) {
      return
    }
    const ctx = this.ctx!
    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(1400, now)
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.05)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.12, now + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
      osc.connect(gain)
      gain.connect(this.sfxGain!)
      osc.start(now)
      osc.stop(now + 0.06)
    } catch {
      // Ignore audio interruption
    }
  }

  public playWarp(): void {
    if (!this.canPlaySfx()) {
      return
    }
    const ctx = this.ctx!
    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(120, now)
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(200, now)
      filter.frequency.exponentialRampToValueAtTime(800, now + 0.2)
      filter.frequency.exponentialRampToValueAtTime(150, now + 0.5)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.15, now + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
      osc.connect(filter)
      filter.connect(gain)
      gain.connect(this.sfxGain!)
      osc.start(now)
      osc.stop(now + 0.52)
    } catch {
      // Ignore audio interruption
    }
  }

  public playShutter(): void {
    if (!this.canPlaySfx()) {
      return
    }
    const ctx = this.ctx!
    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(2400, now)
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.08)
      gain.gain.setValueAtTime(0.3, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
      osc.connect(gain)
      gain.connect(this.sfxGain!)
      osc.start(now)
      osc.stop(now + 0.09)

      const osc2 = ctx.createOscillator()
      const gain2 = ctx.createGain()
      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(1200, now + 0.09)
      osc2.frequency.exponentialRampToValueAtTime(400, now + 0.18)
      gain2.gain.setValueAtTime(0.0001, now)
      gain2.gain.setValueAtTime(0.2, now + 0.09)
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      osc2.connect(gain2)
      gain2.connect(this.sfxGain!)
      osc2.start(now + 0.09)
      osc2.stop(now + 0.19)
    } catch {
      // Ignore audio interruption
    }
  }

  public dispose(): void {
    this.clearSuspendTimer()
    this.unbindUnlockGesture()
    if (this.narrationHandler && typeof window !== 'undefined') {
      window.removeEventListener(NARRATION_STATE_EVENT, this.narrationHandler)
      this.narrationHandler = null
    }
    try {
      this.oscillators.forEach((o) => {
        o.stop()
        o.disconnect()
      })
      if (this.noiseNode) {
        this.noiseNode.stop()
        this.noiseNode.disconnect()
      }
      this.noiseFilter?.disconnect()
      this.noiseGain?.disconnect()
      this.ambientFilter?.disconnect()
      this.ambientGain?.disconnect()
      this.sfxGain?.disconnect()
      this.masterGain?.disconnect()
      if (this.ctx && this.ctx.state !== 'closed') {
        this.ctx.close().catch(() => {})
      }
    } catch (e) {
      console.warn('Error during AudioManager disposal:', e)
    }
    this.oscillators = []
    this.noiseNode = null
    this.ctx = null
    this.isInitialized = false
  }
}
