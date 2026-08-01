/*
 * The English face of the script.
 *
 * The renderer is phonemic and targets the full IPA (SPEC §8), but a learner
 * arrives knowing letters, not phonemes. Everything a lesson says out loud is
 * anchored here: which letters spell a sound, and a word to hear it in.
 *
 * The phoneme lists are exactly what `english/arpabetToIpa.ts` can produce, so
 * a lesson gated on them can only ever show sounds that occur in the word pool.
 */

export interface SoundExample {
  /** the letters that most commonly spell this sound: 'th', 'sh', 'a' */
  letters: string
  /** a word to hear it in */
  word: string
  /**
   * True when the sound is only the *first half* of that word's vowel. English
   * has no bare /e o a/ — they occur only as the opening of cake, go and bike
   * (§5.5) — but they are what fills the close-mid and open rows of the height
   * ladder, so the learner meets them before the diphthong lesson explains why.
   */
  partial?: boolean
  /** other common spellings, for the alphabet chart */
  also?: string[]
}

/** Single-phoneme English consonants. `tʃ`/`dʒ` are sequences, not entries. */
export const ENGLISH_CONSONANTS = [
  'p', 'b', 't', 'd', 'k', 'ɡ',
  'm', 'n', 'ŋ',
  'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h',
  'l', 'ɹ', 'j', 'w',
]

export const ENGLISH_VOWELS = ['i', 'ɪ', 'e', 'ɛ', 'æ', 'a', 'ə', 'ʌ', 'ɑ', 'ɔ', 'o', 'ʊ', 'u']

/** The allowlist a lesson inventory is gated on. Single phonemes only. */
export const ENGLISH_PHONEMES = [...ENGLISH_CONSONANTS, ...ENGLISH_VOWELS]

/** The five English diphthongs, as the two-vowel sequences the renderer takes. */
export const ENGLISH_DIPHTHONGS = ['eɪ', 'aɪ', 'ɔɪ', 'oʊ', 'aʊ']

/**
 * Keyed by IPA. Includes the multi-phoneme keys the alphabet chart needs —
 * the affricates `tʃ`/`dʒ` and the diphthongs — which are not phonemes of this
 * renderer but are single letters to a reader.
 */
export const ENGLISH_SOUND: Record<string, SoundExample> = {
  // Consonants
  p: { letters: 'p', word: 'pan' },
  b: { letters: 'b', word: 'bat' },
  t: { letters: 't', word: 'top' },
  d: { letters: 'd', word: 'dog' },
  k: { letters: 'k', word: 'kite', also: ['c', 'ck'] },
  ɡ: { letters: 'g', word: 'goat' },
  m: { letters: 'm', word: 'man' },
  n: { letters: 'n', word: 'net' },
  ŋ: { letters: 'ng', word: 'sing' },
  f: { letters: 'f', word: 'fish', also: ['ph'] },
  v: { letters: 'v', word: 'van' },
  θ: { letters: 'th', word: 'thin' },
  ð: { letters: 'th', word: 'then' },
  s: { letters: 's', word: 'sun', also: ['c'] },
  z: { letters: 'z', word: 'zoo', also: ['s'] },
  ʃ: { letters: 'sh', word: 'ship', also: ['ti'] },
  ʒ: { letters: 's', word: 'measure', also: ['g'] },
  h: { letters: 'h', word: 'hat' },
  l: { letters: 'l', word: 'leg' },
  ɹ: { letters: 'r', word: 'red' },
  j: { letters: 'y', word: 'yes' },
  w: { letters: 'w', word: 'wet', also: ['wh'] },

  // Vowels
  i: { letters: 'ee', word: 'see', also: ['ea'] },
  ɪ: { letters: 'i', word: 'sit' },
  e: { letters: 'a', word: 'cake', partial: true },
  ɛ: { letters: 'e', word: 'bed' },
  æ: { letters: 'a', word: 'cat' },
  a: { letters: 'i', word: 'bike', partial: true },
  ə: { letters: 'a', word: 'about' },
  ʌ: { letters: 'u', word: 'cup' },
  ɑ: { letters: 'o', word: 'hot', also: ['a'] },
  ɔ: { letters: 'aw', word: 'saw', also: ['au'] },
  o: { letters: 'o', word: 'go', partial: true },
  ʊ: { letters: 'oo', word: 'book' },
  u: { letters: 'oo', word: 'food', also: ['ue'] },

  // Two-letter spellings that are two phonemes to the renderer
  'tʃ': { letters: 'ch', word: 'chin' },
  'dʒ': { letters: 'j', word: 'jump', also: ['dge'] },

  // Diphthongs — one syllable, two circles (SPEC §5.5)
  'eɪ': { letters: 'a…e', word: 'cake', also: ['ai'] },
  'aɪ': { letters: 'i…e', word: 'bike', also: ['y'] },
  'ɔɪ': { letters: 'oy', word: 'boy', also: ['oi'] },
  'oʊ': { letters: 'o', word: 'go', also: ['oa'] },
  'aʊ': { letters: 'ou', word: 'house', also: ['ow'] },
}

/**
 * "th as in thin" — the label every quiz option and glyph caption uses.
 *
 * Must stay distinct across the whole English inventory, since quiz options are
 * these strings: /θ/ and /ð/ are both spelled *th*, and it is the example word
 * that separates them. Asserted in test/learn.test.ts.
 */
export function soundLabel(ipa: string): string {
  const sound = ENGLISH_SOUND[ipa]
  if (!sound) return `/${ipa}/`
  return sound.partial
    ? `the start of the ${sound.letters} in ${sound.word}`
    : `${sound.letters} as in ${sound.word}`
}

/** "th (thin)" — the compact form, for side-by-side glyph labels. */
export function shortLabel(ipa: string): string {
  const sound = ENGLISH_SOUND[ipa]
  if (!sound) return `/${ipa}/`
  return `${sound.letters} — ${sound.word}`
}
