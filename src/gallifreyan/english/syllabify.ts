/**
 * Syllabify an ARPAbet transcription using the maximal-onset principle:
 * each stress-bearing vowel phone anchors a syllable; intervocalic
 * consonants join the following onset when the cluster is a legal English
 * onset, otherwise they stay in the previous coda.
 */

const VOWEL_PHONES = new Set([
  'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
])

/** Legal English onset clusters (ARPAbet, space-joined), beyond single consonants. */
const LEGAL_ONSETS = new Set([
  'P R', 'P L', 'B R', 'B L', 'T R', 'D R', 'K R', 'K L', 'K W', 'G R', 'G L', 'G W',
  'F R', 'F L', 'TH R', 'SH R', 'S P', 'S T', 'S K', 'S M', 'S N', 'S L', 'S W', 'S F',
  'S P R', 'S P L', 'S T R', 'S K R', 'S K W',
  'P Y', 'B Y', 'T Y', 'D Y', 'K Y', 'G Y', 'F Y', 'V Y', 'M Y', 'N Y', 'L Y', 'H Y', 'S Y',
  'S P Y', 'S T Y', 'S K Y',
  'T W', 'D W', 'TH W', 'HH W',
])

function isVowelPhone(phone: string): boolean {
  return VOWEL_PHONES.has(phone.replace(/[012]$/, ''))
}

function isLegalOnset(cluster: string[]): boolean {
  if (cluster.length <= 1) return true
  return LEGAL_ONSETS.has(cluster.join(' '))
}

/** Lax vowels — when stressed they require a coda consonant if one exists. */
const LAX_VOWELS = new Set(['AE', 'AH', 'EH', 'IH', 'UH'])

function isStressedLax(phone: string): boolean {
  const stress = phone.match(/[12]$/)
  return stress !== null && LAX_VOWELS.has(phone.replace(/[012]$/, ''))
}

/**
 * Split ARPAbet phones into syllables (arrays of phones, stress digits kept).
 */
export function syllabifyArpabet(transcription: string): string[][] {
  const phones = transcription.trim().split(/\s+/)
  const vowelIndexes = phones
    .map((p, i) => (isVowelPhone(p) ? i : -1))
    .filter((i) => i !== -1)
  if (vowelIndexes.length === 0) return [phones]

  const syllables: string[][] = []
  let start = 0
  for (let v = 0; v < vowelIndexes.length; v++) {
    const isLast = v === vowelIndexes.length - 1
    if (isLast) {
      syllables.push(phones.slice(start))
      break
    }
    const thisVowel = vowelIndexes[v]
    const nextVowel = vowelIndexes[v + 1]
    // Consonants between the two vowels: give the following onset as many as
    // legally possible, the rest close this syllable.
    const between = phones.slice(thisVowel + 1, nextVowel)
    let onsetStart = 0
    for (let k = 0; k < between.length; k++) {
      if (isLegalOnset(between.slice(k))) {
        onsetStart = k
        break
      }
      onsetStart = k + 1
    }
    // A stressed lax vowel (the æ in "companion") keeps at least one coda
    // consonant when the following onset would otherwise take them all.
    if (onsetStart === 0 && between.length > 0 && isStressedLax(phones[thisVowel])) {
      let shifted = 1
      while (shifted < between.length && !isLegalOnset(between.slice(shifted))) shifted++
      onsetStart = shifted
    }
    const boundary = thisVowel + 1 + onsetStart
    syllables.push(phones.slice(start, boundary))
    start = boundary
  }
  return syllables
}
