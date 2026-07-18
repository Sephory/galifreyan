import type { Consonant, Manner, Place } from '../types'

function c(ipa: string, place: Place, manner: Manner, voiced: boolean): Consonant {
  return { kind: 'consonant', ipa, place, manner, voiced }
}

/**
 * Pulmonic consonant chart from Galifreyan.png / the IPA. Keys are NFC.
 * `w` is not in the pulmonic table (labial-velar); we render it as a voiced
 * velar approximant, which is the closest single cell.
 */
export const CONSONANTS: ReadonlyMap<string, Consonant> = new Map(
  [
    // Plosives
    c('p', 'bilabial', 'plosive', false),
    c('b', 'bilabial', 'plosive', true),
    c('t', 'alveolar', 'plosive', false),
    c('d', 'alveolar', 'plosive', true),
    c('ʈ', 'retroflex', 'plosive', false),
    c('ɖ', 'retroflex', 'plosive', true),
    c('c', 'palatal', 'plosive', false),
    c('ɟ', 'palatal', 'plosive', true),
    c('k', 'velar', 'plosive', false),
    c('ɡ', 'velar', 'plosive', true),
    c('g', 'velar', 'plosive', true), // ASCII g accepted for U+0261
    c('q', 'uvular', 'plosive', false),
    c('ɢ', 'uvular', 'plosive', true),
    c('ʔ', 'glottal', 'plosive', false),
    // Nasals (voiced)
    c('m', 'bilabial', 'nasal', true),
    c('ɱ', 'labiodental', 'nasal', true),
    c('n', 'alveolar', 'nasal', true),
    c('ɳ', 'retroflex', 'nasal', true),
    c('ɲ', 'palatal', 'nasal', true),
    c('ŋ', 'velar', 'nasal', true),
    c('ɴ', 'uvular', 'nasal', true),
    // Trills
    c('ʙ', 'bilabial', 'trill', true),
    c('r', 'alveolar', 'trill', true),
    c('ʀ', 'uvular', 'trill', true),
    // Taps/flaps
    c('ⱱ', 'labiodental', 'tap', true),
    c('ɾ', 'alveolar', 'tap', true),
    c('ɽ', 'retroflex', 'tap', true),
    // Fricatives
    c('ɸ', 'bilabial', 'fricative', false),
    c('β', 'bilabial', 'fricative', true),
    c('f', 'labiodental', 'fricative', false),
    c('v', 'labiodental', 'fricative', true),
    c('θ', 'dental', 'fricative', false),
    c('ð', 'dental', 'fricative', true),
    c('s', 'alveolar', 'fricative', false),
    c('z', 'alveolar', 'fricative', true),
    c('ʃ', 'postalveolar', 'fricative', false),
    c('ʒ', 'postalveolar', 'fricative', true),
    c('ʂ', 'retroflex', 'fricative', false),
    c('ʐ', 'retroflex', 'fricative', true),
    c('ç', 'palatal', 'fricative', false),
    c('ʝ', 'palatal', 'fricative', true),
    c('x', 'velar', 'fricative', false),
    c('ɣ', 'velar', 'fricative', true),
    c('χ', 'uvular', 'fricative', false),
    c('ʁ', 'uvular', 'fricative', true),
    c('ħ', 'pharyngeal', 'fricative', false),
    c('ʕ', 'pharyngeal', 'fricative', true),
    c('h', 'glottal', 'fricative', false),
    c('ɦ', 'glottal', 'fricative', true),
    // Approximants (voiced)
    c('ʋ', 'labiodental', 'approximant', true),
    c('ɹ', 'alveolar', 'approximant', true),
    c('ɻ', 'retroflex', 'approximant', true),
    c('j', 'palatal', 'approximant', true),
    c('ɰ', 'velar', 'approximant', true),
    c('w', 'velar', 'approximant', true), // labial-velar, mapped to velar
    // Lateral approximants (voiced)
    c('l', 'alveolar', 'lateral', true),
    c('ɭ', 'retroflex', 'lateral', true),
    c('ʎ', 'palatal', 'lateral', true),
    c('ʟ', 'velar', 'lateral', true),
  ].map((p) => [p.ipa, p]),
)
