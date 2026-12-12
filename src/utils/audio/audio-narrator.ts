/**
 * Multilingual Celestial Audio Guide using the Web Speech API (SpeechSynthesis).
 */

import { EventBus } from '../../store/event-bus'
import { type ResolvedSpeech, resolveVoiceAndText } from './voice-resolver'
import {
  adaptForPolishVoice,
  cleanSpeechText,
  cyrillicToLatin,
  hasCyrillic,
} from './voice-text-utils'

export { adaptForPolishVoice, cleanSpeechText, cyrillicToLatin, hasCyrillic }

const SPEECH_RATE = 0.95
const SPEECH_PITCH = 1.0

export class AudioNarrator {
  private synth: SpeechSynthesis | null = null
  private currentUtterance: SpeechSynthesisUtterance | null = null
  private voices: SpeechSynthesisVoice[] = []
  private speaking: boolean = false
  private onStateChangeCallbacks: Array<(speaking: boolean) => void> = []
  private boundVoicesChanged: (() => void) | null = null
  private usesVoicesEventListener: boolean = false

  constructor() {
    if (typeof window !== 'undefined' && Boolean(window.speechSynthesis)) {
      this.synth = window.speechSynthesis
      this.loadVoices()
      this.boundVoicesChanged = () => this.loadVoices()
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', this.boundVoicesChanged)
        this.usesVoicesEventListener = true
      } else if ('onvoiceschanged' in this.synth) {
        this.synth.onvoiceschanged = this.boundVoicesChanged
      }
    }
  }

  private loadVoices(): void {
    if (!this.synth) {
      return
    }
    try {
      this.voices = this.synth.getVoices()
    } catch {
      this.voices = []
    }
  }

  public isAvailable(): boolean {
    return Boolean(this.synth)
  }

  public getCurrentUtterance(): SpeechSynthesisUtterance | null {
    return this.currentUtterance
  }

  public isSpeaking(): boolean {
    return this.speaking && Boolean(this.synth?.speaking)
  }

  public onStateChange(cb: (speaking: boolean) => void): () => void {
    this.onStateChangeCallbacks.push(cb)
    return () => {
      this.onStateChangeCallbacks = this.onStateChangeCallbacks.filter((c) => c !== cb)
    }
  }

  private notifyState(speaking: boolean): void {
    if (this.speaking === speaking) {
      return
    }
    this.speaking = speaking
    EventBus.emit('audio-narration-state', { speaking })
    for (const cb of this.onStateChangeCallbacks) {
      try {
        cb(speaking)
      } catch {
        // Ignore callback errors
      }
    }
  }

  public cleanText(raw: string): string {
    return cleanSpeechText(raw)
  }

  public resolveVoiceAndText(rawText: string, lang: string): ResolvedSpeech {
    return resolveVoiceAndText(this.voices, rawText, lang)
  }

  public speak(rawText: string, lang: string = 'en', onComplete?: () => void): boolean {
    if (!this.synth) {
      return false
    }

    this.stop()
    const cleaned = this.cleanText(rawText)
    if (!cleaned) {
      return false
    }

    if (this.voices.length === 0) {
      this.loadVoices()
    }

    try {
      const { text, voice, targetLang } = this.resolveVoiceAndText(cleaned, lang)
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = targetLang
      if (voice) {
        utterance.voice = voice
      }
      utterance.rate = SPEECH_RATE
      utterance.pitch = SPEECH_PITCH

      utterance.onstart = () => {
        if (this.currentUtterance !== utterance) {
          return
        }
        this.notifyState(true)
      }

      const handleFinish = () => {
        if (this.currentUtterance !== utterance) {
          return
        }
        this.currentUtterance = null
        this.notifyState(false)
        onComplete?.()
      }
      utterance.onend = handleFinish
      utterance.onerror = handleFinish

      this.currentUtterance = utterance
      this.synth.speak(utterance)
      return true
    } catch (e) {
      console.warn('Speech synthesis failed:', e)
      this.currentUtterance = null
      this.notifyState(false)
      return false
    }
  }

  public stop(): void {
    if (this.currentUtterance) {
      this.currentUtterance.onstart = null
      this.currentUtterance.onend = null
      this.currentUtterance.onerror = null
      this.currentUtterance = null
    }
    if (this.synth) {
      try {
        this.synth.cancel()
      } catch {
        // Ignore cancel errors
      }
    }
    this.notifyState(false)
  }

  public toggle(text: string, lang: string = 'en', onComplete?: () => void): boolean {
    if (this.isSpeaking()) {
      this.stop()
      return false
    }
    return this.speak(text, lang, onComplete)
  }

  public dispose(): void {
    this.stop()
    if (this.synth && this.boundVoicesChanged) {
      if (this.usesVoicesEventListener && typeof this.synth.removeEventListener === 'function') {
        this.synth.removeEventListener('voiceschanged', this.boundVoicesChanged)
      } else if (this.synth.onvoiceschanged === this.boundVoicesChanged) {
        this.synth.onvoiceschanged = null
      }
    }
    this.boundVoicesChanged = null
    this.usesVoicesEventListener = false
    this.onStateChangeCallbacks = []
    this.voices = []
    this.synth = null
  }
}
