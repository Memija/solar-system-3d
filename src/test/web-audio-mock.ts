import { vi } from 'vitest'

export interface MockAudioBuffer {
  length: number
  sampleRate: number
  numberOfChannels: number
  duration: number
  getChannelData: (channel?: number) => Float32Array
}

export class MockAudioParam {
  value = 0
  setValueAtTime = vi.fn((val: number) => {
    this.value = val
    return this
  })
  linearRampToValueAtTime = vi.fn((val: number) => {
    this.value = val
    return this
  })
  exponentialRampToValueAtTime = vi.fn((val: number) => {
    this.value = val
    return this
  })
  cancelScheduledValues = vi.fn(() => this)
}

export class MockAudioNode {
  connect = vi.fn((destination?: unknown) => destination)
  disconnect = vi.fn()
}

export class MockGainNode extends MockAudioNode {
  gain = new MockAudioParam()
}

export class MockBiquadFilterNode extends MockAudioNode {
  frequency = new MockAudioParam()
  Q = new MockAudioParam()
  type: BiquadFilterType = 'lowpass'
}

export class MockOscillatorNode extends MockAudioNode {
  frequency = new MockAudioParam()
  type: OscillatorType = 'sine'
  onended: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn()
}

export class MockAudioBufferSourceNode extends MockAudioNode {
  buffer: MockAudioBuffer | null = null
  loop = false
  onended: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn()
}

export class MockAudioContext {
  state: AudioContextState = 'running'
  currentTime = 0
  sampleRate = 44100
  destination = new MockAudioNode()
  createdOscillators: MockOscillatorNode[] = []
  createdGains: MockGainNode[] = []
  createdFilters: MockBiquadFilterNode[] = []
  createdBufferSources: MockAudioBufferSourceNode[] = []

  resume = vi.fn(async () => {
    this.state = 'running'
  })
  suspend = vi.fn(async () => {
    this.state = 'suspended'
  })
  close = vi.fn(async () => {
    this.state = 'closed'
  })

  createGain(): MockGainNode {
    const node = new MockGainNode()
    this.createdGains.push(node)
    return node
  }

  createBiquadFilter(): MockBiquadFilterNode {
    const node = new MockBiquadFilterNode()
    this.createdFilters.push(node)
    return node
  }

  createOscillator(): MockOscillatorNode {
    const node = new MockOscillatorNode()
    this.createdOscillators.push(node)
    return node
  }

  createBufferSource(): MockAudioBufferSourceNode {
    const node = new MockAudioBufferSourceNode()
    this.createdBufferSources.push(node)
    return node
  }

  createBuffer(channels: number, length: number, sampleRate: number): MockAudioBuffer {
    const count = Math.max(1, channels)
    const channelData = Array.from({ length: count }, () => new Float32Array(length))
    return {
      length,
      sampleRate,
      numberOfChannels: count,
      duration: sampleRate > 0 ? length / sampleRate : 0,
      getChannelData: (channel = 0) => channelData[channel] ?? channelData[0],
    }
  }
}
