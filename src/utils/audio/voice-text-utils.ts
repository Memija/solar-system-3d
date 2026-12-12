/**
 * Text normalization, Cyrillic-to-Latin transliteration, and TTS phonetic helpers.
 */

const CYRILLIC_RE = /[\u0400-\u04FF]/
const CYRILLIC_GLOBAL_RE = /[\u0400-\u04FF]/g
const UPPER_CYRILLIC_RE = /[А-ЯЁЈЉЊЏЂЋЖЧШІЇЄЅЃЌЎ]/
const LOWER_CYRILLIC_RE = /[а-яёјљњџђћжчшіїєѕѓќў]/
const UPPER_LATIN_RE = /[A-ZČĆĐŠŽ]/
const LOWER_LATIN_RE = /[a-zčćđšž]/

const CYRILLIC_TO_LATIN_MAP: Readonly<Record<string, string>> = {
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

const UPPER_CYRILLIC_DIGRAPHS: Readonly<Record<string, string>> = {
  Љ: 'LJ',
  Њ: 'NJ',
  Џ: 'DŽ',
}

const POLISH_CHAR_MAP: Readonly<Record<string, { normal: string; upper?: string }>> = {
  č: { normal: 'cz' },
  Č: { normal: 'Cz', upper: 'CZ' },
  š: { normal: 'sz' },
  Š: { normal: 'Sz', upper: 'SZ' },
  đ: { normal: 'dź' },
  Đ: { normal: 'Dź', upper: 'DŹ' },
  ž: { normal: 'ż' },
  Ž: { normal: 'Ż' },
}

const HTML_ENTITY_MAP: Readonly<Record<string, string>> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&times;': 'x',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&mdash;': ' - ',
  '&ndash;': '-',
  '&minus;': '-',
  '&deg;': '°',
  '&hellip;': '...',
}

const HTML_ENTITY_RE = /&(?:nbsp|amp|times|quot|#39|apos|lt|gt|mdash|ndash|minus|deg|hellip);/g

function isAllCapsContext(
  source: string,
  offset: number,
  upperRe: RegExp,
  lowerRe: RegExp,
): boolean {
  const next = source[offset + 1] ?? ''
  const prev = source[offset - 1] ?? ''
  return upperRe.test(next) || (upperRe.test(prev) && !lowerRe.test(next))
}

/**
 * Detects if a text string contains Cyrillic characters.
 */
export function hasCyrillic(text: string): boolean {
  return CYRILLIC_RE.test(text)
}

/**
 * Transliterates Serbian / Slavic Cyrillic text into standard Gaj's Latin alphabet.
 */
export function cyrillicToLatin(text: string): string {
  if (!text) {
    return ''
  }

  return text.replace(CYRILLIC_GLOBAL_RE, (match, offset: number, source: string) => {
    const upperDigraph = UPPER_CYRILLIC_DIGRAPHS[match]
    if (upperDigraph && isAllCapsContext(source, offset, UPPER_CYRILLIC_RE, LOWER_CYRILLIC_RE)) {
      return upperDigraph
    }
    return CYRILLIC_TO_LATIN_MAP[match] ?? match
  })
}

/**
 * Adapts South Slavic Latin digraphs/diacritics for optimal phonetics when spoken by a Polish TTS engine.
 */
export function adaptForPolishVoice(text: string): string {
  if (!text) {
    return ''
  }

  return text.replace(/[čČšŠžŽđĐ]/g, (match, offset: number, source: string) => {
    const entry = POLISH_CHAR_MAP[match]
    if (!entry) {
      return match
    }
    if (entry.upper && isAllCapsContext(source, offset, UPPER_LATIN_RE, LOWER_LATIN_RE)) {
      return entry.upper
    }
    return entry.normal
  })
}

/**
 * Strips HTML markup, decodes common entities, and collapses whitespace for speech synthesis.
 */
export function cleanSpeechText(raw: string): string {
  if (!raw) {
    return ''
  }
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(HTML_ENTITY_RE, (entity) => HTML_ENTITY_MAP[entity] ?? entity)
    .replace(/\s+/g, ' ')
    .trim()
}
