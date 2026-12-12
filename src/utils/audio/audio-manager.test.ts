import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PreferencesManager } from '../../store/preferences-manager'
import { MockAudioContext, type MockGainNode } from '../../test/web-audio-mock'
import { AudioManager, NARRATION_STATE_EVENT } from './audio-manager'

interface AudioContextWindow {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

interface AudioManagerInternals {
  ctx: MockAudioContext | null
  isInitialized: boolean
  masterGain: MockGainNode | null
  ambientGain: MockGainNode | null
}

const getAudioWindow = (): AudioContextWindow => window as unknown as AudioContextWindow

const getInternals = (audio: AudioManager): AudioManagerInternals =>
  audio as unknown as AudioManagerInternals

describe('AudioManager', () => {
  let originalAudioContext: typeof AudioContext | undefined
  let originalWebkitAudioContext: typeof AudioContext | undefined

  beforeEach(() => {
    localStorage.clear()
    PreferencesManager.load()
    const audioWin = getAudioWindow()
    originalAudioContext = audioWin.AudioContext
    originalWebkitAudioContext = audioWin.webkitAudioContext
    audioWin.AudioContext = MockAudioContext as unknown as typeof AudioContext
    audioWin.webkitAudioContext = undefined
  })

  afterEach(() => {
    const audioWin = getAudioWindow()
    audioWin.AudioContext = originalAudioContext
    audioWin.webkitAudioContext = originalWebkitAudioContext
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('initializes muted by default if no localStorage flag exists', () => {
    const audio = new AudioManager()
    expect(audio.getAudioEnabled()).toBe(false)
    audio.dispose()
  })

  it('toggles audio state and persists to localStorage', () => {
    const audio = new AudioManager()
    const enabled = audio.toggle()
    expect(enabled).toBe(true)
    expect(audio.getAudioEnabled()).toBe(true)
    const prefsTrue = JSON.parse(localStorage.getItem('solar-system-3d') || '{}')
    expect(prefsTrue.audioEnabled).toBe(true)

    const disabled = audio.toggle()
    expect(disabled).toBe(false)
    expect(audio.getAudioEnabled()).toBe(false)
    const prefsFalse = JSON.parse(localStorage.getItem('solar-system-3d') || '{}')
    expect(prefsFalse.audioEnabled).toBe(false)

    audio.dispose()
  })

  it('plays all interactive SFX without throwing errors when running', () => {
    const audio = new AudioManager()
    audio.setEnabled(true)

    expect(() => audio.playSelect()).not.toThrow()
    expect(() => audio.playTick()).not.toThrow()
    expect(() => audio.playWarp()).not.toThrow()
    expect(() => audio.playShutter()).not.toThrow()

    const ctx = getInternals(audio).ctx!
    // 6 ambient oscillators + select(enable) + select + tick + warp + shutter(2)
    expect(ctx.createdOscillators.length).toBeGreaterThanOrEqual(12)
    audio.dispose()
  })

  it('supports webkitAudioContext fallback when AudioContext is absent', () => {
    const audioWin = getAudioWindow()
    audioWin.AudioContext = undefined
    audioWin.webkitAudioContext = MockAudioContext as unknown as typeof AudioContext

    const audio = new AudioManager()
    audio.setEnabled(true)
    expect(getInternals(audio).isInitialized).toBe(true)
    audio.dispose()
  })

  it('handles Web Audio API unavailability gracefully', () => {
    const audioWin = getAudioWindow()
    audioWin.AudioContext = undefined
    audioWin.webkitAudioContext = undefined

    const audio = new AudioManager()
    expect(() => audio.setEnabled(true)).not.toThrow()
    expect(() => audio.playSelect()).not.toThrow()
    expect(() => audio.playTick()).not.toThrow()
    expect(() => audio.playWarp()).not.toThrow()
    expect(() => audio.playShutter()).not.toThrow()
    expect(() => audio.dispose()).not.toThrow()
  })

  it('cleans up partial AudioContext initialization on constructor or node errors', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const closeSpy = vi.fn().mockResolvedValue(undefined)
    class FailingAudioContext extends MockAudioContext {
      override close = closeSpy
      override createGain(): never {
        throw new Error('gain node failure')
      }
    }
    getAudioWindow().AudioContext = FailingAudioContext as unknown as typeof AudioContext

    const audio = new AudioManager()
    audio.setEnabled(true)
    expect(warnSpy).toHaveBeenCalledWith(
      'Web Audio API not supported or blocked:',
      expect.any(Error),
    )
    expect(closeSpy).toHaveBeenCalled()
    expect(getInternals(audio).ctx).toBeNull()
    expect(getInternals(audio).isInitialized).toBe(false)
    audio.dispose()
  })

  it('disposes all nodes and closes audio context even if an oscillator stop throws', () => {
    const audio = new AudioManager()
    audio.setEnabled(true)
    const ctx = getInternals(audio).ctx!
    ctx.createdOscillators[0].stop.mockImplementation(() => {
      throw new Error('already stopped')
    })

    audio.dispose()
    expect(ctx.close).toHaveBeenCalledTimes(1)
    expect(getInternals(audio).ctx).toBeNull()
    expect(getInternals(audio).masterGain).toBeNull()
    expect(audio.getAudioEnabled()).toBe(true) // retains preference
  })

  it('restores audio on the first user gesture after reload when previously enabled', () => {
    localStorage.setItem('solar-system-3d', JSON.stringify({ audioEnabled: true }))
    PreferencesManager.set('audioEnabled', true)

    const audio = new AudioManager()
    expect(audio.getAudioEnabled()).toBe(true)
    expect(getInternals(audio).ctx).toBeNull()

    window.dispatchEvent(new Event('pointerdown'))
    expect(getInternals(audio).ctx).not.toBeNull()
    expect(getInternals(audio).isInitialized).toBe(true)

    audio.dispose()
    PreferencesManager.set('audioEnabled', false)
  })

  it('unbinds pending unlock listener if disabled before the first gesture', () => {
    PreferencesManager.set('audioEnabled', true)
    const audio = new AudioManager()
    audio.setEnabled(false)

    window.dispatchEvent(new Event('keydown'))
    expect(getInternals(audio).ctx).toBeNull()
    audio.dispose()
  })

  it('does not create an AudioContext on gesture when audio is disabled', () => {
    const audio = new AudioManager()
    window.dispatchEvent(new Event('pointerdown'))
    expect(getInternals(audio).ctx).toBeNull()
    audio.dispose()
  })

  it('waits for suspended AudioContext.resume() before fading in and playing confirmation ping', async () => {
    let resolveResume!: () => void
    class SuspendedAudioContext extends MockAudioContext {
      override state: AudioContextState = 'suspended'
      override resume = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            resolveResume = () => {
              this.state = 'running'
              resolve()
            }
          }),
      )
    }
    getAudioWindow().AudioContext = SuspendedAudioContext as unknown as typeof AudioContext

    const audio = new AudioManager()
    const selectSpy = vi.spyOn(audio, 'playSelect')
    audio.setEnabled(true)

    expect(selectSpy).not.toHaveBeenCalled()
    resolveResume()
    await Promise.resolve()
    await Promise.resolve()

    expect(selectSpy).toHaveBeenCalledTimes(1)
    audio.dispose()
  })

  it('skips fade-in if disabled while suspended AudioContext.resume() is pending', async () => {
    let resolveResume!: () => void
    class SuspendedAudioContext extends MockAudioContext {
      override state: AudioContextState = 'suspended'
      override resume = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            resolveResume = () => {
              this.state = 'running'
              resolve()
            }
          }),
      )
    }
    getAudioWindow().AudioContext = SuspendedAudioContext as unknown as typeof AudioContext

    const audio = new AudioManager()
    const selectSpy = vi.spyOn(audio, 'playSelect')
    audio.setEnabled(true)
    audio.setEnabled(false)
    resolveResume()
    await Promise.resolve()
    await Promise.resolve()

    expect(selectSpy).not.toHaveBeenCalled()
    audio.dispose()
  })

  it('tolerates synchronous or throwing AudioContext.resume()', () => {
    class SyncResumeContext extends MockAudioContext {
      override state: AudioContextState = 'suspended'
      override resume = vi.fn(() => undefined as unknown as Promise<void>)
    }
    getAudioWindow().AudioContext = SyncResumeContext as unknown as typeof AudioContext

    const audio = new AudioManager()
    expect(() => audio.setEnabled(true)).not.toThrow()
    audio.dispose()

    class ThrowingResumeContext extends MockAudioContext {
      override state: AudioContextState = 'suspended'
      override resume = vi.fn(() => {
        throw new Error('autoplay blocked')
      })
    }
    getAudioWindow().AudioContext = ThrowingResumeContext as unknown as typeof AudioContext

    const audio2 = new AudioManager()
    expect(() => audio2.setEnabled(true)).not.toThrow()
    audio2.dispose()
  })

  it('anchors master gain before ramping and suspends the context after fade-out', () => {
    vi.useFakeTimers()
    const audio = new AudioManager()
    audio.setEnabled(true)
    const internals = getInternals(audio)
    const ctx = internals.ctx!
    ctx.suspend = vi.fn().mockResolvedValue(undefined)
    const gain = internals.masterGain!.gain
    gain.setValueAtTime.mockClear()

    audio.setEnabled(false)
    expect(gain.cancelScheduledValues).toHaveBeenCalled()
    expect(gain.setValueAtTime).toHaveBeenCalled()
    expect(gain.linearRampToValueAtTime).toHaveBeenCalled()

    vi.advanceTimersByTime(500)
    expect(ctx.suspend).toHaveBeenCalled()

    audio.dispose()
  })

  it('ducks the ambient bed while narration is speaking and ignores redundant state', () => {
    const audio = new AudioManager()
    // Ducking before init sets initial ambient gain level on init
    window.dispatchEvent(new CustomEvent(NARRATION_STATE_EVENT, { detail: { speaking: true } }))
    expect(audio.getDucked()).toBe(true)

    audio.setEnabled(true)
    const ambientGain = getInternals(audio).ambientGain!.gain
    expect(ambientGain.setValueAtTime).toHaveBeenCalledWith(0.12, 0)

    ambientGain.linearRampToValueAtTime.mockClear()
    // Redundant true does not reschedule ramp
    audio.setDucked(true)
    expect(ambientGain.linearRampToValueAtTime).not.toHaveBeenCalled()

    window.dispatchEvent(new CustomEvent(NARRATION_STATE_EVENT, { detail: { speaking: false } }))
    expect(audio.getDucked()).toBe(false)
    expect(ambientGain.linearRampToValueAtTime).toHaveBeenCalledWith(0.4, 1.2)
    audio.dispose()
  })
})
