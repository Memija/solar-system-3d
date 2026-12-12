import { describe, expect, it } from 'vitest'

import {
  adaptForPolishVoice,
  cleanSpeechText,
  cyrillicToLatin,
  hasCyrillic,
} from './voice-text-utils'

describe('voice-text-utils', () => {
  describe('hasCyrillic', () => {
    it('detects Cyrillic characters accurately', () => {
      expect(hasCyrillic('Земља је трећа планета.')).toBe(true)
      expect(hasCyrillic('Венера')).toBe(true)
      expect(hasCyrillic('Earth is the third planet.')).toBe(false)
      expect(hasCyrillic('12345 !?')).toBe(false)
      expect(hasCyrillic('')).toBe(false)
    })
  })

  describe('cyrillicToLatin', () => {
    it('returns empty string for empty input', () => {
      expect(cyrillicToLatin('')).toBe('')
    })

    it('transliterates Serbian and Slavic Cyrillic text to Gaj Latin', () => {
      expect(cyrillicToLatin('Венера је друга планета од Сунца.')).toBe(
        'Venera je druga planeta od Sunca.',
      )
      expect(cyrillicToLatin('Земља, Месец, Јупитер, Ђурђевдан, џин, њен, људски.')).toBe(
        'Zemlja, Mesec, Jupiter, Đurđevdan, džin, njen, ljudski.',
      )
      expect(cyrillicToLatin('Љубав и Њујорк и Џин')).toBe('Ljubav i Njujork i Džin')
    })

    it('handles ALL-CAPS digraphs at the start, middle, and end of words including Ј', () => {
      expect(cyrillicToLatin('ЉУДСКИ')).toBe('LJUDSKI')
      expect(cyrillicToLatin('ЊУЈОРК')).toBe('NJUJORK')
      expect(cyrillicToLatin('ЏИНОВСКИ')).toBe('DŽINOVSKI')
      expect(cyrillicToLatin('ЗЕМЉА')).toBe('ZEMLJA')
      expect(cyrillicToLatin('КРАЉ')).toBe('KRALJ')
      expect(cyrillicToLatin('КОЊ')).toBe('KONJ')
      expect(cyrillicToLatin('ХАЏ')).toBe('HADŽ')
      expect(cyrillicToLatin('ЉЈ')).toBe('LJJ')
    })

    it('transliterates East Slavic letters and strips hard/soft signs', () => {
      expect(cyrillicToLatin('Щука, Ёжик, Юпитер, Ядро, ЪъЬь')).toBe(
        'Ščuka, Jožik, Jupiter, Jadro, ',
      )
      expect(cyrillicToLatin('Їжак, Єнот, Ѕвезда, Ѓорѓи, Ќерка, Ў')).toBe(
        'Jižak, Jenot, Dzvezda, Gjorgji, Kjerka, U',
      )
    })

    it('preserves unmapped Cyrillic symbols without throwing', () => {
      expect(cyrillicToLatin('\u0400')).toBe('\u0400')
    })
  })

  describe('adaptForPolishVoice', () => {
    it('returns empty string for empty input', () => {
      expect(adaptForPolishVoice('')).toBe('')
    })

    it('adapts lowercase and title-case South Slavic diacritics for Polish TTS', () => {
      expect(adaptForPolishVoice('Zemlja, život, čaša, šuma, đak, džin.')).toBe(
        'Zemlja, żivot, czasza, szuma, dźak, dżin.',
      )
      expect(adaptForPolishVoice('Čaša, Šuma, Đak, Život, Džin')).toBe(
        'Czasza, Szuma, Dźak, Żivot, Dżin',
      )
    })

    it('preserves ALL-CAPS casing for multi-letter Polish phonetic replacements', () => {
      expect(adaptForPolishVoice('DŽINOVSKI')).toBe('DŻINOVSKI')
      expect(adaptForPolishVoice('ČAŠA ŠUMA ĐAK MIŠ')).toBe('CZASZA SZUMA DŹAK MISZ')
    })

    it('preserves Polish-native ć and Ć unchanged', () => {
      expect(adaptForPolishVoice('Noć i Ćuprija')).toBe('Noć i Ćuprija')
    })
  })

  describe('cleanSpeechText', () => {
    it('returns empty string for empty input', () => {
      expect(cleanSpeechText('')).toBe('')
    })

    it('strips HTML tags, decodes common entities, and collapses whitespace', () => {
      expect(cleanSpeechText('<div class="test">Hello <b>World</b>&nbsp;&amp;&times;!</div>')).toBe(
        'Hello World &x!',
      )
      expect(
        cleanSpeechText(
          '&quot;Mars&quot; &#39;red&#39; &apos;orb&apos; &lt;1&gt; &mdash; 2&ndash;3 &minus;5&deg; &hellip;',
        ),
      ).toBe("\"Mars\" 'red' 'orb' <1> - 2-3 -5° ...")
    })
  })
})
