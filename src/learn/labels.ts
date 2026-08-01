import type { Backness, Height, Manner, Place } from '../gallifreyan/types'

/*
 * The learner-facing names for each feature: a plain description first, the
 * technical term in parentheses for anyone who wants to look it up. Nothing in
 * the lessons renders the bare articulatory term.
 *
 * Only the eight places and five manners that occur in English are ever shown;
 * the rest are filled in to keep the Records total, so dropping a place from
 * the lessons stays a compile-time matter rather than a runtime hole.
 */
export const PLACE_PLAIN: Record<Place, string> = {
  bilabial: 'Both lips (bilabial)',
  labiodental: 'Lip against teeth (labiodental)',
  dental: 'Tongue on the teeth (dental)',
  alveolar: 'Tongue behind the teeth (alveolar)',
  postalveolar: 'Tongue further back (postalveolar)',
  retroflex: 'Tongue curled back (retroflex)',
  palatal: 'Middle of the tongue (palatal)',
  velar: 'Back of the tongue (velar)',
  uvular: 'Very back of the mouth (uvular)',
  pharyngeal: 'In the throat (pharyngeal)',
  glottal: 'At the vocal cords (glottal)',
}

export const MANNER_PLAIN: Record<Manner, string> = {
  plosive: 'Stopped, then released (plosive)',
  nasal: 'Through the nose (nasal)',
  trill: 'Rolled (trill)',
  tap: 'Flicked once (tap)',
  fricative: 'Hissed through a narrow gap (fricative)',
  approximant: 'Glided, nothing touching (approximant)',
  lateral: 'Around the sides of the tongue (lateral)',
}

export const HEIGHT_PLAIN: Record<Height, string> = {
  close: 'Mouth nearly shut (close)',
  nearClose: 'Almost shut (near-close)',
  closeMid: 'A little open (close-mid)',
  mid: 'Half open (mid)',
  openMid: 'More than half open (open-mid)',
  nearOpen: 'Almost wide (near-open)',
  open: 'Mouth wide open (open)',
}

export const BACKNESS_PLAIN: Record<Backness, string> = {
  front: 'Front of the mouth (front)',
  central: 'Middle of the mouth (central)',
  back: 'Back of the mouth (back)',
}

export const VOICING_PLAIN: Record<'voiced' | 'voiceless', string> = {
  voiced: 'Buzzing (voiced)',
  voiceless: 'No buzz (voiceless)',
}

/** What the reader actually looks at, per feature value — used in feedback. */
export const BACKNESS_CUE: Record<Backness, string> = {
  front: 'the inner circle touches the outer one',
  central: 'the inner circle floats free inside',
  back: 'the inner circle crosses the outer boundary',
}

export const HEIGHT_CUE: Record<Height, string> = {
  close: 'the outer circle is filled, with no third circle',
  nearClose: 'the outer circle is filled, plus an unfilled third circle',
  closeMid: 'nothing is filled, plus an unfilled third circle',
  mid: 'nothing is filled and there is no third circle',
  openMid: 'nothing is filled, plus a filled third circle',
  nearOpen: 'the inner circle is filled, plus an unfilled third circle',
  open: 'the inner circle is filled, with no third circle',
}

export const MANNER_CUE: Record<Manner, string> = {
  plosive: 'an open circle threaded on a line, away from the crossing',
  nasal: 'a filled dot on a line, away from the crossing',
  trill: 'a filled dot at the crossing',
  tap: 'a half-filled dot at the crossing',
  fricative: 'no mark at all',
  approximant: 'a circle drawn around the crossing',
  lateral: 'a half circle around the crossing',
}
