import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EventBus } from '../../store/event-bus'
import { adaptForPolishVoice, AudioNarrator, cyrillicToLatin, hasCyrillic } from './audio-narrator'

interface MockVoice {
  name: string
  lang: string
  default: boolean
}

class MockSpeechSynthesisUtterance {
  text: string
  lang: string = 'en'
  voice: MockVoice | null = null
  rate: number = 1.0
  pitch: number = 1.0
  onstart: (() => void) | null = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null

  constructor(text: string) {
    this.text = text
  }
}

class MockSpeechSynthesis {
  speaking: boolean = false
  paused: boolean = false
  onvoiceschanged: (() => void) | null = null
  addEventListener = vi.fn()
  removeEventListener = vi.fn()

  speak = vi.fn((utterance: MockSpeechSynthesisUtterance) => {
    this.speaking = true
    if (utterance.onstart) {
      utterance.onstart()
    }
  })

  cancel = vi.fn(() => {
    this.speaking = false
  })

  getVoices = vi.fn<() => MockVoice[]>(() => [
    { name: 'Alex', lang: 'en-US', default: true },
    { name: 'Anna', lang: 'de-DE', default: false },
    { name: 'Zofia', lang: 'pl-PL', default: false },
  ])
}

interface SpeechWindow {
  speechSynthesis?: SpeechSynthesis
  SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance
}

const getSpeechWindow = (): SpeechWindow => window as unknown as SpeechWindow

describe('AudioNarrator re-exported utilities', () => {
  it('re-exports Cyrillic detection, transliteration, and Polish adaptation helpers', () => {
    expect(hasCyrillic('Венера')).toBe(true)
    expect(cyrillicToLatin('Земља')).toBe('Zemlja')
    expect(adaptForPolishVoice('život')).toBe('żivot')
  })
})

describe('AudioNarrator', () => {
  let originalSpeechSynthesis: SpeechSynthesis | undefined
  let originalUtterance: typeof SpeechSynthesisUtterance | undefined
  let mockSynth: MockSpeechSynthesis

  beforeEach(() => {
    EventBus.clear()
    const speechWin = getSpeechWindow()
    originalSpeechSynthesis = speechWin.speechSynthesis
    originalUtterance = speechWin.SpeechSynthesisUtterance
    mockSynth = new MockSpeechSynthesis()
    speechWin.speechSynthesis = mockSynth as unknown as SpeechSynthesis
    speechWin.SpeechSynthesisUtterance =
      MockSpeechSynthesisUtterance as unknown as typeof SpeechSynthesisUtterance
  })

  afterEach(() => {
    EventBus.clear()
    const speechWin = getSpeechWindow()
    speechWin.speechSynthesis = originalSpeechSynthesis
    speechWin.SpeechSynthesisUtterance = originalUtterance
    vi.restoreAllMocks()
  })

  it('reports availability and registers voiceschanged once via addEventListener', () => {
    const narrator = new AudioNarrator()
    expect(narrator.isAvailable()).toBe(true)
    expect(mockSynth.addEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function))
    expect(mockSynth.onvoiceschanged).toBeNull()

    narrator.dispose()
    expect(mockSynth.removeEventListener).toHaveBeenCalledWith(
      'voiceschanged',
      expect.any(Function),
    )
  })

  it('falls back to onvoiceschanged when addEventListener is unavailable and clears it on dispose', () => {
    const fallbackSynth = new MockSpeechSynthesis()
    ;(fallbackSynth as unknown as { addEventListener?: unknown }).addEventListener = undefined
    ;(fallbackSynth as unknown as { removeEventListener?: unknown }).removeEventListener = undefined
    getSpeechWindow().speechSynthesis = fallbackSynth as unknown as SpeechSynthesis

    const narrator = new AudioNarrator()
    expect(typeof fallbackSynth.onvoiceschanged).toBe('function')

    fallbackSynth.onvoiceschanged?.()
    expect(fallbackSynth.getVoices).toHaveBeenCalledTimes(2)

    narrator.dispose()
    expect(fallbackSynth.onvoiceschanged).toBeNull()
  })

  it('recovers gracefully if speechSynthesis.getVoices() throws', () => {
    mockSynth.getVoices.mockImplementation(() => {
      throw new Error('voices unavailable')
    })

    const narrator = new AudioNarrator()
    expect(narrator.speak('Mars is red.', 'en')).toBe(true)
    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Mars is red.', lang: 'en-US', voice: null }),
    )
    narrator.dispose()
  })

  it('cleans HTML tags and entities properly', () => {
    const narrator = new AudioNarrator()
    const dirty = '<div class="test">Hello <b>World</b>&nbsp;&amp;&times;!</div>'
    expect(narrator.cleanText(dirty)).toBe('Hello World &x!')
    expect(narrator.speak('   <b> </b>   ', 'en')).toBe(false)
    narrator.dispose()
  })

  it('initiates speech, tracks current utterance, and emits EventBus narration events', () => {
    const busSpy = vi.fn()
    EventBus.on('audio-narration-state', busSpy)

    const narrator = new AudioNarrator()
    const spoken = narrator.speak('Earth is the third planet.', 'en')
    expect(spoken).toBe(true)
    expect(narrator.isSpeaking()).toBe(true)
    expect(narrator.getCurrentUtterance()).not.toBeNull()
    expect(busSpy).toHaveBeenCalledWith({ speaking: true })

    narrator.stop()
    expect(busSpy).toHaveBeenCalledWith({ speaking: false })
    expect(narrator.getCurrentUtterance()).toBeNull()
    narrator.dispose()
  })

  it('maps language locales to valid BCP 47 codes', () => {
    const narrator = new AudioNarrator()
    narrator.speak('Erde ist der dritte Planet.', 'de')
    expect(mockSynth.speak).toHaveBeenCalledWith(expect.objectContaining({ lang: 'de-DE' }))
    narrator.dispose()
  })

  it('transliterates Cyrillic text and chooses Polish voice fallback when no Serbian voice is installed', () => {
    const narrator = new AudioNarrator()
    narrator.speak('Венера је друга планета од Сунца.', 'sr')

    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Venera je druga planeta od Sunca.',
        lang: 'pl-PL',
        voice: expect.objectContaining({ name: 'Zofia', lang: 'pl-PL' }),
      }),
    )
    narrator.dispose()
  })

  it('uses native Serbian and Bosnian voices directly when installed', () => {
    mockSynth.getVoices = vi.fn(() => [
      { name: 'Alex', lang: 'en-US', default: true },
      { name: 'Filip', lang: 'sr-RS', default: false },
      { name: 'Jasmina', lang: 'bs-BA', default: false },
    ])

    const narrator = new AudioNarrator()
    narrator.speak('Венера је друга планета од Сунца.', 'sr')
    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Венера је друга планета од Сунца.',
        lang: 'sr-RS',
        voice: expect.objectContaining({ name: 'Filip', lang: 'sr-RS' }),
      }),
    )

    narrator.speak('Zemlja je treća planeta od Sunca.', 'bs')
    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Zemlja je treća planeta od Sunca.',
        lang: 'bs-BA',
        voice: expect.objectContaining({ name: 'Jasmina', lang: 'bs-BA' }),
      }),
    )
    narrator.dispose()
  })

  it('prioritizes Croatian voice for Bosnian and Cyrillic text when available', () => {
    mockSynth.getVoices = vi.fn(() => [
      { name: 'Alex', lang: 'en-US', default: true },
      { name: 'Tomislav', lang: 'hr-HR', default: false },
      { name: 'Zofia', lang: 'pl-PL', default: false },
    ])

    const narrator = new AudioNarrator()
    narrator.speak('Земља је трећа планета од Сунца.', 'sr')
    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Zemlja je treća planeta od Sunca.',
        lang: 'hr-HR',
        voice: expect.objectContaining({ name: 'Tomislav', lang: 'hr-HR' }),
      }),
    )
    narrator.dispose()
  })

  it('uses Polish phonetic adaptation for Bosnian when no Balkan voice is available', () => {
    const narrator = new AudioNarrator()
    narrator.speak('Zemlja je treća planeta od Sunca i na njoj postoji život.', 'bs')

    expect(mockSynth.speak).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Zemlja je treća planeta od Sunca i na njoj postoji żivot.',
        lang: 'pl-PL',
        voice: expect.objectContaining({ name: 'Zofia', lang: 'pl-PL' }),
      }),
    )
    narrator.dispose()
  })

  it('ignores stale onerror/onend events from an interrupted previous utterance', () => {
    const narrator = new AudioNarrator()
    const firstComplete = vi.fn()
    const secondComplete = vi.fn()

    let capturedFirst: MockSpeechSynthesisUtterance | null = null
    mockSynth.speak.mockImplementationOnce((utt: MockSpeechSynthesisUtterance) => {
      capturedFirst = utt
      mockSynth.speaking = true
      utt.onstart?.()
    })

    narrator.speak('First narration.', 'en', firstComplete)
    const oldOnError = capturedFirst!.onerror
    const oldOnEnd = capturedFirst!.onend

    narrator.speak('Second narration.', 'en', secondComplete)
    expect(narrator.isSpeaking()).toBe(true)

    // Simulate Chromium firing stale canceled/interrupted callback asynchronously
    oldOnError?.()
    oldOnEnd?.()

    expect(narrator.isSpeaking()).toBe(true)
    expect(narrator.getCurrentUtterance()?.text).toBe('Second narration.')
    expect(firstComplete).not.toHaveBeenCalled()

    // Finishing the active utterance triggers onComplete and resets state
    const active = narrator.getCurrentUtterance() as unknown as MockSpeechSynthesisUtterance
    active.onend?.()
    expect(secondComplete).toHaveBeenCalledTimes(1)
    expect(narrator.isSpeaking()).toBe(false)
    expect(narrator.getCurrentUtterance()).toBeNull()

    narrator.dispose()
  })

  it('handles onStateChange unsubscribe and isolates throwing callbacks', () => {
    const narrator = new AudioNarrator()
    const throwingCb = vi.fn(() => {
      throw new Error('listener boom')
    })
    const stateSpy = vi.fn()
    narrator.onStateChange(throwingCb)
    const unsubscribe = narrator.onStateChange(stateSpy)

    narrator.speak('Jupiter has 95 moons.', 'en')
    expect(throwingCb).toHaveBeenCalledWith(true)
    expect(stateSpy).toHaveBeenCalledWith(true)

    unsubscribe()
    narrator.stop()
    expect(stateSpy).toHaveBeenCalledTimes(1)
    expect(narrator.isSpeaking()).toBe(false)

    narrator.dispose()
  })

  it('handles synth.speak() and synth.cancel() failures gracefully', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockSynth.speak.mockImplementation(() => {
      throw new Error('speak failed')
    })
    mockSynth.cancel.mockImplementation(() => {
      throw new Error('cancel failed')
    })

    const narrator = new AudioNarrator()
    expect(narrator.speak('Saturn has rings.', 'en')).toBe(false)
    expect(warnSpy).toHaveBeenCalledWith('Speech synthesis failed:', expect.any(Error))
    expect(narrator.getCurrentUtterance()).toBeNull()
    expect(() => narrator.stop()).not.toThrow()

    narrator.dispose()
  })

  it('toggles speech on and off', () => {
    const narrator = new AudioNarrator()
    expect(narrator.toggle('Mars has two small moons.', 'en')).toBe(true)
    expect(narrator.isSpeaking()).toBe(true)

    expect(narrator.toggle('Mars has two small moons.', 'en')).toBe(false)
    expect(narrator.isSpeaking()).toBe(false)

    narrator.dispose()
  })

  it('handles environments without speechSynthesis gracefully', () => {
    getSpeechWindow().speechSynthesis = undefined
    const narrator = new AudioNarrator()
    expect(narrator.isAvailable()).toBe(false)
    expect(narrator.speak('Test')).toBe(false)
    expect(() => narrator.stop()).not.toThrow()
    expect(() => narrator.dispose()).not.toThrow()
  })
})
