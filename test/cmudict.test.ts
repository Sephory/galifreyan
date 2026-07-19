import { describe, expect, it } from 'vitest'
import { arpabetToIpa } from '../src/gallifreyan/english/arpabetToIpa'
import { lookupArpabet } from '../src/gallifreyan/english/cmudict'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'

describe('cmudict end-to-end', () => {
  it('transcribes companion from the real dictionary', async () => {
    const arpabet = await lookupArpabet('companion')
    expect(arpabet).toBeTruthy()
    const ipa = arpabetToIpa(arpabet!)
    expect(ipa).toBe('kəm.pæn.jən')
    expect(() => tokenizeIpa(ipa)).not.toThrow()
  })

  it('returns null for unknown words', async () => {
    expect(await lookupArpabet('zzzznotaword')).toBeNull()
  })

  it('handles a batch of common words without tokenizer errors', async () => {
    for (const word of ['doctor', 'tardis', 'screwdriver', 'about', 'strength', 'gallifrey']) {
      const arpabet = await lookupArpabet(word)
      if (!arpabet) continue
      expect(() => tokenizeIpa(arpabetToIpa(arpabet)), word).not.toThrow()
    }
  })
})
