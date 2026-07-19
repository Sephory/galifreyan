import { syllabifyArpabet } from './syllabify'

/**
 * ARPAbet → IPA for this renderer's inventory.
 *
 * Documented judgment calls:
 * - AH0 → ə (unstressed), AH1/AH2 → ʌ
 * - ER → ə + ɹ coda (the SPEC vowel chart has no r-colored vowels)
 * - Diphthongs map to two-vowel sequences (→ split circles per SPEC §5.5)
 * - AO → ɔ, AA → ɑ
 */
const CONSONANT_MAP: Record<string, string> = {
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ',
  K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's',
  SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
}

const VOWEL_MAP: Record<string, string> = {
  AA: 'ɑ', AE: 'æ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ', EH: 'ɛ', EY: 'eɪ',
  IH: 'ɪ', IY: 'i', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'u',
}

function phoneToIpa(phone: string): string {
  const stress = phone.match(/[012]$/)?.[0]
  const base = phone.replace(/[012]$/, '')
  if (base === 'AH') return stress === '0' ? 'ə' : 'ʌ'
  if (base === 'ER') return 'əɹ'
  const vowel = VOWEL_MAP[base]
  if (vowel) return vowel
  const consonant = CONSONANT_MAP[base]
  if (consonant) return consonant
  throw new Error(`Unknown ARPAbet phone "${phone}"`)
}

/**
 * Convert an ARPAbet transcription to a dotted IPA string ready for
 * tokenizeIpa, e.g. "K AH0 M P AE1 N Y AH0 N" → "kəm.pæn.jən".
 */
export function arpabetToIpa(transcription: string): string {
  return syllabifyArpabet(transcription)
    .map((syllable) => syllable.map(phoneToIpa).join(''))
    .join('.')
}
