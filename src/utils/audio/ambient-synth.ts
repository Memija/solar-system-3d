/**
 * Ambient deep space synthesizer graph builder and disposer for AudioManager.
 */

const NOISE_LOOP_SEC = 8
const NOISE_CROSSFADE_SEC = 0.5
const AMBIENT_FILTER_HZ = 420
const AMBIENT_FILTER_Q = 2.5
const DRONE_LFO_HZ = 0.06
const DRONE_LFO_DEPTH_HZ = 140
const SOLAR_WIND_FILTER_HZ = 650
const SOLAR_WIND_FILTER_Q = 1.2
const SOLAR_WIND_LFO_HZ = 0.037
const SOLAR_WIND_LFO_DEPTH_HZ = 250
const SOLAR_WIND_GAIN = 0.1

const DRONE_VOICES: ReadonlyArray<{ freq: number; type: OscillatorType; gain: number }> = [
  { freq: 55, type: 'sine', gain: 1.0 },
  { freq: 110.3, type: 'sine', gain: 0.45 },
  { freq: 164.6, type: 'triangle', gain: 0.18 },
  { freq: 220.4, type: 'triangle', gain: 0.1 },
]

export interface AmbientGraphHandle {
  oscillators: OscillatorNode[]
  gainNodes: GainNode[]
  ambientFilter: BiquadFilterNode | null
  noiseNode: AudioBufferSourceNode | null
  noiseFilter: BiquadFilterNode | null
  noiseGain: GainNode | null
}

export function safeDisconnect(node: AudioNode | null | undefined): void {
  if (!node) {
    return
  }
  try {
    node.disconnect()
  } catch {
    // Ignore nodes that are already disconnected
  }
}

function safeStopAndDisconnect(source: AudioScheduledSourceNode | null | undefined): void {
  if (!source) {
    return
  }
  try {
    source.stop()
  } catch {
    // Ignore already-stopped or unstarted sources
  }
  safeDisconnect(source)
}

/**
 * Builds a seamlessly looping pink-noise buffer with an equal-power head/tail crossfade.
 */
export function createLoopingPinkNoise(ctx: AudioContext): AudioBuffer {
  const sampleRate = Math.max(1, ctx.sampleRate || 44100)
  const loopLength = Math.max(1, Math.floor(sampleRate * NOISE_LOOP_SEC))
  const fadeLength = Math.min(loopLength, Math.floor(sampleRate * NOISE_CROSSFADE_SEC))
  const total = loopLength + fadeLength

  const raw = new Float32Array(total)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  for (let i = 0; i < total; i++) {
    const white = Math.random() * 2 - 1
    b0 = 0.99765 * b0 + white * 0.099046
    b1 = 0.963 * b1 + white * 0.2965164
    b2 = 0.57 * b2 + white * 1.0526913
    raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.05
  }

  const buffer = ctx.createBuffer(1, loopLength, sampleRate)
  const out = buffer.getChannelData(0)
  for (let i = 0; i < loopLength; i++) {
    if (fadeLength > 0 && i < fadeLength) {
      const t = i / fadeLength
      const fadeIn = Math.sin(t * Math.PI * 0.5)
      const fadeOut = Math.cos(t * Math.PI * 0.5)
      out[i] = raw[i] * fadeIn + raw[loopLength + i] * fadeOut
    } else {
      out[i] = raw[i]
    }
  }
  return buffer
}

export function buildAmbientGraph(ctx: AudioContext, ambientGain: GainNode): AmbientGraphHandle {
  const oscillators: OscillatorNode[] = []
  const gainNodes: GainNode[] = []
  let ambientFilter: BiquadFilterNode | null = null
  let noiseNode: AudioBufferSourceNode | null = null
  let noiseFilter: BiquadFilterNode | null = null
  let noiseGain: GainNode | null = null

  try {
    const now = ctx.currentTime

    ambientFilter = ctx.createBiquadFilter()
    ambientFilter.type = 'lowpass'
    ambientFilter.frequency.setValueAtTime(AMBIENT_FILTER_HZ, now)
    ambientFilter.Q.setValueAtTime(AMBIENT_FILTER_Q, now)
    ambientFilter.connect(ambientGain)

    const lfo = ctx.createOscillator()
    lfo.frequency.setValueAtTime(DRONE_LFO_HZ, now)
    const lfoGain = ctx.createGain()
    lfoGain.gain.setValueAtTime(DRONE_LFO_DEPTH_HZ, now)
    gainNodes.push(lfoGain)
    lfo.connect(lfoGain)
    lfoGain.connect(ambientFilter.frequency)
    lfo.start(now)
    oscillators.push(lfo)

    for (const voice of DRONE_VOICES) {
      const osc = ctx.createOscillator()
      osc.type = voice.type
      osc.frequency.setValueAtTime(voice.freq, now)
      const voiceGain = ctx.createGain()
      voiceGain.gain.setValueAtTime(voice.gain, now)
      gainNodes.push(voiceGain)
      osc.connect(voiceGain)
      voiceGain.connect(ambientFilter)
      osc.start(now)
      oscillators.push(osc)
    }

    let pendingNoiseNode: AudioBufferSourceNode | null = null
    let pendingNoiseFilter: BiquadFilterNode | null = null
    let pendingNoiseGain: GainNode | null = null
    let pendingGustDepth: GainNode | null = null
    let pendingGustLfo: OscillatorNode | null = null

    try {
      pendingNoiseNode = ctx.createBufferSource()
      pendingNoiseNode.buffer = createLoopingPinkNoise(ctx)
      pendingNoiseNode.loop = true

      pendingNoiseFilter = ctx.createBiquadFilter()
      pendingNoiseFilter.type = 'bandpass'
      pendingNoiseFilter.frequency.setValueAtTime(SOLAR_WIND_FILTER_HZ, now)
      pendingNoiseFilter.Q.setValueAtTime(SOLAR_WIND_FILTER_Q, now)

      pendingGustLfo = ctx.createOscillator()
      pendingGustLfo.frequency.setValueAtTime(SOLAR_WIND_LFO_HZ, now)
      pendingGustDepth = ctx.createGain()
      pendingGustDepth.gain.setValueAtTime(SOLAR_WIND_LFO_DEPTH_HZ, now)
      pendingGustLfo.connect(pendingGustDepth)
      pendingGustDepth.connect(pendingNoiseFilter.frequency)

      pendingNoiseGain = ctx.createGain()
      pendingNoiseGain.gain.setValueAtTime(SOLAR_WIND_GAIN, now)

      pendingNoiseNode.connect(pendingNoiseFilter)
      pendingNoiseFilter.connect(pendingNoiseGain)
      pendingNoiseGain.connect(ambientGain)

      pendingGustLfo.start(now)
      pendingNoiseNode.start(now)

      oscillators.push(pendingGustLfo)
      gainNodes.push(pendingGustDepth)
      noiseNode = pendingNoiseNode
      noiseFilter = pendingNoiseFilter
      noiseGain = pendingNoiseGain
    } catch (e) {
      safeStopAndDisconnect(pendingGustLfo)
      safeStopAndDisconnect(pendingNoiseNode)
      safeDisconnect(pendingGustDepth)
      safeDisconnect(pendingNoiseFilter)
      safeDisconnect(pendingNoiseGain)
      console.warn('Solar wind generator failed:', e)
    }
  } catch (e) {
    console.warn('Error configuring ambient synth drone:', e)
  }

  return { oscillators, gainNodes, ambientFilter, noiseNode, noiseFilter, noiseGain }
}

export function disposeAmbientGraph(handle: AmbientGraphHandle | null): void {
  if (!handle) {
    return
  }
  for (const osc of handle.oscillators) {
    safeStopAndDisconnect(osc)
  }
  safeStopAndDisconnect(handle.noiseNode)
  for (const gain of handle.gainNodes) {
    safeDisconnect(gain)
  }
  safeDisconnect(handle.noiseFilter)
  safeDisconnect(handle.noiseGain)
  safeDisconnect(handle.ambientFilter)

  handle.oscillators = []
  handle.gainNodes = []
  handle.ambientFilter = null
  handle.noiseNode = null
  handle.noiseFilter = null
  handle.noiseGain = null
}
