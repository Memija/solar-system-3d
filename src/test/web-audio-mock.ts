import { vi } from 'vitest'

export class MockAudioParam {
  value = 0
  setValueAtTime = vi.fn((val: number) => {
    this.value = val
  })
  linearRampToValueAtTime = vi.fn((val: number) => {
    this.value = val
  })
  exponentialRampToValueAtTime = vi.fn((val: number) => {
    this.value = val
  })
  cancelScheduledValues = vi.fn()
}

export class MockAudioNode {
  connect = vi.fn()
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
  buffer: { length: number; sampleRate: number; getChannelData: () => Float32Array } | null = null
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

  createBuffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length)
    return {
      length,
      sampleRate,
      getChannelData: () => data,
    }
  }
}
