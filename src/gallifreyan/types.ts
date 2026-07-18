export type Place =
  | 'bilabial'
  | 'labiodental'
  | 'dental'
  | 'alveolar'
  | 'postalveolar'
  | 'retroflex'
  | 'palatal'
  | 'velar'
  | 'uvular'
  | 'pharyngeal'
  | 'glottal'

export type Manner =
  | 'plosive'
  | 'nasal'
  | 'trill'
  | 'tap'
  | 'fricative'
  | 'approximant'
  | 'lateral'

export type Height =
  | 'close'
  | 'nearClose'
  | 'closeMid'
  | 'mid'
  | 'openMid'
  | 'nearOpen'
  | 'open'

export type Backness = 'front' | 'central' | 'back'

export interface Consonant {
  kind: 'consonant'
  ipa: string
  place: Place
  manner: Manner
  voiced: boolean
}

export interface Vowel {
  kind: 'vowel'
  ipa: string
  height: Height
  backness: Backness
  rounded: boolean
}

export type Phoneme = Consonant | Vowel

/** nucleus has 1 vowel, or 2 for a diphthong (renders as two chained circles) */
export interface Syllable {
  onset: Consonant[]
  nucleus: Vowel[]
  coda: Consonant[]
}

export interface Word {
  syllables: Syllable[]
}
