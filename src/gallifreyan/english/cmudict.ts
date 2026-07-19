let dictPromise: Promise<Record<string, string>> | null = null

/**
 * Lazily load the CMU pronouncing dictionary (~1 MB gzipped) so canvas
 * startup doesn't pay for it. Returns word → ARPAbet transcription
 * (e.g. "companion" → "K AH0 M P AE1 N Y AH0 N").
 */
export async function loadCmuDict(): Promise<Record<string, string>> {
  if (!dictPromise) {
    dictPromise = import('cmu-pronouncing-dictionary').then((m) => m.dictionary)
  }
  return dictPromise
}

export async function lookupArpabet(word: string): Promise<string | null> {
  const dict = await loadCmuDict()
  return dict[word.trim().toLowerCase()] ?? null
}
