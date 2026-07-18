import { describe, expect, it } from 'vitest'
import { TokenizeError, tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'

describe('tokenizeIpa', () => {
  it('parses kəm.pæn.jən into the exact Word structure', () => {
    const word = tokenizeIpa('kəm.pæn.jən')
    expect(word.syllables).toHaveLength(3)

    const [s1, s2, s3] = word.syllables
    expect(s1.onset.map((c) => c.ipa)).toEqual(['k'])
    expect(s1.nucleus.map((v) => v.ipa)).toEqual(['ə'])
    expect(s1.coda.map((c) => c.ipa)).toEqual(['m'])
    expect(s1.onset[0]).toMatchObject({ place: 'velar', manner: 'plosive', voiced: false })
    expect(s1.coda[0]).toMatchObject({ place: 'bilabial', manner: 'nasal', voiced: true })

    expect(s2.onset.map((c) => c.ipa)).toEqual(['p'])
    expect(s2.nucleus[0]).toMatchObject({ height: 'nearOpen', backness: 'front' })
    expect(s2.coda.map((c) => c.ipa)).toEqual(['n'])

    expect(s3.onset[0]).toMatchObject({ place: 'palatal', manner: 'approximant' })
    expect(s3.nucleus[0]).toMatchObject({ height: 'mid', backness: 'central' })
    expect(s3.coda[0]).toMatchObject({ place: 'alveolar', manner: 'nasal' })
  })

  it('parses diphthongs as a two-vowel nucleus', () => {
    const word = tokenizeIpa('fɹeɪ')
    expect(word.syllables[0].nucleus.map((v) => v.ipa)).toEqual(['e', 'ɪ'])
    expect(word.syllables[0].onset.map((c) => c.ipa)).toEqual(['f', 'ɹ'])
  })

  it('parses vowel-only syllables', () => {
    const word = tokenizeIpa('ə.baʊt')
    expect(word.syllables[0]).toMatchObject({ onset: [], coda: [] })
    expect(word.syllables[1].nucleus.map((v) => v.ipa)).toEqual(['a', 'ʊ'])
  })

  it('ignores stress and length marks', () => {
    const word = tokenizeIpa('ˈkiː.wi')
    expect(word.syllables[0].nucleus.map((v) => v.ipa)).toEqual(['i'])
  })

  it('reports unknown symbols with their index', () => {
    try {
      tokenizeIpa('kə#.mæn')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(TokenizeError)
      expect((e as TokenizeError).index).toBe(2)
    }
  })

  it('rejects a syllable without a vowel', () => {
    expect(() => tokenizeIpa('kəm.st')).toThrow(/no vowel/)
  })

  it('rejects multiple vowel groups in one syllable', () => {
    expect(() => tokenizeIpa('kə.mæ')).not.toThrow()
    expect(() => tokenizeIpa('kæm.tə')).not.toThrow()
    expect(() => tokenizeIpa('kəmə')).toThrow(/Multiple vowel groups/)
  })

  it('rejects a nucleus of three vowels', () => {
    expect(() => tokenizeIpa('keəi')).toThrow(/at most two/)
  })

  it('accepts ascii g for the velar plosive', () => {
    const word = tokenizeIpa('ɡæ.gæ')
    expect(word.syllables[0].onset[0].place).toBe('velar')
    expect(word.syllables[1].onset[0].place).toBe('velar')
  })
})
