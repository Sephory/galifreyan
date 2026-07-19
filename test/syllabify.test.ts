import { describe, expect, it } from 'vitest'
import { arpabetToIpa } from '../src/gallifreyan/english/arpabetToIpa'
import { syllabifyArpabet } from '../src/gallifreyan/english/syllabify'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'

describe('syllabifyArpabet', () => {
  it('splits companion with maximal onsets', () => {
    expect(syllabifyArpabet('K AH0 M P AE1 N Y AH0 N')).toEqual([
      ['K', 'AH0', 'M'],
      ['P', 'AE1', 'N'],
      ['Y', 'AH0', 'N'],
    ])
  })

  it('keeps illegal clusters split across the boundary', () => {
    // 'doctor': K T is not a legal onset → K closes the first syllable.
    expect(syllabifyArpabet('D AA1 K T ER0')).toEqual([
      ['D', 'AA1', 'K'],
      ['T', 'ER0'],
    ])
  })

  it('gives s-clusters to the following onset', () => {
    // 'restring'-like S T R onset
    expect(syllabifyArpabet('R IY1 S T R IH0 NG')).toEqual([
      ['R', 'IY1'],
      ['S', 'T', 'R', 'IH0', 'NG'],
    ])
  })
})

describe('arpabetToIpa', () => {
  it('transcribes companion', () => {
    expect(arpabetToIpa('K AH0 M P AE1 N Y AH0 N')).toBe('kəm.pæn.jən')
  })

  it('maps diphthongs to two-vowel nuclei', () => {
    const ipa = arpabetToIpa('G AE1 L AH0 F R EY2')
    expect(ipa).toBe('ɡæl.ə.fɹeɪ')
    const word = tokenizeIpa(ipa)
    expect(word.syllables[2].nucleus.map((v) => v.ipa)).toEqual(['e', 'ɪ'])
  })

  it('maps ER to ə plus coda ɹ', () => {
    expect(arpabetToIpa('D AA1 K T ER0')).toBe('dɑk.təɹ')
  })

  it('every mapped output tokenizes cleanly', () => {
    for (const arpabet of [
      'K AH0 M P AE1 N Y AH0 N',
      'D AA1 K T ER0',
      'T AA1 R D IH0 S',
      'S K R IY1 N',
      'CH EY1 N JH D',
      'HH W IH1 S P ER0',
    ]) {
      expect(() => tokenizeIpa(arpabetToIpa(arpabet))).not.toThrow()
    }
  })
})
