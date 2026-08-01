import { CONSONANTS } from '../gallifreyan/ipa/consonants'
import { VOWELS } from '../gallifreyan/ipa/vowels'
import { tokenizeIpa } from '../gallifreyan/ipa/tokenize'
import type { Consonant, Vowel, Word } from '../gallifreyan/types'
import type { Inventory } from './lessonTypes'

/**
 * Membership tests for a lesson's inventory. An omitted feature list means
 * "all values", so `undefined` is always permissive.
 */
function permits<T>(allowed: T[] | undefined, value: T): boolean {
  return allowed === undefined || allowed.includes(value)
}

export function allowsConsonant(inv: Inventory, c: Consonant): boolean {
  if (!permits(inv.phonemes, c.ipa)) return false
  if (!permits(inv.places, c.place)) return false
  if (!permits(inv.manners, c.manner)) return false
  // A voiceless consonant is only readable once the dot triplet is taught.
  if (!c.voiced && !inv.voicing) return false
  return true
}

export function allowsVowel(inv: Inventory, v: Vowel): boolean {
  if (!permits(inv.phonemes, v.ipa)) return false
  if (!permits(inv.heights, v.height)) return false
  if (!permits(inv.backnesses, v.backness)) return false
  if (v.rounded && !inv.rounding) return false
  return true
}

/** Every phoneme, the syllable count, and diphthongs must all be in scope. */
export function allowsWord(inv: Inventory, word: Word): boolean {
  if (word.syllables.length > inv.maxSyllables) return false
  for (const syl of word.syllables) {
    if (syl.nucleus.length > 1 && !inv.diphthongs) return false
    for (const v of syl.nucleus) if (!allowsVowel(inv, v)) return false
    for (const c of [...syl.onset, ...syl.coda]) if (!allowsConsonant(inv, c)) return false
  }
  return true
}

/** Same as `allowsWord`, but from a dotted-IPA string; unparseable → false. */
export function allowsIpa(inv: Inventory, ipa: string): boolean {
  try {
    return allowsWord(inv, tokenizeIpa(ipa))
  } catch {
    return false
  }
}

/** The consonants a lesson may draw on, as IPA keys. `g` is an ASCII alias. */
export function consonantPool(inv: Inventory): Consonant[] {
  return [...CONSONANTS.entries()]
    .filter(([key, c]) => key !== 'g' && allowsConsonant(inv, c))
    .map(([, c]) => c)
}

export function vowelPool(inv: Inventory): Vowel[] {
  return [...VOWELS.values()].filter((v) => allowsVowel(inv, v))
}

/**
 * True when `a` permits nothing that `b` forbids. The lesson sequence is
 * asserted to be monotonic under this, so a learner is never shown a feature
 * before the lesson that introduces it.
 */
export function isSubsetOf(a: Inventory, b: Inventory): boolean {
  const featureOk = <T>(x: T[] | undefined, y: T[] | undefined): boolean =>
    y === undefined || (x !== undefined && x.every((v) => y.includes(v)))
  return (
    featureOk(a.phonemes, b.phonemes) &&
    featureOk(a.places, b.places) &&
    featureOk(a.manners, b.manners) &&
    featureOk(a.heights, b.heights) &&
    featureOk(a.backnesses, b.backnesses) &&
    (!a.rounding || b.rounding) &&
    (!a.voicing || b.voicing) &&
    a.maxSyllables <= b.maxSyllables &&
    (!a.diphthongs || b.diphthongs)
  )
}
