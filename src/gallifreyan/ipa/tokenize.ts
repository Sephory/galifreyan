import type { Consonant, Syllable, Vowel, Word } from '../types'
import { CONSONANTS } from './consonants'
import { VOWELS } from './vowels'

export class TokenizeError extends Error {
  constructor(
    message: string,
    /** index into the (normalized) input string where the problem starts */
    readonly index: number,
  ) {
    super(message)
    this.name = 'TokenizeError'
  }
}

/** Characters that carry no information for rendering and are skipped. */
const IGNORED = new Set(['ˈ', 'ˌ', 'ː', '/', '[', ']', ' ', '\t'])

const MAX_SYMBOL_LENGTH = 2 // room for future multi-char symbols; all current keys are length 1

interface Token {
  phoneme: Consonant | Vowel
  index: number
}

function tokenizeSyllable(text: string, offset: number): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (IGNORED.has(ch)) {
      i++
      continue
    }
    let matched = false
    for (let len = Math.min(MAX_SYMBOL_LENGTH, text.length - i); len >= 1; len--) {
      const slice = text.slice(i, i + len)
      const phoneme = CONSONANTS.get(slice) ?? VOWELS.get(slice)
      if (phoneme) {
        tokens.push({ phoneme, index: offset + i })
        i += len
        matched = true
        break
      }
    }
    if (!matched) {
      throw new TokenizeError(`Unknown IPA symbol "${ch}"`, offset + i)
    }
  }
  return tokens
}

function toSyllable(tokens: Token[], offset: number): Syllable {
  if (tokens.length === 0) {
    throw new TokenizeError('Empty syllable', offset)
  }
  const firstVowel = tokens.findIndex((t) => t.phoneme.kind === 'vowel')
  if (firstVowel === -1) {
    throw new TokenizeError(
      'Syllable has no vowel (syllabic consonants are not supported)',
      tokens[0].index,
    )
  }
  let nucleusEnd = firstVowel
  while (nucleusEnd < tokens.length && tokens[nucleusEnd].phoneme.kind === 'vowel') {
    nucleusEnd++
  }
  const nucleus = tokens.slice(firstVowel, nucleusEnd).map((t) => t.phoneme as Vowel)
  if (nucleus.length > 2) {
    throw new TokenizeError(
      'A syllable nucleus can hold at most two vowels (a diphthong)',
      tokens[firstVowel + 2].index,
    )
  }
  const laterVowel = tokens.slice(nucleusEnd).find((t) => t.phoneme.kind === 'vowel')
  if (laterVowel) {
    throw new TokenizeError(
      'Multiple vowel groups in one syllable — add a "." syllable break',
      laterVowel.index,
    )
  }
  return {
    onset: tokens.slice(0, firstVowel).map((t) => t.phoneme as Consonant),
    nucleus,
    coda: tokens.slice(nucleusEnd).map((t) => t.phoneme as Consonant),
  }
}

/**
 * Parse a dotted IPA string (e.g. "kəm.pæn.jən") into a Word.
 * Throws TokenizeError with a character index on invalid input.
 */
export function tokenizeIpa(input: string): Word {
  const normalized = input.normalize('NFC')
  const syllables: Syllable[] = []
  let offset = 0
  for (const part of normalized.split('.')) {
    const tokens = tokenizeSyllable(part, offset)
    syllables.push(toSyllable(tokens, offset))
    offset += part.length + 1 // + the dot
  }
  if (syllables.length === 0) {
    throw new TokenizeError('Empty word', 0)
  }
  return { syllables }
}
