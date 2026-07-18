import { describe, expect, it } from 'vitest'
import { CONSONANTS } from '../src/gallifreyan/ipa/consonants'
import { VOWELS } from '../src/gallifreyan/ipa/vowels'
import type { Backness, Height, Manner, Place } from '../src/gallifreyan/types'

const PLACES: Place[] = [
  'bilabial', 'labiodental', 'dental', 'alveolar', 'postalveolar', 'retroflex',
  'palatal', 'velar', 'uvular', 'pharyngeal', 'glottal',
]
const MANNERS: Manner[] = [
  'plosive', 'nasal', 'trill', 'tap', 'fricative', 'approximant', 'lateral',
]
const HEIGHTS: Height[] = [
  'close', 'nearClose', 'closeMid', 'mid', 'openMid', 'nearOpen', 'open',
]
const BACKNESS: Backness[] = ['front', 'central', 'back']

describe('consonant table', () => {
  it('every entry has legal place/manner and matches its key', () => {
    for (const [key, c] of CONSONANTS) {
      expect(c.ipa).toBe(key)
      expect(PLACES).toContain(c.place)
      expect(MANNERS).toContain(c.manner)
      expect(typeof c.voiced).toBe('boolean')
    }
  })

  it('covers every place of articulation', () => {
    const seen = new Set([...CONSONANTS.values()].map((c) => c.place))
    for (const place of PLACES) expect(seen).toContain(place)
  })

  it('covers every manner of articulation', () => {
    const seen = new Set([...CONSONANTS.values()].map((c) => c.manner))
    for (const manner of MANNERS) expect(seen).toContain(manner)
  })

  it('has the English core inventory', () => {
    for (const s of ['p','b','t','d','k','ɡ','m','n','ŋ','f','v','θ','ð','s','z','ʃ','ʒ','h','l','ɹ','j','w']) {
      expect(CONSONANTS.has(s), s).toBe(true)
    }
  })
})

describe('vowel table', () => {
  it('every entry has legal height/backness and matches its key', () => {
    for (const [key, v] of VOWELS) {
      expect(v.ipa).toBe(key)
      expect(HEIGHTS).toContain(v.height)
      expect(BACKNESS).toContain(v.backness)
    }
  })

  it('covers every height row', () => {
    const seen = new Set([...VOWELS.values()].map((v) => v.height))
    for (const height of HEIGHTS) expect(seen).toContain(height)
  })

  it('has the English core inventory', () => {
    for (const s of ['i','ɪ','e','ɛ','æ','ə','ʌ','ɑ','ɔ','o','ʊ','u','a']) {
      expect(VOWELS.has(s), s).toBe(true)
    }
  })
})
