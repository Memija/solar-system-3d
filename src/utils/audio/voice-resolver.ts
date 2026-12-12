/**
 * Pure voice-selection and phonetic fallback resolution for multilingual Web Speech synthesis.
 */

import { adaptForPolishVoice, cyrillicToLatin, hasCyrillic } from './voice-text-utils'

export interface ResolvedSpeech {
  text: string
  voice: SpeechSynthesisVoice | null
  targetLang: string
}

export const LOCALE_MAP: Readonly<Record<string, string>> = {
  en: 'en-US',
  de: 'de-DE',
  id: 'id-ID',
  pl: 'pl-PL',
  sr: 'sr-RS',
  bs: 'bs-BA',
}

const SOUTH_SLAVIC_LANGS = new Set(['bs', 'sr', 'hr', 'sh'])

function normalizeLangTag(tag: string): string {
  return tag.toLowerCase().replace(/_/g, '-')
}

function matchesPrefix(langTag: string, prefix: string): boolean {
  return langTag === prefix || langTag.startsWith(`${prefix}-`)
}

function findVoiceByPrefixes(
  voices: readonly SpeechSynthesisVoice[],
  prefixes: readonly string[],
): SpeechSynthesisVoice | undefined {
  return voices.find((voice) => {
    const normalized = normalizeLangTag(voice.lang)
    return prefixes.some((prefix) => matchesPrefix(normalized, prefix))
  })
}

function getDefaultVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return voices.find((v) => v.default) ?? voices[0] ?? null
}

function resolveSouthSlavicVoice(
  voices: readonly SpeechSynthesisVoice[],
  rawText: string,
  containsCyrillic: boolean,
  targetLang: string,
): ResolvedSpeech {
  const latinText = containsCyrillic ? cyrillicToLatin(rawText) : rawText
  if (voices.length === 0) {
    return { text: latinText, voice: null, targetLang }
  }

  const southSlavicVoice = findVoiceByPrefixes(voices, ['bs', 'hr', 'sr', 'sl'])
  if (southSlavicVoice) {
    const voiceIsCyrillicOnly = normalizeLangTag(southSlavicVoice.lang).includes('cyrl')
    return {
      text: containsCyrillic && voiceIsCyrillicOnly ? rawText : latinText,
      voice: southSlavicVoice,
      targetLang: southSlavicVoice.lang,
    }
  }

  const polishVoice = findVoiceByPrefixes(voices, ['pl'])
  if (polishVoice) {
    return {
      text: adaptForPolishVoice(latinText),
      voice: polishVoice,
      targetLang: polishVoice.lang,
    }
  }

  const westSlavicVoice = findVoiceByPrefixes(voices, ['cs', 'sk'])
  if (westSlavicVoice) {
    return { text: latinText, voice: westSlavicVoice, targetLang: westSlavicVoice.lang }
  }

  const romanceVoice = findVoiceByPrefixes(voices, ['it', 'es'])
  if (romanceVoice) {
    return { text: latinText, voice: romanceVoice, targetLang: romanceVoice.lang }
  }

  const defaultVoice = getDefaultVoice(voices)
  return {
    text: latinText,
    voice: defaultVoice,
    targetLang: defaultVoice?.lang || targetLang,
  }
}

export function resolveVoiceAndText(
  voices: readonly SpeechSynthesisVoice[],
  rawText: string,
  lang: string,
): ResolvedSpeech {
  const targetLang = LOCALE_MAP[lang] || lang
  const normLang = normalizeLangTag(lang)
  const normTarget = normalizeLangTag(targetLang)
  const containsCyrillic = hasCyrillic(rawText)
  const isSouthSlavic = SOUTH_SLAVIC_LANGS.has(normLang) || containsCyrillic

  if (voices.length > 0) {
    const directVoice = voices.find((voice) => {
      const normalized = normalizeLangTag(voice.lang)
      return normalized === normTarget || matchesPrefix(normalized, normLang)
    })
    if (directVoice) {
      return { text: rawText, voice: directVoice, targetLang: directVoice.lang }
    }
  }

  if (isSouthSlavic) {
    return resolveSouthSlavicVoice(voices, rawText, containsCyrillic, targetLang)
  }

  const defaultVoice = getDefaultVoice(voices)
  if (defaultVoice) {
    return {
      text: rawText,
      voice: defaultVoice,
      targetLang: defaultVoice.lang || targetLang,
    }
  }

  return { text: rawText, voice: null, targetLang }
}
