import { arpabetToIpa } from '../gallifreyan/english/arpabetToIpa'
import { lookupArpabet } from '../gallifreyan/english/cmudict'

export type GuessVerdict = 'correct' | 'homophone' | 'wrong'

/**
 * Judge a typed answer against the word a glyph spells. The glyph encodes
 * pronunciation rather than spelling, so anything transcribing to the same IPA
 * is a fair answer — `sea` for `see`.
 */
export async function checkGuess(
  attempt: string,
  target: { word: string; ipa: string },
): Promise<GuessVerdict> {
  const normalized = attempt.trim().toLowerCase()
  if (!normalized) return 'wrong'
  if (normalized === target.word) return 'correct'
  const arpabet = await lookupArpabet(normalized)
  if (arpabet && arpabetToIpa(arpabet) === target.ipa) return 'homophone'
  return 'wrong'
}
