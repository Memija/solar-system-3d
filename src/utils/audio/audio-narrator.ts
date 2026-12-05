/**
 * Multilingual Celestial Audio Guide using the Web Speech API (SpeechSynthesis).
 */

import { NARRATION_STATE_EVENT } from './audio-manager'
import { adaptForPolishVoice, cyrillicToLatin, hasCyrillic } from './voice-text-utils'

export { adaptForPolishVoice, cyrillicToLatin, hasCyrillic }

export class AudioNarrator {
  private synth: SpeechSynthesis | null = null
  private currentUtterance: SpeechSynthesisUtterance | null = null
  private voices: SpeechSynthesisVoice[] = []
  private speaking: boolean = false
  private onStateChangeCallbacks: Array<(speaking: boolean) => void> = []
  private boundVoicesChanged: (() => void) | null = null

  private readonly localeMap: Record<string, string> = {
    en: 'en-US',
    de: 'de-DE',
    id: 'id-ID',
    pl: 'pl-PL',
    sr: 'sr-RS',
    bs: 'bs-BA',
  }

  constructor() {
    if (typeof window !== 'undefined' && Boolean(window.speechSynthesis)) {
      this.synth = window.speechSynthesis
      this.loadVoices()
      this.boundVoicesChanged = () => this.loadVoices()
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = this.boundVoicesChanged
      }
      if (window.speechSynthesis.addEventListener) {
        window.speechSynthesis.addEventListener('voiceschanged', this.boundVoicesChanged)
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
    const changed = this.speaking !== speaking
    this.speaking = speaking
    if (changed && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(NARRATION_STATE_EVENT, { detail: { speaking } }))
    }
    this.onStateChangeCallbacks.forEach((cb) => {
      try {
        cb(speaking)
      } catch {
        // Ignore callback errors
      }
    })
  }

  public cleanText(raw: string): string {
    if (!raw) {
      return ''
    }
    return raw
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&times;/g, 'x')
      .replace(/\s+/g, ' ')
      .trim()
  }

  private resolveSouthSlavicVoice(
    rawText: string,
    containsCyrillic: boolean,
    targetLang: string,
  ): { text: string; voice: SpeechSynthesisVoice | null; targetLang: string } {
    const latinText = containsCyrillic ? cyrillicToLatin(rawText) : rawText
    if (this.voices.length === 0) {
      return { text: latinText, voice: null, targetLang }
    }

    const southSlavicVoice = this.voices.find((v) => {
      const l = v.lang.toLowerCase()
      return l.startsWith('bs') || l.startsWith('hr') || l.startsWith('sr') || l.startsWith('sl')
    })
    if (southSlavicVoice) {
      const voiceIsCyrillicOnly = southSlavicVoice.lang.toLowerCase().includes('cyrl')
      return {
        text: containsCyrillic && voiceIsCyrillicOnly ? rawText : latinText,
        voice: southSlavicVoice,
        targetLang: southSlavicVoice.lang,
      }
    }

    const polishVoice = this.voices.find((v) => v.lang.toLowerCase().startsWith('pl'))
    if (polishVoice) {
      return {
        text: adaptForPolishVoice(latinText),
        voice: polishVoice,
        targetLang: polishVoice.lang,
      }
    }

    const slavicVoice = this.voices.find((v) => {
      const l = v.lang.toLowerCase()
      return l.startsWith('cs') || l.startsWith('sk')
    })
    if (slavicVoice) {
      return { text: latinText, voice: slavicVoice, targetLang: slavicVoice.lang }
    }

    const romanceVoice = this.voices.find((v) => {
      const l = v.lang.toLowerCase()
      return l.startsWith('it') || l.startsWith('es')
    })
    if (romanceVoice) {
      return { text: latinText, voice: romanceVoice, targetLang: romanceVoice.lang }
    }

    const defaultVoice = this.voices.find((v) => v.default) || this.voices[0]
    return {
      text: latinText,
      voice: defaultVoice,
      targetLang: defaultVoice?.lang || targetLang,
    }
  }

  public resolveVoiceAndText(
    rawText: string,
    lang: string,
  ): { text: string; voice: SpeechSynthesisVoice | null; targetLang: string } {
    const targetLang = this.localeMap[lang] || lang
    const normLang = lang.toLowerCase()
    const containsCyrillic = hasCyrillic(rawText)
    const isSouthSlavic =
      normLang === 'bs' ||
      normLang === 'sr' ||
      normLang === 'hr' ||
      normLang === 'sh' ||
      containsCyrillic

    if (this.voices.length > 0) {
      const directVoice = this.voices.find((v) => {
        const l = v.lang.toLowerCase()
        return l === targetLang.toLowerCase() || l === normLang || l.startsWith(`${normLang}-`)
      })
      if (directVoice) {
        return { text: rawText, voice: directVoice, targetLang: directVoice.lang }
      }
    }

    if (isSouthSlavic) {
      return this.resolveSouthSlavicVoice(rawText, containsCyrillic, targetLang)
    }

    if (this.voices.length > 0) {
      const matchedVoice = this.voices.find((v) => v.lang === targetLang || v.lang.startsWith(lang))
      if (matchedVoice) {
        return { text: rawText, voice: matchedVoice, targetLang: matchedVoice.lang }
      }
      const defaultVoice = this.voices.find((v) => v.default) || this.voices[0]
      return {
        text: rawText,
        voice: defaultVoice,
        targetLang: defaultVoice?.lang || targetLang,
      }
    }

    return { text: rawText, voice: null, targetLang }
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
      utterance.rate = 0.95
      utterance.pitch = 1.0

      utterance.onstart = () => {
        this.notifyState(true)
      }
      utterance.onend = () => {
        this.notifyState(false)
        this.currentUtterance = null
        onComplete?.()
      }
      utterance.onerror = () => {
        this.notifyState(false)
        this.currentUtterance = null
        onComplete?.()
      }

      this.currentUtterance = utterance
      this.synth.speak(utterance)
      return true
    } catch (e) {
      console.warn('Speech synthesis failed:', e)
      this.notifyState(false)
      return false
    }
  }

  public stop(): void {
    if (this.synth) {
      try {
        this.synth.cancel()
      } catch {
        // Ignore cancel errors
      }
    }
    this.currentUtterance = null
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
    if (
      this.boundVoicesChanged &&
      typeof window !== 'undefined' &&
      window.speechSynthesis?.removeEventListener
    ) {
      window.speechSynthesis.removeEventListener('voiceschanged', this.boundVoicesChanged)
    }
    this.onStateChangeCallbacks = []
    this.synth = null
  }
}
