import { describe, expect, it } from 'vitest'

import { MockAudioContext, MockGainNode } from '../../test/web-audio-mock'
import { playSelectSfx, playShutterSfx, playTickSfx, playWarpSfx } from './sound-effects'

describe('sound-effects', () => {
  it('synthesizes select ping and disconnects nodes onended', () => {
    const ctx = new MockAudioContext()
    ctx.currentTime = 2
    const dest = new MockGainNode()

    playSelectSfx(ctx as unknown as AudioContext, dest as unknown as AudioNode)

    expect(ctx.createdOscillators).toHaveLength(1)
    expect(ctx.createdGains).toHaveLength(1)
    const osc = ctx.createdOscillators[0]
    const gain = ctx.createdGains[0]
    expect(osc.type).toBe('sine')
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(880, 2)
    expect(osc.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(440, 2.25)
    expect(osc.start).toHaveBeenCalledWith(2)
    expect(osc.stop).toHaveBeenCalledWith(2.26)
    expect(gain.connect).toHaveBeenCalledWith(dest)

    osc.onended?.()
    expect(osc.disconnect).toHaveBeenCalled()
    expect(gain.disconnect).toHaveBeenCalled()
  })

  it('synthesizes tick click and disconnects nodes onended', () => {
    const ctx = new MockAudioContext()
    const dest = new MockGainNode()

    playTickSfx(ctx as unknown as AudioContext, dest as unknown as AudioNode)

    expect(ctx.createdOscillators).toHaveLength(1)
    const osc = ctx.createdOscillators[0]
    expect(osc.type).toBe('triangle')
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(1400, 0)
    expect(osc.stop).toHaveBeenCalledTimes(1)
    expect(osc.stop.mock.calls[0][0]).toBeCloseTo(0.06, 6)

    osc.onended?.()
    expect(osc.disconnect).toHaveBeenCalled()
    expect(ctx.createdGains[0].disconnect).toHaveBeenCalled()
  })

  it('synthesizes bandpass-filtered warp sweep and cleans up osc, filter, and gain', () => {
    const ctx = new MockAudioContext()
    const dest = new MockGainNode()

    playWarpSfx(ctx as unknown as AudioContext, dest as unknown as AudioNode)

    expect(ctx.createdOscillators).toHaveLength(1)
    expect(ctx.createdFilters).toHaveLength(1)
    expect(ctx.createdGains).toHaveLength(1)
    const osc = ctx.createdOscillators[0]
    const filter = ctx.createdFilters[0]
    const gain = ctx.createdGains[0]
    expect(osc.type).toBe('sawtooth')
    expect(filter.type).toBe('bandpass')
    expect(osc.connect).toHaveBeenCalledWith(filter)
    expect(filter.connect).toHaveBeenCalledWith(gain)
    expect(gain.connect).toHaveBeenCalledWith(dest)

    osc.onended?.()
    expect(osc.disconnect).toHaveBeenCalled()
    expect(filter.disconnect).toHaveBeenCalled()
    expect(gain.disconnect).toHaveBeenCalled()
  })

  it('synthesizes two-stage shutter click and cleans up both stages', () => {
    const ctx = new MockAudioContext()
    ctx.currentTime = 1
    const dest = new MockGainNode()

    playShutterSfx(ctx as unknown as AudioContext, dest as unknown as AudioNode)

    expect(ctx.createdOscillators).toHaveLength(2)
    expect(ctx.createdGains).toHaveLength(2)
    const [first, second] = ctx.createdOscillators
    expect(first.type).toBe('triangle')
    expect(first.start).toHaveBeenCalledWith(1)
    expect(second.type).toBe('sine')
    expect(second.start).toHaveBeenCalledWith(1.09)

    first.onended?.()
    second.onended?.()
    expect(first.disconnect).toHaveBeenCalled()
    expect(second.disconnect).toHaveBeenCalled()
    expect(ctx.createdGains[0].disconnect).toHaveBeenCalled()
    expect(ctx.createdGains[1].disconnect).toHaveBeenCalled()
  })

  it('swallows Web Audio errors gracefully in all SFX functions', () => {
    const brokenCtx = {
      currentTime: 0,
      createOscillator: () => {
        throw new Error('context interrupted')
      },
    } as unknown as AudioContext
    const dest = new MockGainNode() as unknown as AudioNode

    expect(() => playSelectSfx(brokenCtx, dest)).not.toThrow()
    expect(() => playTickSfx(brokenCtx, dest)).not.toThrow()
    expect(() => playWarpSfx(brokenCtx, dest)).not.toThrow()
    expect(() => playShutterSfx(brokenCtx, dest)).not.toThrow()
  })
})
