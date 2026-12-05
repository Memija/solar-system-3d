/**
 * Detects if a text string contains Cyrillic characters.
 */
export function hasCyrillic(text: string): boolean {
  return /[\u0400-\u04FF]/.test(text)
}

const CYRILLIC_TO_LATIN_MAP: Record<string, string> = {
  А: 'A',
  а: 'a',
  Б: 'B',
  б: 'b',
  В: 'V',
  в: 'v',
  Г: 'G',
  г: 'g',
  Д: 'D',
  д: 'd',
  Ђ: 'Đ',
  ђ: 'đ',
  Е: 'E',
  е: 'e',
  Ж: 'Ž',
  ж: 'ž',
  З: 'Z',
  з: 'z',
  И: 'I',
  и: 'i',
  Ј: 'J',
  ј: 'j',
  К: 'K',
  к: 'k',
  Л: 'L',
  л: 'l',
  Љ: 'Lj',
  љ: 'lj',
  М: 'M',
  м: 'm',
  Н: 'N',
  н: 'n',
  Њ: 'Nj',
  њ: 'nj',
  О: 'O',
  о: 'o',
  П: 'P',
  п: 'p',
  Р: 'R',
  р: 'r',
  С: 'S',
  с: 's',
  Т: 'T',
  т: 't',
  Ћ: 'Ć',
  ћ: 'ć',
  У: 'U',
  у: 'u',
  Ф: 'F',
  ф: 'f',
  Х: 'H',
  х: 'h',
  Ц: 'C',
  ц: 'c',
  Ч: 'Č',
  ч: 'č',
  Џ: 'Dž',
  џ: 'dž',
  Ш: 'Š',
  ш: 'š',
  Э: 'E',
  э: 'e',
  Я: 'Ja',
  я: 'ja',
  Ю: 'Ju',
  ю: 'ju',
  Ё: 'Jo',
  ё: 'jo',
  Щ: 'Šč',
  щ: 'šč',
  Ы: 'Y',
  ы: 'y',
  Й: 'J',
  й: 'j',
  І: 'I',
  і: 'i',
  Ї: 'Ji',
  ї: 'ji',
  Є: 'Je',
  є: 'je',
  Ѕ: 'Dz',
  ѕ: 'dz',
  Ѓ: 'Gj',
  ѓ: 'gj',
  Ќ: 'Kj',
  ќ: 'kj',
  Ў: 'U',
  ў: 'u',
  Ъ: '',
  ъ: '',
  Ь: '',
  ь: '',
}

/**
 * Transliterates Serbian / Slavic Cyrillic text into standard Gaj's Latin alphabet.
 */
export function cyrillicToLatin(text: string): string {
  if (!text) {
    return ''
  }

  return text
    .replace(/Љ(?=[А-ЯЁЉЊЏЂЋЖЧШ])/g, 'LJ')
    .replace(/Њ(?=[А-ЯЁЉЊЏЂЋЖЧШ])/g, 'NJ')
    .replace(/Џ(?=[А-ЯЁЉЊЏЂЋЖЧШ])/g, 'DŽ')
    .replace(/[\u0400-\u04FF]/g, (match) => CYRILLIC_TO_LATIN_MAP[match] ?? match)
}

/**
 * Adapts South Slavic Latin digraphs/diacritics for optimal phonetics when spoken by a Polish TTS engine.
 */
export function adaptForPolishVoice(text: string): string {
  if (!text) {
    return ''
  }
  return text
    .replace(/dž/g, 'dż')
    .replace(/Dž/g, 'Dż')
    .replace(/DŽ/g, 'DŻ')
    .replace(/đ/g, 'dź')
    .replace(/Đ/g, 'Dź')
    .replace(/č/g, 'cz')
    .replace(/Č/g, 'Cz')
    .replace(/š/g, 'sz')
    .replace(/Š/g, 'Sz')
    .replace(/ž/g, 'ż')
    .replace(/Ž/g, 'Ż')
}
