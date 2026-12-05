/**
 * Ambient deep space synthesizer graph builder for AudioManager.
 */

const NOISE_LOOP_SEC = 8
const NOISE_CROSSFADE_SEC = 0.5

export interface AmbientGraphHandle {
  oscillators: OscillatorNode[]
  ambientFilter: BiquadFilterNode | null
  noiseNode: AudioBufferSourceNode | null
  noiseFilter: BiquadFilterNode | null
  noiseGain: GainNode | null
}

/**
 * Builds a seamlessly looping pink-noise buffer with an equal-power head/tail crossfade.
 */
export function createLoopingPinkNoise(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const loopLength = Math.floor(sampleRate * NOISE_LOOP_SEC)
  const fadeLength = Math.floor(sampleRate * NOISE_CROSSFADE_SEC)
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
    if (i < fadeLength) {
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
  let ambientFilter: BiquadFilterNode | null = null
  let noiseNode: AudioBufferSourceNode | null = null
  let noiseFilter: BiquadFilterNode | null = null
  let noiseGain: GainNode | null = null

  try {
    const now = ctx.currentTime

    ambientFilter = ctx.createBiquadFilter()
    ambientFilter.type = 'lowpass'
    ambientFilter.frequency.setValueAtTime(420, now)
    ambientFilter.Q.setValueAtTime(2.5, now)
    ambientFilter.connect(ambientGain)

    const lfo = ctx.createOscillator()
    lfo.frequency.setValueAtTime(0.06, now)
    const lfoGain = ctx.createGain()
    lfoGain.gain.setValueAtTime(140, now)
    lfo.connect(lfoGain)
    lfoGain.connect(ambientFilter.frequency)
    lfo.start(now)
    oscillators.push(lfo)

    const voices: Array<{ freq: number; type: OscillatorType; gain: number }> = [
      { freq: 55, type: 'sine', gain: 1.0 },
      { freq: 110.3, type: 'sine', gain: 0.45 },
      { freq: 164.6, type: 'triangle', gain: 0.18 },
      { freq: 220.4, type: 'triangle', gain: 0.1 },
    ]

    for (const v of voices) {
      const osc = ctx.createOscillator()
      osc.type = v.type
      osc.frequency.setValueAtTime(v.freq, now)
      const g = ctx.createGain()
      g.gain.setValueAtTime(v.gain, now)
      osc.connect(g)
      g.connect(ambientFilter)
      osc.start(now)
      oscillators.push(osc)
    }

    try {
      noiseNode = ctx.createBufferSource()
      noiseNode.buffer = createLoopingPinkNoise(ctx)
      noiseNode.loop = true

      noiseFilter = ctx.createBiquadFilter()
      noiseFilter.type = 'bandpass'
      noiseFilter.frequency.setValueAtTime(650, now)
      noiseFilter.Q.setValueAtTime(1.2, now)

      const gustLfo = ctx.createOscillator()
      gustLfo.frequency.setValueAtTime(0.037, now)
      const gustDepth = ctx.createGain()
      gustDepth.gain.setValueAtTime(250, now)
      gustLfo.connect(gustDepth)
      gustDepth.connect(noiseFilter.frequency)
      gustLfo.start(now)
      oscillators.push(gustLfo)

      noiseGain = ctx.createGain()
      noiseGain.gain.setValueAtTime(0.1, now)

      noiseNode.connect(noiseFilter)
      noiseFilter.connect(noiseGain)
      noiseGain.connect(ambientGain)
      noiseNode.start(now)
    } catch (e) {
      console.warn('Solar wind generator failed:', e)
    }
  } catch (e) {
    console.warn('Error configuring ambient synth drone:', e)
  }

  return { oscillators, ambientFilter, noiseNode, noiseFilter, noiseGain }
}
