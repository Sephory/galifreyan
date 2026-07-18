import type { Backness, Height, Vowel } from '../types'

function v(ipa: string, height: Height, backness: Backness, rounded: boolean): Vowel {
  return { kind: 'vowel', ipa, height, backness, rounded }
}

/** Vowel chart from Galifreyan.png / the IPA. Keys are NFC. */
export const VOWELS: ReadonlyMap<string, Vowel> = new Map(
  [
    // Close
    v('i', 'close', 'front', false),
    v('y', 'close', 'front', true),
    v('ɨ', 'close', 'central', false),
    v('ʉ', 'close', 'central', true),
    v('ɯ', 'close', 'back', false),
    v('u', 'close', 'back', true),
    // Near-close
    v('ɪ', 'nearClose', 'front', false),
    v('ʏ', 'nearClose', 'front', true),
    v('ʊ', 'nearClose', 'back', true),
    // Close-mid
    v('e', 'closeMid', 'front', false),
    v('ø', 'closeMid', 'front', true),
    v('ɘ', 'closeMid', 'central', false),
    v('ɵ', 'closeMid', 'central', true),
    v('ɤ', 'closeMid', 'back', false),
    v('o', 'closeMid', 'back', true),
    // Mid
    v('ə', 'mid', 'central', false),
    // Open-mid
    v('ɛ', 'openMid', 'front', false),
    v('œ', 'openMid', 'front', true),
    v('ɜ', 'openMid', 'central', false),
    v('ɞ', 'openMid', 'central', true),
    v('ʌ', 'openMid', 'back', false),
    v('ɔ', 'openMid', 'back', true),
    // Near-open
    v('æ', 'nearOpen', 'front', false),
    v('ɐ', 'nearOpen', 'central', false),
    // Open
    v('a', 'open', 'front', false),
    v('ɶ', 'open', 'front', true),
    v('ɑ', 'open', 'back', false),
    v('ɒ', 'open', 'back', true),
  ].map((p) => [p.ipa, p]),
)
