import { describe, expect, it } from 'vitest'

import { LOCALE_MAP, resolveVoiceAndText } from './voice-resolver'

function mockVoice(name: string, lang: string, isDefault = false): SpeechSynthesisVoice {
  return {
    name,
    lang,
    default: isDefault,
    localService: true,
    voiceURI: name,
  }
}

describe('voice-resolver', () => {
  it('maps supported app locales to BCP 47 codes', () => {
    expect(LOCALE_MAP).toMatchObject({
      en: 'en-US',
      de: 'de-DE',
      id: 'id-ID',
      pl: 'pl-PL',
      sr: 'sr-RS',
      bs: 'bs-BA',
    })
  })

  it('matches direct voices including underscore-formatted platform tags', () => {
    const voices = [mockVoice('Alex', 'en_US', true), mockVoice('Filip', 'sr_RS')]
    const res = resolveVoiceAndText(voices, 'Земља', 'sr')
    expect(res).toEqual({ text: 'Земља', voice: voices[1], targetLang: 'sr_RS' })
  })

  it('does not falsely match unrelated 3-letter language codes sharing a 2-letter prefix', () => {
    const voices = [mockVoice('Sardinian', 'srd-IT'), mockVoice('English', 'en-US', true)]
    const res = resolveVoiceAndText(voices, 'Земља', 'sr')
    expect(res.voice).toBe(voices[1])
    expect(res.text).toBe('Zemlja')
  })

  it('keeps Cyrillic for native Cyrillic-tagged South Slavic voices and transliterates for Latin ones', () => {
    const cyrlVoice = mockVoice('Serbian Cyrl', 'sr-Cyrl-RS')
    const hrVoice = mockVoice('Tomislav', 'hr-HR')

    const cyrlRes = resolveVoiceAndText([cyrlVoice], 'Земља', 'bs')
    expect(cyrlRes).toEqual({ text: 'Земља', voice: cyrlVoice, targetLang: 'sr-Cyrl-RS' })

    const hrRes = resolveVoiceAndText([hrVoice], 'Земља', 'sr')
    expect(hrRes).toEqual({ text: 'Zemlja', voice: hrVoice, targetLang: 'hr-HR' })
  })

  it('walks the South Slavic fallback cascade: Polish -> Czech/Slovak -> Italian/Spanish -> default', () => {
    const en = mockVoice('Alex', 'en-US', true)
    const pl = mockVoice('Zofia', 'pl-PL')
    const cs = mockVoice('Zuzana', 'cs-CZ')
    const sk = mockVoice('Laura', 'sk-SK')
    const itVoice = mockVoice('Alice', 'it-IT')
    const es = mockVoice('Monica', 'es-ES')

    expect(resolveVoiceAndText([en, pl, cs, itVoice], 'Život', 'bs')).toEqual({
      text: 'Żivot',
      voice: pl,
      targetLang: 'pl-PL',
    })

    expect(resolveVoiceAndText([en, cs, itVoice], 'Život', 'bs')).toEqual({
      text: 'Život',
      voice: cs,
      targetLang: 'cs-CZ',
    })

    expect(resolveVoiceAndText([en, sk], 'Život', 'bs')).toEqual({
      text: 'Život',
      voice: sk,
      targetLang: 'sk-SK',
    })

    expect(resolveVoiceAndText([en, itVoice], 'Život', 'bs')).toEqual({
      text: 'Život',
      voice: itVoice,
      targetLang: 'it-IT',
    })

    expect(resolveVoiceAndText([en, es], 'Život', 'bs')).toEqual({
      text: 'Život',
      voice: es,
      targetLang: 'es-ES',
    })

    expect(resolveVoiceAndText([en], 'Земља', 'sr')).toEqual({
      text: 'Zemlja',
      voice: en,
      targetLang: 'en-US',
    })
  })

  it('falls back to first voice when no voice is marked default', () => {
    const first = mockVoice('Fallback', 'fr-FR', false)
    expect(resolveVoiceAndText([first], 'Halo', 'id')).toEqual({
      text: 'Halo',
      voice: first,
      targetLang: 'fr-FR',
    })
    expect(resolveVoiceAndText([first], 'Земља', 'sr')).toEqual({
      text: 'Zemlja',
      voice: first,
      targetLang: 'fr-FR',
    })
  })

  it('handles empty voice lists cleanly for both South Slavic and other languages', () => {
    expect(resolveVoiceAndText([], 'Земља', 'sr')).toEqual({
      text: 'Zemlja',
      voice: null,
      targetLang: 'sr-RS',
    })
    expect(resolveVoiceAndText([], 'Hello', 'fr')).toEqual({
      text: 'Hello',
      voice: null,
      targetLang: 'fr',
    })
  })
})
