import { arpabetToIpa } from '../gallifreyan/english/arpabetToIpa'
import { loadCmuDict } from '../gallifreyan/english/cmudict'
import { tokenizeIpa } from '../gallifreyan/ipa/tokenize'
import type { Rng } from '../gallifreyan/layout/rng'
import type { Word } from '../gallifreyan/types'
import { GUESS_WORDS } from '../guess/words'
import { allowsWord } from './inventory'
import type { Inventory } from './lessonTypes'

export interface PoolWord {
  word: string
  ipa: string
  parsed: Word
}

let poolPromise: Promise<PoolWord[]> | null = null

/**
 * Transcribe the whole curated word list once, so lessons can filter it by
 * their inventory. One pass over ~7k words against the already-lazy CMUdict;
 * memoized like `loadCmuDict` so only the first word quiz pays for it.
 */
export function loadWordPool(): Promise<PoolWord[]> {
  if (!poolPromise) {
    poolPromise = loadCmuDict().then((dict) => {
      const pool: PoolWord[] = []
      for (const word of GUESS_WORDS) {
        const arpabet = dict[word]
        if (!arpabet) continue
        try {
          const ipa = arpabetToIpa(arpabet)
          pool.push({ word, ipa, parsed: tokenizeIpa(ipa) })
        } catch {
          // A word the transcriber or tokenizer rejects is simply not usable.
        }
      }
      return pool
    })
  }
  return poolPromise
}

/** The words a lesson may quiz on: nothing outside its inventory. */
export function filterPool(pool: PoolWord[], inv: Inventory): PoolWord[] {
  return pool.filter((entry) => allowsWord(inv, entry.parsed))
}

/** Uniform draw, avoiding an immediate repeat. Null on an empty pool. */
export function randomFromPool(pool: PoolWord[], rng: Rng, exclude?: string): PoolWord | null {
  if (pool.length === 0) return null
  const usable = exclude && pool.length > 1 ? pool.filter((p) => p.word !== exclude) : pool
  return usable[Math.floor(rng() * usable.length)] ?? null
}
