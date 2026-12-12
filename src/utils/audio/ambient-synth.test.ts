import { afterEach, describe, expect, it, vi } from 'vitest'

import { MockAudioContext, MockGainNode } from '../../test/web-audio-mock'
import {
  buildAmbientGraph,
  createLoopingPinkNoise,
  disposeAmbientGraph,
  safeDisconnect,
} from './ambient-synth'

describe('ambient-synth', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('builds a seamlessly looping finite pink-noise buffer with expected length', () => {
    const ctx = new MockAudioContext()
    ctx.sampleRate = 8000

    const buffer = createLoopingPinkNoise(ctx as unknown as AudioContext)
    const data = buffer.getChannelData(0)

    expect(data.length).toBe(64000)
    let allFinite = true
    let hasNonZero = false
    for (let i = 0; i < data.length; i++) {
      if (!Number.isFinite(data[i])) {
        allFinite = false
      }
      if (data[i] !== 0) {
        hasNonZero = true
      }
    }
    expect(allFinite).toBe(true)
    expect(hasNonZero).toBe(true)
  })

  it('falls back safely when sampleRate is zero or tiny', () => {
    const ctx = new MockAudioContext()
    ctx.sampleRate = 0

    const buffer = createLoopingPinkNoise(ctx as unknown as AudioContext)
    expect(buffer.getChannelData(0).length).toBe(44100 * 8)

    ctx.sampleRate = 1
    const tinyBuffer = createLoopingPinkNoise(ctx as unknown as AudioContext)
    expect(tinyBuffer.getChannelData(0).length).toBe(8)
  })

  it('constructs the full drone and solar-wind audio graph and tracks all gain nodes', () => {
    const ctx = new MockAudioContext()
    ctx.sampleRate = 1000
    const ambientGain = new MockGainNode()

    const handle = buildAmbientGraph(
      ctx as unknown as AudioContext,
      ambientGain as unknown as GainNode,
    )

    // 1 drone LFO + 4 drone voices + 1 solar-wind gust LFO
    expect(handle.oscillators).toHaveLength(6)
    // 1 drone LFO gain + 4 voice gains + 1 gust depth gain
    expect(handle.gainNodes).toHaveLength(6)
    expect(handle.ambientFilter).not.toBeNull()
    expect(handle.noiseNode).not.toBeNull()
    expect(handle.noiseFilter).not.toBeNull()
    expect(handle.noiseGain).not.toBeNull()
    expect(ctx.createdBufferSources[0].loop).toBe(true)
    expect(ctx.createdBufferSources[0].start).toHaveBeenCalledTimes(1)
  })

  it('preserves drone oscillators and cleans up partial nodes if solar wind fails', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ctx = new MockAudioContext()
    ctx.sampleRate = 1000
    const ambientGain = new MockGainNode()

    const origCreateBufferSource = ctx.createBufferSource.bind(ctx)
    ctx.createBufferSource = () => {
      const src = origCreateBufferSource()
      src.start = vi.fn(() => {
        throw new Error('buffer start failed')
      })
      return src
    }

    const handle = buildAmbientGraph(
      ctx as unknown as AudioContext,
      ambientGain as unknown as GainNode,
    )

    expect(warnSpy).toHaveBeenCalledWith('Solar wind generator failed:', expect.any(Error))
    // Drone LFO + 4 voices still active
    expect(handle.oscillators).toHaveLength(5)
    expect(handle.noiseNode).toBeNull()
    expect(handle.noiseFilter).toBeNull()
    expect(handle.noiseGain).toBeNull()
    // Partial solar wind buffer source was disconnected on failure
    expect(ctx.createdBufferSources[0].disconnect).toHaveBeenCalled()
  })

  it('handles outer synth setup failures gracefully without throwing', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ctx = new MockAudioContext()
    ctx.createBiquadFilter = () => {
      throw new Error('filter failed')
    }

    const handle = buildAmbientGraph(
      ctx as unknown as AudioContext,
      new MockGainNode() as unknown as GainNode,
    )

    expect(warnSpy).toHaveBeenCalledWith(
      'Error configuring ambient synth drone:',
      expect.any(Error),
    )
    expect(handle.oscillators).toHaveLength(0)
    expect(handle.ambientFilter).toBeNull()
  })

  it('disposes every oscillator, gain, filter, and buffer source even if one throws', () => {
    const ctx = new MockAudioContext()
    ctx.sampleRate = 1000
    const ambientGain = new MockGainNode()
    const handle = buildAmbientGraph(
      ctx as unknown as AudioContext,
      ambientGain as unknown as GainNode,
    )

    const oscs = [...ctx.createdOscillators]
    const gains = [...ctx.createdGains]
    const filters = [...ctx.createdFilters]
    const noiseSrc = ctx.createdBufferSources[0]

    oscs[0].stop.mockImplementation(() => {
      throw new Error('already stopped')
    })
    gains[0].disconnect.mockImplementation(() => {
      throw new Error('already disconnected')
    })

    expect(() => disposeAmbientGraph(handle)).not.toThrow()
    expect(() => disposeAmbientGraph(null)).not.toThrow()

    for (const osc of oscs) {
      expect(osc.stop).toHaveBeenCalled()
      expect(osc.disconnect).toHaveBeenCalled()
    }
    for (const gain of gains) {
      expect(gain.disconnect).toHaveBeenCalled()
    }
    for (const filter of filters) {
      expect(filter.disconnect).toHaveBeenCalled()
    }
    expect(noiseSrc.stop).toHaveBeenCalled()
    expect(noiseSrc.disconnect).toHaveBeenCalled()
    expect(handle.oscillators).toHaveLength(0)
    expect(handle.gainNodes).toHaveLength(0)
    expect(handle.ambientFilter).toBeNull()
    expect(handle.noiseNode).toBeNull()
  })

  it('safeDisconnect tolerates null, undefined, and throwing nodes', () => {
    expect(() => safeDisconnect(null)).not.toThrow()
    expect(() => safeDisconnect(undefined)).not.toThrow()
    const throwingNode = new MockGainNode()
    throwingNode.disconnect.mockImplementation(() => {
      throw new Error('disconnect failed')
    })
    expect(() => safeDisconnect(throwingNode as unknown as AudioNode)).not.toThrow()
  })
})
