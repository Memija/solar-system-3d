/**
 * Procedural one-shot UI sound effects synthesized via Web Audio API.
 */

import { safeDisconnect } from './ambient-synth'

const MIN_GAIN = 0.0001
const END_GAIN = 0.001

interface ToneSweepOptions {
  type: OscillatorType
  startFreq: number
  endFreq: number
  startOffsetSec?: number
  durationSec: number
  peakGain: number
  attackSec?: number
  stopPaddingSec?: number
}

function disconnectNodes(nodes: AudioNode[]): void {
  for (const node of nodes) {
    safeDisconnect(node)
  }
}

function playToneSweep(ctx: AudioContext, destination: AudioNode, opts: ToneSweepOptions): void {
  const now = ctx.currentTime
  const startTime = now + (opts.startOffsetSec ?? 0)
  const endTime = startTime + opts.durationSec
  const stopTime = endTime + (opts.stopPaddingSec ?? 0.01)

  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = opts.type
  osc.frequency.setValueAtTime(opts.startFreq, startTime)
  osc.frequency.exponentialRampToValueAtTime(opts.endFreq, endTime)

  if (opts.attackSec !== undefined) {
    gain.gain.setValueAtTime(MIN_GAIN, startTime)
    gain.gain.linearRampToValueAtTime(opts.peakGain, startTime + opts.attackSec)
  } else {
    if (startTime > now) {
      gain.gain.setValueAtTime(MIN_GAIN, now)
    }
    gain.gain.setValueAtTime(opts.peakGain, startTime)
  }
  gain.gain.exponentialRampToValueAtTime(END_GAIN, endTime)

  osc.connect(gain)
  gain.connect(destination)
  osc.onended = () => disconnectNodes([osc, gain])
  osc.start(startTime)
  osc.stop(stopTime)
}

export function playSelectSfx(ctx: AudioContext, destination: AudioNode): void {
  try {
    playToneSweep(ctx, destination, {
      type: 'sine',
      startFreq: 880,
      endFreq: 440,
      durationSec: 0.25,
      peakGain: 0.2,
      attackSec: 0.008,
    })
  } catch {
    // Ignore audio interruption
  }
}

export function playTickSfx(ctx: AudioContext, destination: AudioNode): void {
  try {
    playToneSweep(ctx, destination, {
      type: 'triangle',
      startFreq: 1400,
      endFreq: 600,
      durationSec: 0.05,
      peakGain: 0.12,
      attackSec: 0.003,
    })
  } catch {
    // Ignore audio interruption
  }
}

export function playWarpSfx(ctx: AudioContext, destination: AudioNode): void {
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

    gain.gain.setValueAtTime(MIN_GAIN, now)
    gain.gain.linearRampToValueAtTime(0.15, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(END_GAIN, now + 0.5)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(destination)
    osc.onended = () => disconnectNodes([osc, filter, gain])
    osc.start(now)
    osc.stop(now + 0.52)
  } catch {
    // Ignore audio interruption
  }
}

export function playShutterSfx(ctx: AudioContext, destination: AudioNode): void {
  try {
    playToneSweep(ctx, destination, {
      type: 'triangle',
      startFreq: 2400,
      endFreq: 300,
      durationSec: 0.08,
      peakGain: 0.3,
    })
    playToneSweep(ctx, destination, {
      type: 'sine',
      startFreq: 1200,
      endFreq: 400,
      startOffsetSec: 0.09,
      durationSec: 0.09,
      peakGain: 0.2,
    })
  } catch {
    // Ignore audio interruption
  }
}
